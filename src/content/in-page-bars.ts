import { kyaraApi } from './api';
import { runtimeCache } from './cache';
import { toggleCockpitOverlay } from './overlay';
import { renderGamesBar } from './in-page-games';
import { formatNumber, t } from '../lib/i18n';
import { resolveListingLimit } from '../lib/analytics/limits';
import { planBoosterOpening } from '../lib/booster-selection';
import { boosterWaitText } from '../lib/booster-wait';

export interface EnhancerContext {
  ownedIds: Set<number>;
  wishlistIds: Set<number>;
  pinnedIds: Set<number>;
  duplicateById: Map<number, any>;
  dashboard: any;
  settings: any;
}

const BAR_IDS = [
  'km-inpage-wiki-bar',
  'km-inpage-market-bar',
  'km-inpage-collection-bar',
  'km-inpage-rebirth-bar',
  'km-inpage-boosters-bar',
  'km-inpage-games-bar'
];

const WIKI_ROUTE_RE = /^\/wiki\/(\d+)/;
const pendingPriceProbes = new Map<number, Promise<number | null>>();

async function probeWikiPrice(charId: number): Promise<number | null> {
  const existing = runtimeCache.collectionPrices.get(charId);
  const cachedMed = Number(existing?.median7d ?? existing?.median30d);
  if (Number.isFinite(cachedMed) && cachedMed > 0) return cachedMed;

  if (!pendingPriceProbes.has(charId)) {
    const req = kyaraApi(`/market/prices/${charId}`, { auth: false })
      .then((res) => {
        const m7 = Number(res?.median7d);
        const m30 = Number(res?.median30d);
        if ((Number.isFinite(m7) && m7 > 0) || (Number.isFinite(m30) && m30 > 0)) {
          runtimeCache.collectionPrices.set(charId, {
            median7d: Number.isFinite(m7) && m7 > 0 ? m7 : null,
            median30d: Number.isFinite(m30) && m30 > 0 ? m30 : null,
            sales7d: Number(res?.sales7d) || 0,
            sales30d: Number.isFinite(Number(res?.sales30d)) ? Number(res.sales30d) : null,
            at: Date.now()
          });
        }
        return (Number.isFinite(m7) && m7 > 0 ? m7 : Number.isFinite(m30) && m30 > 0 ? m30 : null);
      })
      .catch(() => null)
      .then((val) => {
        if (val === null) pendingPriceProbes.delete(charId);
        return val;
      });
    pendingPriceProbes.set(charId, req);
  }
  return pendingPriceProbes.get(charId)!;
}

function sendBgCmd(btn: HTMLButtonElement, payload: Record<string, any>, successLabel?: string): void {
  if (btn.disabled) return;
  const orig = btn.textContent || '';
  btn.disabled = true;
  btn.textContent = '…';
  void chrome.runtime
    .sendMessage(payload)
    .then((res: any) => {
      if (res?.ok && successLabel) {
        btn.textContent = successLabel;
      } else if (!res?.ok && res?.error) {
        btn.textContent = res.error.slice(0, 26);
      } else {
        btn.textContent = orig;
      }
      setTimeout(() => {
        btn.disabled = false;
        btn.textContent = orig;
      }, 1500);
    })
    .catch(() => {
      btn.disabled = false;
      btn.textContent = orig;
    });
}

function pill(text: string, variant = ''): HTMLElement {
  const span = document.createElement('span');
  span.className = `km-inpage-pill${variant ? ` km-inpage-pill--${variant}` : ''}`;
  span.textContent = text;
  return span;
}

function actionBtn(text: string, primary = false, onClick?: (btn: HTMLButtonElement) => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `km-inpage-btn${primary ? ' km-inpage-btn--primary' : ''}`;
  btn.textContent = text;
  if (onClick) btn.addEventListener('click', () => onClick(btn));
  return btn;
}

