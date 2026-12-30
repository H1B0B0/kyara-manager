import { kyaraApi } from '../api';
import { journalSoundDrops } from '../records';
import { state } from '../state';
import { isMiniGameRoute, runSpaPilotTask } from '../operations';
import { recordCumulativeMetric, appendJournal, recordBestPulls } from '../journal';
import { sleep, newRequestId, notifyDesktop } from '../utils';
import { setHudStatusText } from '../hud';
import { navigateSpaTo, waitForElement } from './spa-navigator';
import { refreshDashboardSnapshot } from '../snapshot';
import { RARITIES } from '../../lib/analytics/constants';
import { automaticBoosterTarget, isStrictBoosterMode, planBoosterOpening, type BoosterWaitReason } from '../../lib/booster-selection';
import { boosterWaitText } from '../../lib/booster-wait';

function isManualOpeningActive(): boolean {
  return (
    (state.lastManualPullAt > 0 && Date.now() - state.lastManualPullAt < 15_000) ||
    (typeof document !== 'undefined' && Boolean(document.querySelector('.reveal')))
  );
}

export function isBackgroundBoosterContext(): boolean {
  const g = globalThis as any;
  if (g.__kmAndroidShimReady === true && g.__kmMobileLiveVisible !== true) return true;
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

async function recordOpenedPulls(
  pulledCards: any[],
  openedCount: number,
  packName: string,
  liveMode: boolean,
  pullId?: string
): Promise<number> {
  const newCards = pulledCards.filter((c: any) => c.isNew);
  const highRarity = pulledCards.filter((c: any) => c.rarity === 'L' || c.rarity === 'M');
  const raritySummary = RARITIES.map((r) => {
    const n = pulledCards.filter((c: any) => c.rarity === r).length;
    return n > 0 ? `${r}×${n}` : null;
  }).filter(Boolean).join(' ');

  await recordCumulativeMetric({
    boostersOpenedCount: openedCount,
    newCardsPulledCount: newCards.length,
    mythicsPulledCount: pulledCards.filter((c: any) => c.rarity === 'M').length,
    legendariesPulledCount: pulledCards.filter((c: any) => c.rarity === 'L').length
  });

  const msg = liveMode
    ? `Booster « ${packName} » ouvert en live (×${openedCount}) : ${newCards.length} nouveau(x) perso(s)${raritySummary ? ` (${raritySummary})` : ''}`
    : `Booster « ${packName} » ×${openedCount} ouvert : ${newCards.length} nouveau(x) perso(s) (${raritySummary})`;
  await appendJournal('open', msg);

  if (highRarity.length > 0) {
    const names = highRarity.map((c: any) => `${c.name} [${c.rarity}]`).join(', ');
    notifyDesktop('Tirage Légendaire / Mythique !', `Obtenu dans ${packName} : ${names}`, 'km-pull');
  }
  await recordBestPulls(pulledCards, packName, pullId ? { pullId } : undefined);
  return newCards.length;
}

function isFreeOpenButton(btn: HTMLButtonElement): boolean {
  const txt = (btn.innerText || '').trim();
  const html = btn.innerHTML || '';
  const isFree =
    /Free|Gratuit|Gratis/i.test(txt) ||
    /Free|Gratuit|Gratis/i.test(html) ||
    btn.classList.contains('free') ||
    btn.classList.contains('btn-free');
  const hasChakra = /◆|Chakra/i.test(txt) || /◆|Chakra/i.test(html);
  return isFree && !hasChakra;
}

export async function fallbackApiOpenBooster(
  packId: string,
  packName: string,
  countToOpen = 1,
  canOpen?: () => boolean
): Promise<{ openedCount: number; newCardsCount: number }> {
  if (canOpen?.() === false) return { openedCount: 0, newCardsCount: 0 };
  if (state.currentSettings.dryRun) {
    await appendJournal('open', `[SIMULATION] Ouvrirait ${countToOpen}× « ${packName} »`);
    return { openedCount: 0, newCardsCount: 0 };
  }
  const reqId = newRequestId();
  const prevLiveOpening = state.isLiveOpening;
  state.isLiveOpening = true;
  let results: any[] = [];
  try {
    if (countToOpen <= 1) {
      const single = await kyaraApi(`/packs/${encodeURIComponent(packId)}/open`, {
        method: 'POST', withPass: true, priority: 'high', canWrite: canOpen,
        extraHeaders: { 'x-request-id': reqId }, body: { maxChakra: 0 }
      });
      if (single) results = [single];
    } else {
      const many = await kyaraApi(`/packs/${encodeURIComponent(packId)}/open-many`, {
        method: 'POST', withPass: true, priority: 'high', canWrite: canOpen,
        extraHeaders: { 'x-request-id': reqId }, body: { count: Math.min(10, countToOpen), maxChakra: 0 }
      });
      results = Array.isArray(many?.results) ? many.results : [];
    }
  } finally {
    state.isLiveOpening = prevLiveOpening;
  }

  const pulledCards = results.flatMap((r: any) => Array.isArray(r?.cards) ? r.cards : []);
  await journalSoundDrops(results).catch(() => {});
  const newCardsCount = results.length > 0 ? await recordOpenedPulls(pulledCards, results.length, packName, false, reqId) : 0;
  return { openedCount: results.length, newCardsCount };
}

export async function pilotLiveBoosterOpening(
  packId: string,
  packName: string,
  requestedCount = 1,
  canOpen?: () => boolean
): Promise<{ openedCount: number; newCardsCount: number; busy?: boolean; blockedForChakra?: boolean; deferredForGame?: boolean }> {
  if (canOpen?.() === false) return { openedCount: 0, newCardsCount: 0 };
  if (state.currentSettings.dryRun) {
    await appendJournal('open', `[SIMULATION] Ouvrirait ${requestedCount}× « ${packName} »`);
    return { openedCount: 0, newCardsCount: 0 };
  }
  if (state.isGamesRunning) {
    return { openedCount: 0, newCardsCount: 0, busy: true, deferredForGame: true };
  }
  if (isMiniGameRoute()) {
    return { openedCount: 0, newCardsCount: 0, deferredForGame: true };
  }
  if (isBackgroundBoosterContext()) {
    return fallbackApiOpenBooster(packId, packName, requestedCount, canOpen);
  }
  if (state.isLiveOpening || isManualOpeningActive()) {
    return { openedCount: 0, newCardsCount: 0, busy: true };
  }

  return runSpaPilotTask('boosters', async () => {
    if (state.isGamesRunning) {
      return { openedCount: 0, newCardsCount: 0, busy: true, deferredForGame: true };
    }
    if (isMiniGameRoute()) {
      return { openedCount: 0, newCardsCount: 0, deferredForGame: true };
    }
    if (state.isLiveOpening || isManualOpeningActive()) {
      return { openedCount: 0, newCardsCount: 0, busy: true };
    }
    return runLiveBoosterOpeningFlow(packId, packName, requestedCount, canOpen);
  });
}

async function runLiveBoosterOpeningFlow(
  packId: string,
  packName: string,
  requestedCount = 1,
  canOpen?: () => boolean
): Promise<{ openedCount: number; newCardsCount: number; busy?: boolean; blockedForChakra?: boolean }> {
  if (canOpen?.() === false || state.currentSettings.dryRun) return { openedCount: 0, newCardsCount: 0 };
  if (isManualOpeningActive()) {
    return { openedCount: 0, newCardsCount: 0, busy: true };
  }
  state.isLiveOpening = true;
  setHudStatusText(`Ouverture live : ${packName}…`);

  try {
    const targetPath = `/ouvrir/${encodeURIComponent(packId)}`;
    if (!await navigateSpaTo(targetPath, { owner: 'boosters' })) {
      return await fallbackApiOpenBooster(packId, packName, requestedCount, canOpen);
    }

    const openModalCloseBtn = document.querySelector(
      ".modal .close, button.close, [class*='modal'] [class*='close'], button[aria-label='Close'], .overlay [class*='close']"
    ) as HTMLElement | null;
    if (openModalCloseBtn && !(openModalCloseBtn as any).disabled) {
      openModalCloseBtn.click();
      await sleep(200);
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));

    const summaryAgainBtn = document.querySelector('.summary button, button.again, button.btn-again') as HTMLElement | null;
    if (summaryAgainBtn && !(summaryAgainBtn as any).disabled) {
      // "Again" can initiate another opening immediately. Use the capped API instead.
      return await fallbackApiOpenBooster(packId, packName, requestedCount, canOpen);
    }

    await waitForElement('.multi, button.btn.btn-open, button.btn-open, button.btn', {
      timeoutMs: 6500
    });

    const targetMult = requestedCount >= 10 ? 10 : requestedCount >= 5 ? 5 : 1;
    const multButtons = Array.from(
      document.querySelectorAll(".multi button, button.mult, [class*='multi'] button")
    ) as HTMLElement[];
    if (multButtons.length > 0) {
      const matchBtn =
        multButtons.find((b) => {
          const txt = (b.textContent || '').trim();
          return txt === `×${targetMult}` || txt === `x${targetMult}`;
        }) ||
        multButtons.find((b) => {
          const txt = (b.textContent || '').trim();
          return txt === '×1' || txt === 'x1';
        });

      if (!matchBtn) return await fallbackApiOpenBooster(packId, packName, requestedCount, canOpen);

      if (matchBtn && !matchBtn.classList.contains('on') && !matchBtn.classList.contains('active')) {
        matchBtn.click();
        await sleep(250);
      }
    }

    const scanCandidateButtons = (): HTMLButtonElement[] =>
      (Array.from(document.querySelectorAll('button.btn.btn-open, button.btn-open, button.btn, button')) as HTMLButtonElement[])
        .filter((btn) => !btn.disabled && (btn.offsetWidth > 0 || btn.offsetHeight > 0));

    let openBtn = scanCandidateButtons().find(isFreeOpenButton);
    if (!openBtn) {
      const force1 = multButtons.find((b) => {
        const txt = (b.textContent || '').trim();
        return txt === '×1' || txt === 'x1';
      });
      if (force1 && !force1.classList.contains('on') && !force1.classList.contains('active')) {
        force1.click();
        await sleep(250);
        openBtn = scanCandidateButtons().find(isFreeOpenButton);
      }
    }

    if (!openBtn) {
      return await fallbackApiOpenBooster(packId, packName, requestedCount, canOpen);
    }

    const openDialog = document.querySelector('dialog[open], .modal, .card-zoom') as any;
    if (openDialog) {
      try { if (typeof openDialog.close === 'function') openDialog.close(); } catch {}
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      await sleep(250);
    }

    let btnText = (openBtn.innerText || '').trim();
    let btnHtml = openBtn.innerHTML || '';
    if (/◆|Chakra/i.test(btnText) || /◆|Chakra/i.test(btnHtml)) {
      const mButtons = Array.from(document.querySelectorAll('button')).filter((b) => /^×\d+$/.test((b.innerText || '').trim()));
      const safeMultiplier = mButtons.find((b) => (b.innerText || '').trim() === '×1') || mButtons[0];
      if (safeMultiplier) {
        safeMultiplier.click();
        await sleep(300);
        const refreshedOpen = Array.from(document.querySelectorAll('button')).find((b) =>
          /Open again|Ouvrir à nouveau|Abrir de nuevo|Open Free|Ouvrir gratuit/i.test((b.innerText || '').trim())
        );
        if (refreshedOpen) openBtn = refreshedOpen;
      }
    }

    btnText = (openBtn.innerText || '').trim();
    btnHtml = openBtn.innerHTML || '';
    const isExplicitlyFree =
      /Free|Gratuit|Gratis/i.test(btnText) ||
      /Free|Gratuit|Gratis/i.test(btnHtml) ||
      openBtn.classList.contains('free') ||
      openBtn.classList.contains('btn-free');
    const containsChakraPrice = /◆|Chakra/i.test(btnText) || /◆|Chakra/i.test(btnHtml);

    if (!isExplicitlyFree || containsChakraPrice) {
      try {
        const apiRes = await fallbackApiOpenBooster(packId, packName, requestedCount, canOpen);
        if (apiRes && apiRes.openedCount > 0) {
          return apiRes;
        }
      } catch {}

      await appendJournal(
        'warn',
        `SÉCURITÉ 0 ◆ : Ce booster n'est pas gratuit (« ${btnText.replace(/\n/g, ' ')} »). Ouverture annulée pour protéger votre Chakra !`
      );
      notifyDesktop(
        'Garde-fou 0 ◆ actif',
        `Ouverture annulée : ce booster requiert du Chakra (« ${btnText.replace(/\n/g, ' ')} »).`,
        'km-guard'
      );
      return { openedCount: 0, newCardsCount: 0, blockedForChakra: true };
    }

    const freeLeftMatch = btnText.match(/(\d+)\s*(?:left|restant|restante)/i);
    const detectedFreeLeft = freeLeftMatch ? parseInt(freeLeftMatch[1], 10) : null;
    if (detectedFreeLeft !== null && detectedFreeLeft <= 0) {
      await appendJournal('warn', "SÉCURITÉ 0 ◆ : Aucun booster gratuit restant détecté sur l'interface. Clic annulé !");
      return { openedCount: 0, newCardsCount: 0, blockedForChakra: true };
    }

    // Settings can change while navigation, selectors or animations are awaited.
    if (canOpen?.() === false || state.currentSettings.dryRun) return { openedCount: 0, newCardsCount: 0 };
    const pullTimestampBefore = Date.now();
    openBtn.click();

    const stageReached = await waitForElement('.reveal, .summary', { timeoutMs: 14000 });
    // The V3 animation may hide the reveal stage. A submitted click must never be replayed.

    const revealStart = Date.now();
    let lastStepAttr: string | null = null;
    let sameStepCount = 0;

    while (stageReached && Date.now() - revealStart < 55000) {
      if (document.querySelector('.summary')) {
        break;
      }

      const activeModal = document.querySelector(".modal, .card-preview, .card-zoom, dialog[open], .wo, [class*='overlay']") as HTMLElement | null;
      if (activeModal && (activeModal.offsetWidth > 0 || activeModal.offsetHeight > 0)) {
        const dismissBtn = activeModal.querySelector("button.close, button[aria-label='Close'], [class*='close'], button.skip") as HTMLElement | null;
        if (dismissBtn) {
          try { dismissBtn.click(); } catch {}
        }
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        await sleep(250);
      }

      const revealAllBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        /Reveal all|Tout révéler|Revelar todo/i.test((b.innerText || '').trim())
      );
      if (revealAllBtn) {
        revealAllBtn.click();
        await sleep(500);
        if (document.querySelector('.summary')) break;
      }

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
      const deckEl = document.querySelector('.reveal .deck, .deck');
      if (deckEl) {
        deckEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
        const stepAttr = deckEl.getAttribute('data-step') || '';
        if (stepAttr === lastStepAttr) {
          sameStepCount++;
          if (sameStepCount >= 2) {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
            const globalSkip = document.querySelector('.reveal button.skip, button.skip, button.reveal-all, .btn-skip') as HTMLElement | null;
            if (globalSkip) globalSkip.click();
          }
        } else {
          lastStepAttr = stepAttr;
          sameStepCount = 0;
        }
      }
      await sleep(550);
    }

    const leftoverDialogs = document.querySelectorAll('dialog[open], .modal, .card-preview, .card-zoom');
    for (const d of Array.from(leftoverDialogs)) {
      try { if (typeof (d as any).close === 'function') (d as any).close(); } catch {}
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    }

    const pullEntry = state.lastPullEvents.find((e) =>
      !e.consumed && e.at >= pullTimestampBefore && (!e.packId || e.packId === packId)
    ) || null;
    if (pullEntry) pullEntry.consumed = true;
    const recentPull = pullEntry?.detail || null;
    const pullId = pullEntry?.pullId || (typeof recentPull?.__kmPullId === 'string' ? recentPull.__kmPullId : undefined);
    const results = Array.isArray(recentPull?.results) ? recentPull.results : recentPull?.cards ? [recentPull] : [];
    const pulledCards = results.flatMap((result: any) => Array.isArray(result.cards) ? result.cards : []);
    const openedCount = results.length;
    if (!openedCount) {
      await appendJournal('warn', 'Ouverture non confirmée par Kyara. Aucun tirage ajouté aux statistiques.');
      return { openedCount: 0, newCardsCount: 0 };
    }

    await journalSoundDrops(results).catch(() => {});
    const newCardsCount = await recordOpenedPulls(pulledCards, openedCount, packName, true, pullId);
    await refreshDashboardSnapshot({ forcePrices: false }).catch(() => null);

    return { openedCount, newCardsCount };
  } catch (err: any) {
    await appendJournal('warn', `Ouverture live « ${packName} » interrompue : ${err.message}`);
    return { openedCount: 0, newCardsCount: 0 };
  } finally {
    state.isLiveOpening = false;
  }
}

