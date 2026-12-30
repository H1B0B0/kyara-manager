import { kyaraApi } from '../api';
import { readSalesCount, runtimeCache } from '../cache';
import { state } from '../state';
import { appendJournal } from '../journal';
import { marketOwnedQuantities, remainingAfterPurchase, withMarketPermission } from './market-safety';
import { notifyDesktop } from '../utils';
import { getLastScannedListingsCount, scanMarketDealsInternal } from '../scanner';
import { currentListingPrice, evaluateDeal } from '../../lib/analytics/deals';
import { isResaleBlocked } from '../../lib/analytics/fees';
import { RARITY_PRICE_FLOORS } from '../../lib/analytics/constants';
import { OFFICIAL_REBIRTH_1_TARGETS } from '../../lib/analytics/renaissance';
import type { MarketWatchTelemetry, Rarity } from '../../types/kyara';
import { resolveRenaissanceFocus } from '../../types/settings';

const ALL_RARITIES: Rarity[] = ['C', 'U', 'R', 'E', 'L', 'M'];
const DEFAULT_REN_MAX_PRICE: Record<Rarity, number> = { C: 5, U: 6, R: 10, E: 35, L: 140, M: 600 };
let totalBoughtSession = 0;

interface RemainingSnapshot {
  remainingByRarity: Partial<Record<Rarity, number>>;
  liveOwnedCounts: Partial<Record<Rarity, number>>;
}

function computeRemainingByRarity(
  dashboard: any,
  ownedSet: Set<number>,
  s: typeof state.currentSettings
): RemainingSnapshot {
  const remainingByRarity: Partial<Record<Rarity, number>> = {};
  const liveOwnedCounts: Partial<Record<Rarity, number>> = {};
  const renByRarity = dashboard?.renaissance?.byRarity;

  if (renByRarity && typeof renByRarity === 'object') {
    for (const r of ALL_RARITIES) {
      const rem = renByRarity[r]?.remainingForTarget;
      if (typeof rem === 'number' && Number.isFinite(rem)) {
        remainingByRarity[r] = Math.max(0, rem);
      }
    }
  }

  if (runtimeCache.catalogById && runtimeCache.catalogById.size > 0) {
    const ownedCounts: Record<Rarity, number> = { C: 0, U: 0, R: 0, E: 0, L: 0, M: 0 };
    const catalogCounts: Record<Rarity, number> = { C: 0, U: 0, R: 0, E: 0, L: 0, M: 0 };
    for (const [cid, ch] of runtimeCache.catalogById.entries()) {
      const r = (ch?.rarity || 'C') as Rarity;
      if (!ALL_RARITIES.includes(r)) continue;
      catalogCounts[r] += 1;
      if (ownedSet.has(Number(cid))) {
        ownedCounts[r] += 1;
      }
    }
    for (const r of ALL_RARITIES) {
      if (catalogCounts[r] <= 0) continue;
      const explicitRaw = s.renaissanceTargets?.[r];
      const explicitTarget =
        explicitRaw !== undefined && explicitRaw !== null && Number.isFinite(Number(explicitRaw)) && Number(explicitRaw) >= 0
          ? Math.floor(Number(explicitRaw))
          : NaN;
      const dashTarget = Number(renByRarity?.[r]?.target);
      const rawTarget = Number.isFinite(explicitTarget)
        ? explicitTarget
        : Number.isFinite(dashTarget) && dashTarget > 0
          ? Math.floor(dashTarget)
          : OFFICIAL_REBIRTH_1_TARGETS[r];
      const target = Number.isFinite(explicitTarget) ? Math.min(catalogCounts[r], rawTarget) : rawTarget;
      const dashTotal = Number(renByRarity?.[r]?.total);
      const hasCompleteCatalog =
        catalogCounts[r] >= target && !(Number.isFinite(dashTotal) && dashTotal > catalogCounts[r]);
      if (hasCompleteCatalog) {
        liveOwnedCounts[r] = ownedCounts[r];
        remainingByRarity[r] = Math.max(0, target - ownedCounts[r]);
      } else if (remainingByRarity[r] === undefined && !renByRarity) {
        remainingByRarity[r] = Math.max(0, rawTarget - ownedCounts[r]);
      }
    }
  }

  return { remainingByRarity, liveOwnedCounts };
}