function mountBarInMain(bar: HTMLElement, sig: string, entityKey?: string): void {
  const main = document.querySelector('main');
  if (!main) return;
  bar.dataset.kmSig = sig;
  if (entityKey) bar.dataset.kmEntity = entityKey;
  const existing = main.firstElementChild as HTMLElement | null;
  if (
    existing &&
    existing.id === bar.id &&
    (existing.dataset.kmSig === sig ||
      (Boolean(entityKey) && existing.dataset.kmEntity === entityKey && Boolean(existing.querySelector('button:disabled'))))
  ) {
    return;
  }
  BAR_IDS.forEach((id) => {
    if (id !== bar.id) document.getElementById(id)?.remove();
  });
  document.getElementById(bar.id)?.remove();
  main.prepend(bar);
}

function createBar(id: string, kanji: string, titleText: string): {
  bar: HTMLElement;
  left: HTMLElement;
  actions: HTMLElement;
} {
  const bar = document.createElement('section');
  bar.id = id;
  bar.className = 'km-inpage-bar';
  bar.setAttribute('aria-label', `Kyara Manager — ${titleText}`);

  const left = document.createElement('div');
  left.className = 'km-inpage-bar__left';
  const seal = document.createElement('span');
  seal.className = 'km-inpage-bar__seal';
  seal.textContent = kanji;
  const title = document.createElement('strong');
  title.className = 'km-inpage-bar__title';
  title.textContent = titleText;
  left.append(seal, title);

  const actions = document.createElement('div');
  actions.className = 'km-inpage-bar__actions';
  bar.append(left, actions);
  return { bar, left, actions };
}