export async function executeAutoOpenBoosters(
  dashboard: any,
  options?: { backgroundOnly?: boolean; canContinue?: () => boolean }
): Promise<{ openedCount: number; newCardsCount: number; targetPack?: any; deferredForGame?: boolean; waitReason?: BoosterWaitReason }> {
  let boosters = dashboard?.boosters;
  let openedCount = 0;
  let newCardsCount = 0;
  const revision = state.settingsRevision;
  const initialMode = state.currentSettings.autoOpenMode;
  const initialId = state.currentSettings.autoOpenCustomPackId;
  const unchanged = () => revision === state.settingsRevision && initialMode === state.currentSettings.autoOpenMode &&
    initialId === state.currentSettings.autoOpenCustomPackId && !state.disposed && !state.updatePending &&
    (options?.canContinue?.() ?? true);

  // Decide before the independent Daily step. Only a request pinned to this
  // exact ID and count can guarantee that a stale SPA button won't spend a pull
  // on a different pack or multiplier. Manual openings keep the live flow.
  if (isStrictBoosterMode(state.currentSettings)) {
    const plan = planBoosterOpening(dashboard, state.currentSettings);
    const targetPack = plan.target;
    const wait = (waitReason: BoosterWaitReason) => ({ openedCount, newCardsCount, targetPack, waitReason });
    if (plan.reason || !targetPack) return wait(plan.reason || 'missing');
    const packId = targetPack.packId;
    const pullRevision = state.boosterRevision;
    const observedAt = boosters.observedAt;
    const accountId = boosters.accountId;
    const check = (): BoosterWaitReason | null => {
      if (!unchanged()) return state.currentSettings.masterEnabled ? 'stale' : 'paused';
      if (state.boosterRevision !== pullRevision || boosters.observedAt !== observedAt ||
          boosters.accountId !== accountId || (state.boosterObservedAt && state.boosterObservedAt !== observedAt) ||
          isManualOpeningActive()) return 'stale';
      const current = planBoosterOpening(dashboard, state.currentSettings);
      if (current.reason) return current.reason;
      return current.strict && current.target?.packId === packId && current.count === plan.count ? null : 'stale';
    };
    const blocked = check();
    if (blocked || state.isLiveOpening) return wait(blocked || 'stale');
    try {
      const result = await fallbackApiOpenBooster(packId, targetPack.name, plan.count, () => !check());
      if (!result.openedCount && !state.currentSettings.dryRun) return wait(check() || 'unavailable');
      return { ...result, targetPack };
    } catch (error) {
      const reason = check();
      if (reason) return wait(reason);
      await appendJournal('warn', boosterWaitText('unavailable'));
      return wait('unavailable');
    } finally {
      // Even a timeout can follow a committed pull. Only a new snapshot may retry.
      if (!state.boosterObservedAt || state.boosterObservedAt === observedAt) state.boosterObservedAt = -1;
    }
  }
  if (!boosters) return { openedCount, newCardsCount };

  const canAutoOpenDaily = () =>
    state.currentSettings.autoOpenDailyPack !== false && state.currentSettings.autoOpenUseBonusPacks === true;

  const openBoosterStep = async (
    packId: string,
    packName: string,
    count: number
  ): Promise<{ openedCount: number; newCardsCount: number; deferredForGame?: boolean }> => {
    // Carry the current preference through async navigation and every API fallback.
    // Manual openings omit this guard and remain explicitly authorized.
    const canOpen = () => unchanged() && (packId !== 'daily' || canAutoOpenDaily());
    if (!canOpen()) return { openedCount: 0, newCardsCount: 0 };
    if (Boolean(options?.backgroundOnly) || isBackgroundBoosterContext() || state.isGamesRunning || isMiniGameRoute()) {
      try {
        return await fallbackApiOpenBooster(packId, packName, count, canOpen);
      } catch (err: any) {
        await appendJournal('warn', `Ouverture API « ${packName} » interrompue : ${err?.message || err}`);
        return { openedCount: 0, newCardsCount: 0 };
      }
    }
    if (isManualOpeningActive()) {
      return { openedCount: 0, newCardsCount: 0 };
    }
    return pilotLiveBoosterOpening(packId, packName, count, canOpen);
  };

  let deferredForGame = false;
  // Daily remains independent in Auto, except when the next draw is already
  // reserved for a different mythic pack. Recompute after a successful Daily.
  const protectedNow = state.currentSettings.autoOpenPitySniper !== false && dashboard.me?.pity >= 249;
  if (canAutoOpenDaily() && (!protectedNow || boosters.recommendedPity?.packId === 'daily')) {
    const dailyPack = (boosters.all || []).find((p: any) => p.packId === 'daily');
    if (dailyPack?.canOpenNow) {
      const dailyRes = await openBoosterStep('daily', dailyPack.name || 'Pack du Jour', 1);
      openedCount += dailyRes.openedCount;
      newCardsCount += dailyRes.newCardsCount;
      deferredForGame ||= Boolean(dailyRes.deferredForGame);
      if (dailyRes.openedCount > 0) {
        dashboard = await refreshDashboardSnapshot({ forcePrices: false });
        boosters = dashboard.boosters;
      }
    }
  }

  if (!unchanged()) return { openedCount, newCardsCount };
  const autoWait = planBoosterOpening(dashboard, state.currentSettings).reason;
  if (autoWait) return { openedCount, newCardsCount, waitReason: autoWait };
  const { base: baseTargetPack, target: targetPack } = automaticBoosterTarget(boosters, state.currentSettings);
  if (!targetPack?.canOpenNow || (targetPack.packId === 'daily' && (openedCount > 0 || !canAutoOpenDaily()))) {
    return { openedCount, newCardsCount, ...(deferredForGame ? { deferredForGame: true } : {}) };
  }

  const useBonusPacks = state.currentSettings.autoOpenUseBonusPacks === true;
  if (!useBonusPacks && (targetPack.grantOnly || !targetPack.usesFreePacks)) {
    return { openedCount, newCardsCount, targetPack, ...(deferredForGame ? { deferredForGame: true } : {}) };
  }

  const regularFree = Math.max(0, Number(dashboard?.me?.freePacks) || 0);
  const reserve = targetPack.usesFreePacks
    ? Math.min(regularFree, Math.max(0, Number(state.currentSettings.autoBoosterReserveFree) || 0))
    : 0;
  const baseAvailable = useBonusPacks
    ? Math.max(0, Number(targetPack.openableFreeCount) || 0)
    : Math.min(regularFree, Number(targetPack.autoOpenableFreeCount ?? regularFree));
  const freeAvailable = Math.max(0, baseAvailable - reserve);
  const minBatch = Math.max(1, Math.min(10, Number(state.currentSettings.autoOpenMinBatch) || 1));
  const isGaugeFull = Number(dashboard?.me?.freePacks) >= Number(dashboard?.me?.freePacksMax ?? 10);
  const rawGoldenIn = dashboard?.me?.goldenIn;
  const goldenIn = rawGoldenIn !== null && rawGoldenIn !== undefined && rawGoldenIn !== '' ? Number(rawGoldenIn) : null;
  const pity = Number(dashboard?.me?.pity ?? boosters.pity ?? 0);
  const isSniperExact = Boolean(
    (boosters.isGoldenNext && state.currentSettings.autoOpenGoldenSniper !== false) ||
    (pity >= 249 && state.currentSettings.autoOpenPitySniper !== false)
  );
  if (!freeAvailable || (freeAvailable < minBatch && !isGaugeFull && !isSniperExact)) {
    return { openedCount, newCardsCount, targetPack, ...(deferredForGame ? { deferredForGame: true } : {}) };
  }

  let countToOpen = Math.min(10, freeAvailable);
  // If we switched away from baseTargetPack solely for the exact Golden (10th) or Pity (250th) pull, open 1 exact sniper booster
  if (isSniperExact && baseTargetPack && baseTargetPack.packId !== targetPack.packId) {
    countToOpen = 1;
  } else if (
    goldenIn !== null &&
    Number.isFinite(goldenIn) &&
    goldenIn > 1 &&
    state.currentSettings.autoOpenGoldenSniper !== false &&
    boosters.recommendedGolden &&
    boosters.recommendedGolden.packId !== targetPack.packId
  ) {
    // Stop right before the 10th Golden Booster so it isn't burned inside a batch on a lower-EV pack
    countToOpen = Math.max(1, Math.min(countToOpen, goldenIn - 1));
  }
  if (
    boosters.isPityNear &&
    targetPack.packId === boosters.recommendedPity?.packId &&
    baseTargetPack &&
    baseTargetPack.packId !== targetPack.packId
  ) {
    countToOpen = Math.min(countToOpen, Math.max(1, 250 - pity));
  }

  if (state.currentSettings.autoOpenPitySniper !== false && pity < 249 &&
      boosters.recommendedPity?.packId !== targetPack.packId) {
    countToOpen = Math.min(countToOpen, 249 - pity);
  }
  if (deferredForGame) {
    return { openedCount, newCardsCount, targetPack, deferredForGame: true };
  }
  const liveRes = await openBoosterStep(targetPack.packId, targetPack.name, countToOpen);
  return {
    openedCount: openedCount + liveRes.openedCount,
    newCardsCount: newCardsCount + liveRes.newCardsCount,
    targetPack,
    ...(liveRes.deferredForGame ? { deferredForGame: true } : {})
  };
}