function syncDashboardRenaissance(
  baseDashboard: any,
  remainingByRarity: Partial<Record<Rarity, number>>,
  liveOwnedCounts: Partial<Record<Rarity, number>>,
  boughtByRarity: Partial<Record<Rarity, number>>
): any {
  const ren = baseDashboard?.renaissance;
  if (!ren?.byRarity || typeof ren.byRarity !== 'object') return ren;

  const nextByRarity: Record<string, any> = { ...ren.byRarity };
  let changed = false;

  for (const r of ALL_RARITIES) {
    const prevEntry = nextByRarity[r];
    if (!prevEntry || typeof prevEntry !== 'object') continue;
    const boughtR = boughtByRarity[r] || 0;
    const prevRem =
      typeof prevEntry.remainingForTarget === 'number' && Number.isFinite(prevEntry.remainingForTarget)
        ? Math.max(0, prevEntry.remainingForTarget)
        : undefined;
    const nextRem =
      liveOwnedCounts[r] !== undefined && remainingByRarity[r] !== undefined
        ? remainingByRarity[r]
        : boughtR > 0 && prevRem !== undefined
          ? Math.max(0, prevRem - boughtR)
          : prevRem;
    const prevOwned =
      typeof prevEntry.owned === 'number' && Number.isFinite(prevEntry.owned) ? prevEntry.owned : undefined;
    const nextOwned =
      prevOwned === undefined
        ? undefined
        : liveOwnedCounts[r] !== undefined
          ? liveOwnedCounts[r]! + boughtR
          : boughtR > 0
            ? prevOwned + boughtR
            : prevOwned;

    if (nextRem === prevRem && nextOwned === prevOwned) continue;
    changed = true;
    const updated: Record<string, any> = { ...prevEntry };
    if (nextRem !== undefined) updated.remainingForTarget = nextRem;
    if (nextOwned !== undefined) {
      updated.owned = nextOwned;
      if (typeof prevEntry.total === 'number' && Number.isFinite(prevEntry.total)) {
        updated.missing = Math.max(0, prevEntry.total - nextOwned);
      }
      if (typeof prevEntry.target === 'number' && prevEntry.target > 0) {
        updated.targetPct = Math.min(100, Math.round((nextOwned / prevEntry.target) * 1000) / 10);
      }
    }
    nextByRarity[r] = updated;
  }

  return changed ? { ...ren, byRarity: nextByRarity } : ren;
}

export async function executeAutoBuy(
  dashboard: any,
  options: { manual?: boolean } = {}
): Promise<{ boughtCount: number; dealsFound: number }> {
  if ((!options.manual && state.currentSettings.masterEnabled !== true) || dashboard?.authenticated === false) {
    return { boughtCount: 0, dealsFound: 0 };
  }
  return withMarketPermission(canContinue => runMarketScan(dashboard, options, canContinue));
}