function renderWikiBar(charId: number, ctx: EnhancerContext): void {
  const isOwned = ctx.ownedIds.has(charId);
  const isWish = ctx.wishlistIds.has(charId);
  const isPinned = ctx.pinnedIds.has(charId);
  const cardName =
    runtimeCache.catalogById?.get(charId)?.name ||
    document.querySelector('main h1')?.textContent?.trim() ||
    t('shellCardNumber', { id: charId });
  const { bar, left, actions } = createBar('km-inpage-wiki-bar', '評', cardName);

  if (isWish) left.appendChild(pill(t('shellInPageInWish'), 'wish'));
  else if (isOwned) left.appendChild(pill(t('shellInPageOwned'), 'owned'));
  else left.appendChild(pill(t('shellInPageMissing'), 'missing'));

  const getCachedMed = (): number | null => {
    const p = runtimeCache.collectionPrices.get(charId);
    const v = Number(p?.median7d ?? p?.median30d);
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const cachedMed = getCachedMed();
  const medPill = pill(
    cachedMed !== null ? t('shellInPageMedian', { price: formatNumber(Math.round(cachedMed)) }) : t('shellInPageMedianScan'),
    'gold'
  );
  left.appendChild(medPill);

  const pinBtn = actionBtn(isPinned ? t('shellInPageProtected') : t('shellInPageProtect'), false, (b) =>
    sendBgCmd(b, { type: 'km:cmd:toggle-pin', characterId: charId }, isPinned ? t('shellInPageUnlocked') : t('shellInPageProtected'))
  );
  if (isPinned) pinBtn.classList.add('is-active');

  const initialBudget = cachedMed !== null ? Math.max(5, Math.round(cachedMed * 0.9)) : 20;
  const wishBtn = actionBtn(t('shellInPageAddWish', { price: formatNumber(initialBudget) }), false, (b) => {
    const m = getCachedMed();
    const budgetChakra = m !== null ? Math.max(5, Math.round(m * 0.9)) : 20;
    sendBgCmd(
      b,
      { type: 'km:cmd:wishlist-add', characterId: charId, name: cardName, budgetChakra, autoBuy: true },
      t('shellInPageAddedWish')
    );
  });

  const initialBid = cachedMed !== null ? Math.max(1, Math.round(cachedMed * 0.75)) : 10;
  const orderBtn = actionBtn(t('shellInPageOrder25', { price: formatNumber(initialBid) }), true, (b) => {
    const m = getCachedMed();
    const price = m !== null ? Math.max(1, Math.round(m * 0.75)) : 10;
    sendBgCmd(
      b,
      { type: 'km:cmd:place-buy-order', characterId: charId, price, name: cardName },
      t('shellInPageOrderPlaced')
    );
  });

  actions.appendChild(pinBtn);
  if (!isWish) actions.appendChild(wishBtn);
  actions.append(orderBtn, actionBtn(t('shellHudCockpit'), false, () => toggleCockpitOverlay()));
  const sig = `wiki:${charId}:${isOwned ? 1 : 0}:${isWish ? 1 : 0}:${isPinned ? 1 : 0}:${cachedMed !== null ? Math.round(cachedMed) : 0}`;
  mountBarInMain(bar, sig, `wiki:${charId}`);

  if (cachedMed === null) {
    void probeWikiPrice(charId).then((med) => {
      if (med && med > 0 && bar.isConnected) {
        medPill.textContent = t('shellInPageMedian', { price: formatNumber(Math.round(med)) });
        wishBtn.textContent = t('shellInPageAddWish', { price: formatNumber(Math.max(5, Math.round(med * 0.9))) });
        orderBtn.textContent = t('shellInPageOrder25', { price: formatNumber(Math.max(1, Math.round(med * 0.75))) });
      }
    });
  }
}

export function renderInPageBars(ctx: EnhancerContext): void {
  const path = window.location.pathname || '/';
  const wikiMatch = path.match(WIKI_ROUTE_RE);
  if (wikiMatch) {
    renderWikiBar(Number(wikiMatch[1]), ctx);
    return;
  }

  if (path.startsWith('/marche')) {
    const { bar, left, actions } = createBar('km-inpage-market-bar', '市', t('shellInPageMarketBar'));
    const dealsCount = ctx.dashboard?.deals?.length ?? 0;
    left.appendChild(pill(t('shellInPageDealsCount', { count: formatNumber(dealsCount) }), 'gold'));

    const hideBtn = actionBtn(t('shellInPageHideOwned'), false, (b) => {
      const on = document.body.classList.toggle('km-hide-owned-cards');
      b.classList.toggle('is-active', on);
    });
    hideBtn.classList.toggle('is-active', document.body.classList.contains('km-hide-owned-cards'));

    const hiBtn = actionBtn(t('shellInPageHighlightMissing'), false, (b) => {
      const on = document.body.classList.toggle('km-highlight-missing');
      b.classList.toggle('is-active', on);
    });
    hiBtn.classList.toggle('is-active', document.body.classList.contains('km-highlight-missing'));

    actions.append(
      hideBtn,
      hiBtn,
      actionBtn(t('shellInPageScanMarket'), true, (b) => sendBgCmd(b, { type: 'km:cmd:scan-deals' }, t('shellInPageScanOk'))),
      actionBtn(t('shellInPageBatchesSeries'), false, () => toggleCockpitOverlay())
    );
    const hideOwned = document.body.classList.contains('km-hide-owned-cards') ? 1 : 0;
    const hiMissing = document.body.classList.contains('km-highlight-missing') ? 1 : 0;
    mountBarInMain(bar, `market:${dealsCount}:${hideOwned}:${hiMissing}`, 'market');
    return;
  }

  if (path.startsWith('/collection') && ctx.dashboard?.collectionStats) {
    const cs = ctx.dashboard.collectionStats;
    const { bar, left, actions } = createBar('km-inpage-collection-bar', '集', t('shellInPageDupTitle'));
    const activeCount = ctx.dashboard?.activeListings?.length ?? 0;
    const maxSlots = resolveListingLimit(ctx.settings, ctx.dashboard.me);
    left.append(
      pill(t('shellInPageSellable', { count: formatNumber(cs.sellableDuplicatesCount ?? 0), net: formatNumber(cs.sellableNetTotal ?? 0) }), 'gold'),
      pill(t('shellInPageRecyclable', { count: formatNumber(cs.recyclableDuplicatesCount ?? 0), net: formatNumber(cs.recyclableChakraTotal ?? 0) }), 'owned'),
      pill(t('shellInPageSlots', { used: formatNumber(activeCount), max: formatNumber(maxSlots) }))
    );
    actions.append(
      actionBtn(t('shellInPageAutoSellBtn'), true, (b) => sendBgCmd(b, { type: 'km:cmd:sell-now' }, t('shellInPageSellOk'))),
      actionBtn(t('shellInPageTurboBtn'), false, (b) => sendBgCmd(b, { type: 'km:cmd:bulk-recycle' }, t('shellInPageRecycled'))),
      actionBtn(t('shellHudCockpit'), false, () => toggleCockpitOverlay())
    );
    mountBarInMain(
      bar,
      `collection:${cs.sellableDuplicatesCount ?? 0}:${cs.sellableNetTotal ?? 0}:${cs.recyclableDuplicatesCount ?? 0}:${cs.recyclableChakraTotal ?? 0}:${activeCount}:${maxSlots}`,
      'collection'
    );
    return;
  }

  if (path.startsWith('/renaissance') && ctx.dashboard?.renaissance) {
    const ren = ctx.dashboard.renaissance;
    const { bar, left, actions } = createBar('km-inpage-rebirth-bar', '転', t('shellInPageRebirthTitle'));
    left.append(
      pill(t('shellInPageCyclePct', { pct: Math.round(ren.overallPct ?? 0) }), 'gold'),
      pill(t('shellInPagePayout', { amount: formatNumber(ren.rebirthPayoutChakra ?? 0) }), 'owned')
    );
    if ((ren.blockingListingsCount ?? 0) > 0) {
      left.appendChild(pill(t('shellInPageBlocking', { count: ren.blockingListingsCount }), 'warn'));
      actions.appendChild(
        actionBtn(t('shellInPageCancelBlocking', { count: ren.blockingListingsCount }), true, (b) =>
          sendBgCmd(b, { type: 'km:cmd:cancel-rebirth-blocking-listings' }, t('shellInPageRemoved'))
        )
      );
    }
    actions.appendChild(actionBtn(t('shellInPageBuyBatchMissing'), !ren.blockingListingsCount, () => toggleCockpitOverlay()));
    mountBarInMain(
      bar,
      `rebirth:${Math.round(ren.overallPct ?? 0)}:${ren.rebirthPayoutChakra ?? 0}:${ren.blockingListingsCount ?? 0}`,
      'rebirth'
    );
    return;
  }

  if (path === '/' && ctx.dashboard?.boosters) {
    const { target: rec, reason, strict } = planBoosterOpening(ctx.dashboard, ctx.settings);
    if (!rec && !reason) return;
    const me = ctx.dashboard.me || {};
    const { bar, left, actions } = createBar('km-inpage-boosters-bar', '札', t('shellInPageBoosterSniper'));
    left.append(
      pill(reason ? boosterWaitText(reason) : t('shellInPageBestPack', { name: rec.name, ev: formatNumber(rec.expectedChakraValue ?? 0), prob: rec.probAtLeastOneNewPct }), 'gold'),
      pill(t('shellInPagePityPill', { pity: me.pity ?? 0 })),
      pill(me.goldenIn !== null && me.goldenIn !== undefined && me.goldenIn <= 1 ? t('shellInPageGoldenReady') : t('shellInPageGoldenWait', { count: me.goldenIn ?? '?' }))
    );
    actions.append(
      ...(reason ? [] : [actionBtn(t('shellInPageOpenPack', { name: rec.name }), true, (b) => sendBgCmd(b, {
        type: 'km:cmd:open-recommended', expectedPlayerId: String(me.id), expectedPackId: strict ? rec.packId : null
      }, t('shellInPageOpened')))]),
      actionBtn(t('shellHudCockpit'), false, () => toggleCockpitOverlay())
    );
    mountBarInMain(
      bar,
      `boosters:${rec?.packId}:${reason}:${rec?.expectedChakraValue}:${rec?.probAtLeastOneNewPct}:${me.pity ?? 0}:${me.goldenIn ?? ''}`,
      'boosters'
    );
    return;
  }

  if (path.startsWith('/jouer')) {
    BAR_IDS.forEach((id) => {
      if (id !== 'km-inpage-games-bar') document.getElementById(id)?.remove();
    });
    renderGamesBar(ctx);
    return;
  }

  BAR_IDS.forEach((id) => document.getElementById(id)?.remove());
}