async function runMarketScan(
  dashboard: any,
  options: { manual?: boolean },
  canContinue: () => boolean
): Promise<{ boughtCount: number; dealsFound: number }> {
  const s = state.currentSettings;
  const marketBuyEnabled = Boolean(
    s.autoBuyFlipEnabled ||
    s.autoMarketEnabled ||
    s.autoBuyMissingEnabled ||
    s.wishlistAutoBuyEnabled ||
    s.renaissanceFocusEnabled
  );
  if (!canContinue() || (!marketBuyEnabled && !options.manual)) {
    return { boughtCount: 0, dealsFound: 0 };
  }

  const attempted = new Set<number>();
  const [rawColl, initialBoot] = await Promise.all([
    kyaraApi('/me/collection?lean=1'),
    kyaraApi('/me/bootstrap').catch(() => null)
  ]);
  if (!canContinue()) return { boughtCount: 0, dealsFound: 0 };
  const ownedQuantity = marketOwnedQuantities(rawColl);
  const ownedSet = new Set(ownedQuantity.keys());

  const { kmWishlist } = (await chrome.storage.local.get('kmWishlist')) as { kmWishlist?: any[] };
  const wishlistMap = new Map((Array.isArray(kmWishlist) ? kmWishlist : []).map((w: any) => [Number(w.characterId), w]));

  const initialProfile = initialBoot?.me || initialBoot;
  const accountId = initialProfile?.id ?? dashboard?.me?.id;
  if (accountId != null && dashboard?.me?.id != null && String(accountId) !== String(dashboard.me.id)) {
    return { boughtCount: 0, dealsFound: 0 };
  }
  const rawBootChakra = initialProfile?.chakra;
  const bootChakra = rawBootChakra != null && rawBootChakra !== '' ? Number(rawBootChakra) : NaN;
  const rawDashChakra = dashboard?.me?.chakra;
  const dashChakra = rawDashChakra != null && rawDashChakra !== '' ? Number(rawDashChakra) : NaN;
  let currentChakra = Number.isFinite(bootChakra)
    ? bootChakra
    : Number.isFinite(dashChakra)
      ? dashChakra
      : 0;

  const { remainingByRarity, liveOwnedCounts } = computeRemainingByRarity(dashboard, ownedSet, s);

  const configuredFocus = resolveRenaissanceFocus(s);
  const activeFocusRarities = configuredFocus.filter(
    (r) => remainingByRarity[r] === undefined || remainingByRarity[r]! > 0
  );
  const effectiveFocus = activeFocusRarities.length > 0 ? activeFocusRarities : configuredFocus;
  const evalSettings = { ...s, renaissanceTargetRarities: effectiveFocus };

  const deals = await scanMarketDealsInternal(
    ownedSet,
    wishlistMap,
    currentChakra,
    { autoBuy: true, ...(s.renaissanceFocusEnabled && { focusRarities: effectiveFocus }) }
  );

  const getRenMaxPrice = (rarity: Rarity, refMedian?: number | null): number => {
    const configured = Number(s.batchBuyDefaultMaxPrice?.[rarity]);
    const baseCap =
      Number.isFinite(configured) && configured > 0
        ? configured
        : Number(s.autoBuyMissingMaxPrice) || DEFAULT_REN_MAX_PRICE[rarity] || 25;
    if (refMedian != null && Number.isFinite(refMedian) && refMedian > 0) {
      if (refMedian > baseCap) {
        return Math.min(Math.round(baseCap * 1.6), Math.round(refMedian));
      }
      if (refMedian < baseCap) {
        return Math.min(
          baseCap,
          Math.max((RARITY_PRICE_FLOORS[rarity] || 3) + 2, Math.round(refMedian * 1.15))
        );
      }
    }
    return baseCap;
  };
  const isWithinRenCap = (rarity: Rarity, deal: any): boolean =>
    (deal.refMedian == null || deal.discountPct >= -15) &&
    deal.buyPrice <= getRenMaxPrice(rarity, deal.refMedian);

  // Deep scan fallback: when the player already owns ~90%+ of a rarity (e.g. 487/505 Epics),
  // pages 1-2 of price_asc often contain only already-owned cards. Walk pages 3-5 to find unowned ones.
  if (s.renaissanceFocusEnabled && activeFocusRarities.length > 0) {
    const existingIds = new Set<string>(deals.map((d: any) => String(d.listingId)));
    for (const r of activeFocusRarities) {
      if (!canContinue()) break;
      const hasBuyableForRarity = deals.some(
        (d: any) => d.rarity === r && !ownedSet.has(d.characterId) && isWithinRenCap(r, d)
      );
      if (hasBuyableForRarity) continue;
      const capPrice = getRenMaxPrice(r, null);
      for (let page = 3; page <= 5; page += 1) {
        if (!canContinue()) break;
        const res = await kyaraApi(
          `/market/listings?type=fixed&sort=price_asc&rarity=${encodeURIComponent(r)}&pageSize=50&page=${page}`,
          { auth: true }
        ).catch(() => ({ items: [] }));
        const items = Array.isArray(res?.items) ? res.items : [];
        if (items.length === 0) break;
        let foundInPage = 0;
        let lowestInPage = Infinity;
        for (const item of items) {
          const price = Number(item?.price);
          if (Number.isFinite(price) && price < lowestInPage) lowestInPage = price;
          if (!item?.id || existingIds.has(String(item.id))) continue;
          const cid = Number(item.character?.id ?? item.characterId);
          if (!Number.isFinite(cid) || cid <= 0 || ownedSet.has(cid)) continue;
          const d: any = evaluateDeal(item, runtimeCache.collectionPrices.get(cid) || {}, ownedSet, evalSettings);
          if (d && d.isRenaissanceNeed && isWithinRenCap(r, d)) {
            existingIds.add(String(item.id));
            deals.push(d);
            foundInPage += 1;
          }
        }
        if (foundInPage >= 5 || lowestInPage > capPrice * 1.6) break;
      }
    }
  }

  const minReserve = Number(s.autoBuyMinChakraReserve ?? 500);
  if (!Number.isSafeInteger(minReserve) || minReserve < 0) throw new Error('Réserve Chakra invalide.');
  let boughtCount = 0;
  let blockedFlips = 0;
  const boughtByRarity: Partial<Record<Rarity, number>> = {};

  for (const deal of deals) {
    if (!canContinue()) break;
    if (attempted.has(deal.characterId)) continue;
    const rarity = deal.rarity as Rarity;
    const rarityRemaining = remainingByRarity[rarity];
    const rarityStillNeededForRenaissance = rarityRemaining === undefined || rarityRemaining > 0;
    let shouldBuyFlip = Boolean((s.autoBuyFlipEnabled === true || s.autoMarketEnabled === true) && deal.isGoodFlip);
    const isRenaissanceBuy =
      s.renaissanceFocusEnabled === true &&
      activeFocusRarities.includes(rarity) &&
      rarityStillNeededForRenaissance &&
      !ownedSet.has(deal.characterId) &&
      isWithinRenCap(rarity, deal);
    const shouldBuyMissing =
      (s.autoBuyMissingEnabled === true && !ownedSet.has(deal.characterId) && Boolean(deal.isGoodMissingBuy)) ||
      isRenaissanceBuy;
    const shouldBuyWish = Boolean(s.wishlistAutoBuyEnabled === true && deal.autoBuyWish && !ownedSet.has(deal.characterId));
    if (!shouldBuyFlip && !shouldBuyMissing && !shouldBuyWish) continue;

    if (currentChakra - deal.buyPrice < minReserve) {
      continue;
    }

    try {
      const [freshListing, bootstrap] = await Promise.all([
        kyaraApi(`/market/listings/${encodeURIComponent(deal.listingId)}`, { auth: true }),
        kyaraApi('/me/bootstrap').catch(() => null)
      ]);
      if (!canContinue()) break;
      const freshPrice = currentListingPrice(freshListing, deal);
      if (freshPrice == null || freshPrice > deal.buyPrice) continue;
      const profile = bootstrap?.me || bootstrap;
      if (accountId != null && String(profile?.id) !== String(accountId)) break;
      const balance = profile?.chakra;
      if (!Number.isSafeInteger(balance) || balance < 0) break;
      currentChakra = boughtCount ? Math.min(balance, currentChakra) : balance;
      if (currentChakra - freshPrice < minReserve) continue;

      // A cached median and an aggregate weekly count are estimates, not evidence
      // that the expected resale price is supported today. Demand can still disappear.
      if (shouldBuyFlip) {
        const id = Number(deal.characterId);
        const listingCharId = Number(freshListing.character?.id ?? freshListing.characterId);
        const target = Number(deal.targetResalePrice);
        const positivePrice = (v: unknown): number | null => {
          if (typeof v !== 'number' && (typeof v !== 'string' || !v.trim())) return null;
          const n = Number(v);
          return Number.isFinite(n) && n > 0 ? n : null;
        };
        let supported = false;
        // Don't accumulate another speculative copy while an earlier surplus is
        // still held, and don't reuse the same signal for two writes in this run.
        if (Number.isSafeInteger(id) && id > 0 && listingCharId === id &&
            !isResaleBlocked(freshListing) &&
            Number.isFinite(target) && target > 0 &&
            (ownedQuantity.get(id) ?? 0) <= 1) {
          const recent = await kyaraApi(`/market/prices/${id}`, {
            auth: false, bypassSharedMarketCache: true
          }).catch(() => null);
          const volume = readSalesCount(recent?.sales7d);
          const recentMedian = positivePrice(recent?.median24h ?? recent?.median1d);
          const recentLast = positivePrice(recent?.lastPrice);
          const lowestFixed = positivePrice(recent?.lowestFixed ?? recent?.lowestPrice);
          // Both recent price signals must support the original target. The
          // weekly volume alone is never enough, including a real volume of 6.
          if (volume !== null && volume > 0 && recentMedian !== null && recentLast !== null &&
              recentMedian >= target && recentLast >= target && (lowestFixed == null || freshPrice <= lowestFixed)) {
            const checked = evaluateDeal(freshListing, recent, ownedSet, evalSettings);
            supported = Boolean(checked?.isGoodFlip && Number(checked.targetResalePrice) >= target);
          }
        }
        shouldBuyFlip = supported;
        if (!supported) blockedFlips += 1;
      }
      if (!shouldBuyFlip && !shouldBuyMissing && !shouldBuyWish) continue;
      const canWrite = () => canContinue() && currentListingPrice(freshListing, deal) === freshPrice;
      if (!canWrite()) continue;
      // A timeout may mask a completed purchase, including a collection buy.
      attempted.add(deal.characterId);

      if (s.dryRun) {
        boughtCount += 1;
        currentChakra -= freshPrice;
        const wasUnowned = !ownedSet.has(deal.characterId);
        ownedSet.add(deal.characterId);
        ownedQuantity.set(deal.characterId, (ownedQuantity.get(deal.characterId) ?? 0) + 1);
        if (wasUnowned && remainingByRarity[rarity] !== undefined) {
          remainingByRarity[rarity] = Math.max(0, remainingByRarity[rarity]! - 1);
        }
        await appendJournal(
          'buy',
          `[SIMULATION] Achèterait ${deal.name} [${deal.rarity}] à ${freshPrice} ◆ (${
            shouldBuyWish ? 'Envie de collection' : shouldBuyFlip ? `Flip net +${deal.flipProfit} ◆` : isRenaissanceBuy ? `Renaissance [${deal.rarity}]` : 'Carte manquante'
          })`,
          { dryRun: true, characterId: deal.characterId, name: deal.name, rarity: deal.rarity, price: freshPrice }
        );
        continue;
      }

      const buyRes = await kyaraApi(`/market/listings/${encodeURIComponent(deal.listingId)}/buy`, {
        method: 'POST',
        withPass: true,
        priority: 'high',
        canWrite
      });
      boughtCount += 1;
      currentChakra = remainingAfterPurchase(currentChakra, freshPrice, buyRes?.user?.chakra);
      const wasUnowned = !ownedSet.has(deal.characterId);
      ownedSet.add(deal.characterId);
      ownedQuantity.set(deal.characterId, (ownedQuantity.get(deal.characterId) ?? 0) + 1);
      if (wasUnowned) {
        boughtByRarity[rarity] = (boughtByRarity[rarity] || 0) + 1;
        if (remainingByRarity[rarity] !== undefined) {
          remainingByRarity[rarity] = Math.max(0, remainingByRarity[rarity]! - 1);
        }
      }
      const reasonTag = shouldBuyWish
        ? `Envie de collection (budget max : ${deal.wishlistMatch?.maxBudget} ◆)`
        : shouldBuyFlip
          ? `Flip : revente cible ~${deal.targetResalePrice} ◆ (net +${deal.flipProfit} ◆, -${deal.discountPct}%)`
          : isRenaissanceBuy
            ? `Renaissance [${deal.rarity}] (médiane ${deal.refMedian ?? '?'} ◆)`
            : `Nouvelle carte pour la collection (médiane ${deal.refMedian ?? '?'} ◆)`;
      await appendJournal('buy', `Achat auto : ${deal.name} [${deal.rarity}] pour ${freshPrice} ◆ · ${reasonTag}`, {
        characterId: deal.characterId,
        name: deal.name,
        rarity: deal.rarity,
        price: freshPrice,
        mode: shouldBuyWish ? 'wishlist' : shouldBuyFlip ? 'flip' : isRenaissanceBuy ? 'renaissance' : 'missing',
        targetResalePrice: deal.targetResalePrice ?? null,
        flipProfit: deal.flipProfit ?? null,
        refMedian: deal.refMedian ?? null
      });
      notifyDesktop(
        shouldBuyWish ? 'Carte de vos envies achetée !' : 'Bon plan acheté !',
        `${deal.name} [${deal.rarity}] achetée à ${freshPrice} ◆ (${reasonTag})`,
        'km-buy'
      );
    } catch (err: any) {
      const code = String(err?.code || '');
      const status = Number(err?.status);
      const isAlreadyGone =
        status === 404 || status === 409 || code === 'listing_closed' || code === 'listing_already_sold';
      if (!isAlreadyGone) {
        await appendJournal('warn', `Achat annulé sur ${deal.name} : ${err?.message || code || 'erreur inconnue'}`);
      }
      if (code === 'pass_required' || code === 'market_locked' || code === 'insufficient_chakra') {
        break;
      }
    }
  }

  totalBoughtSession += boughtCount;
  const scannedListings = Math.max(deals.length, getLastScannedListingsCount());
  const lastNote =
    boughtCount > 0
      ? `${boughtCount} achat(s) effectué(s) sur ${deals.length} opportunité(s)`
      : deals.length > 0
        ? `${deals.length} opportunité(s) analysée(s)`
        : 'Aucune opportunité sur ce scan';
  const marketWatch: MarketWatchTelemetry = {
    active: Boolean(canContinue() && state.currentSettings.masterEnabled && marketBuyEnabled),
    lastScanAt: Date.now(),
    scannedListings,
    dealsFound: deals.length,
    boughtLastTick: boughtCount,
    totalBoughtSession,
    lastNote: blockedFlips > 0 ? `${lastNote} · ${blockedFlips} flip(s) écarté(s) par prudence` : lastNote
  };

  const { kmDashboard } = (await chrome.storage.local.get('kmDashboard')) as { kmDashboard?: any };
  const baseDashboard =
    kmDashboard && typeof kmDashboard === 'object'
      ? kmDashboard
      : dashboard && typeof dashboard === 'object'
        ? dashboard
        : null;
  if (baseDashboard && (accountId == null || baseDashboard.me?.id == null || String(baseDashboard.me.id) === String(accountId))) {
    const nextRenaissance = !s.dryRun
      ? syncDashboardRenaissance(baseDashboard, remainingByRarity, liveOwnedCounts, boughtByRarity)
      : baseDashboard.renaissance;
    await chrome.storage.local
      .set({
        kmDashboard: {
          ...baseDashboard,
          ...(nextRenaissance !== undefined ? { renaissance: nextRenaissance } : {}),
          deals: deals.slice(0, 100),
          marketWatch,
          me: baseDashboard.me && !s.dryRun
            ? { ...baseDashboard.me, chakra: Number.isFinite(currentChakra) ? currentChakra : baseDashboard.me.chakra }
            : baseDashboard.me,
          updatedAt: Date.now()
        }
      })
      .catch(() => {});
  }

  if (boughtCount > 0 || options.manual) {
    await appendJournal('info', `Observation marché : ${deals.length} opportunité(s) analysée(s), ${boughtCount} achat(s)`);
  }

  return { boughtCount, dealsFound: deals.length };
}
