import { kyaraApi } from './api';
import { ensureCatalog, ensureCollectionPrices, ensureFairPlayPrices, PRICES_TTL_MS, readSalesCount, runtimeCache } from './cache';
import { state } from './state';
import { notifyDesktop } from './utils';
import { evaluateDeal } from '../lib/analytics/deals';
import { evaluateWishlistMatch } from '../lib/analytics/wishlist';
import { mapLimit } from '../lib/concurrency';
import type { Rarity } from '../types/kyara';

const MARKET_PRICE_NEG_CACHE_TTL_MS = 5 * 60 * 1000;

let previousTradesCount = 0;
let lastScannedListingsCount = 0;
const WISH_PROBE_LIMIT = 20;
// Preview refreshes must not consume the next group scheduled for automatic checks.
const nextWishId = { preview: 0, watch: 0 };

function pickNum(allowZero: boolean, ...vals: unknown[]): number | null {
  for (const v of vals) {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean') continue;
    const n = Number(v);
    if (Number.isFinite(n) && (allowZero ? n >= 0 : n > 0)) return n;
  }
  return null;
}

/**
 * Hydrates `runtimeCache.collectionPrices` from inline listing price payloads (`item.prices`,
 * `item`, `item.character`) and returns the set of character IDs that still require bulk lookup.
 */
export function hydrateInlineListingPrices(combined: any[], now = Date.now()): Set<number> {
  const missingPriceIds = new Set<number>();
  for (const item of combined) {
    const charId = Number(item?.character?.id ?? item?.characterId);
    if (!Number.isFinite(charId) || charId <= 0) continue;

    const cached = runtimeCache.collectionPrices.get(charId);
    const pricesObj =
      item?.prices && typeof item.prices === 'object' && !Array.isArray(item.prices)
        ? item.prices
        : null;
    const inlineM24 = pickNum(false, pricesObj?.median24h, pricesObj?.median1d, item?.median24h);
    const inlineM7 = pickNum(false, pricesObj?.median7d, item?.median7d, item?.character?.median7d);
    const inlineM30 = pickNum(false, pricesObj?.median30d, item?.median30d, item?.character?.median30d);
    const inlineLast = pickNum(false, pricesObj?.lastPrice, item?.lastPrice, item?.character?.lastPrice);
    const inlineS7 = readSalesCount(pricesObj?.sales7d ?? item?.sales7d ?? item?.character?.sales7d);
    const inlineS30 = readSalesCount(pricesObj?.sales30d ?? item?.sales30d ?? item?.character?.sales30d);
    const inlineLowest = pickNum(false, pricesObj?.lowestFixed, pricesObj?.lowestPrice, item?.lowestFixed, item?.character?.lowestFixed);

    const isPositiveCached = Boolean(cached && Number(cached.median7d) > 0);
    const isPosExpired = !cached || now - Number(cached.at || 0) > PRICES_TTL_MS;
    const shouldRefresh = !cached || isPosExpired || !isPositiveCached;

    const hasInline = Boolean(pricesObj) || inlineM7 !== null || inlineM30 !== null || inlineLast !== null;
    if (hasInline && shouldRefresh) {
      const cachedFresh = Boolean(cached && now - Number(cached.at || 0) <= PRICES_TTL_MS);
      const hasFreshInlineTs = Boolean(pricesObj) || inlineM7 !== null || inlineM30 !== null;
      runtimeCache.collectionPrices.set(charId, {
        ...cached,
        median24h: inlineM24 ?? (cachedFresh ? (cached?.median24h ?? null) : null),
        median7d: inlineM7 ?? (cachedFresh && isPositiveCached ? cached!.median7d : null),
        median30d: inlineM30 ?? (cachedFresh ? (cached?.median30d ?? null) : null),
        lastPrice: inlineLast ?? (cachedFresh ? (cached?.lastPrice ?? null) : null),
        sales7d: inlineS7,
        sales30d: inlineS30 ?? (cachedFresh ? (cached?.sales30d ?? null) : null),
        lowestFixed: inlineLowest ?? cached?.lowestFixed ?? null,
        at: hasFreshInlineTs ? now : (cached?.at ?? 0),
        source: pricesObj || inlineM7 !== null ? 'listing' : cached?.source,
        ...(hasFreshInlineTs ? { _marketPriceAt: now } : {})
      });
    }
    if (pricesObj || inlineM7 !== null) {
      missingPriceIds.delete(charId);
      continue;
    }

    if (!cached) {
      missingPriceIds.add(charId);
    } else if (isPositiveCached) {
      if (now - Number(cached.at || 0) > PRICES_TTL_MS) {
        missingPriceIds.add(charId);
      }
    } else {
      const negTs = Math.max(Number(cached.at || 0), Number(cached._marketPriceAt || 0));
      if (!negTs || now - negTs > MARKET_PRICE_NEG_CACHE_TTL_MS) {
        missingPriceIds.add(charId);
      }
    }
  }
  return missingPriceIds;
}

export function getLastScannedListingsCount(): number {
  return lastScannedListingsCount;
}

export async function scanMarketDealsInternal(
  ownedSet: Set<number>,
  wishlistMap: Map<number, any> = new Map(),
  userChakra = 0,
  options: { rarity?: string; focusRarities?: Rarity[]; autoBuy?: boolean } = {}
): Promise<any[]> {
  const queries = [
    '/market/listings?sort=newest&pageSize=50&page=1',
    '/market/listings?type=fixed&sort=price_asc&pageSize=50&page=1',
    '/market/listings?type=fixed&sort=price_asc&pageSize=50&page=2'
  ];

  if (options.rarity && options.rarity !== 'ALL') {
    queries.push(`/market/listings?type=fixed&sort=price_asc&rarity=${encodeURIComponent(options.rarity)}&pageSize=50&page=1`);
    queries.push(`/market/listings?type=fixed&sort=price_asc&rarity=${encodeURIComponent(options.rarity)}&pageSize=50&page=2`);
  } else if (state.currentSettings.renaissanceFocusEnabled || options.focusRarities?.length) {
    const rawFocus = options.focusRarities?.length
      ? options.focusRarities
      : state.currentSettings.renaissanceTargetRarities?.length
        ? state.currentSettings.renaissanceTargetRarities
        : (['C', 'U', 'R', 'E'] as Rarity[]);
    for (const r of rawFocus) {
      queries.push(`/market/listings?type=fixed&sort=price_asc&rarity=${encodeURIComponent(r)}&pageSize=50&page=1`);
      queries.push(`/market/listings?type=fixed&sort=price_asc&rarity=${encodeURIComponent(r)}&pageSize=50&page=2`);
      queries.push(`/market/listings?type=fixed&sort=newest&rarity=${encodeURIComponent(r)}&pageSize=50&page=1`);
    }
    if (state.currentSettings.autoMarketEnabled || state.currentSettings.autoBuyFlipEnabled) {
      for (const highR of ['L', 'M'] as Rarity[]) {
        if (!rawFocus.includes(highR)) {
          queries.push(`/market/listings?type=fixed&sort=price_asc&rarity=${highR}&pageSize=50&page=1`);
        }
      }
    }
  } else if (state.currentSettings.autoBuyMissingEnabled || state.currentSettings.autoMarketEnabled || state.currentSettings.autoBuyFlipEnabled) {
    for (const r of ['U', 'R', 'E', 'L', 'M'] as Rarity[]) {
      queries.push(`/market/listings?type=fixed&sort=price_asc&rarity=${r}&pageSize=50&page=1`);
    }
  }

  const scanConc = state.currentSettings.multiAccountSafeMode ? 2 : 4;
  const pageResults = await mapLimit(queries, scanConc, async (q) => {
    if ((state.apiCooldownUntil || 0) > Date.now()) return { items: [] };
    try {
      return (await kyaraApi(q, { auth: true })) || { items: [] };
    } catch {
      return { items: [] };
    }
  });
  const pages = pageResults.map((r) => (r.status === 'fulfilled' ? r.value : { items: [] }));

  const seen = new Set<string>();
  const combined: any[] = [];
  const pushUniqueListings = (items: unknown) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!item?.id) continue;
      const idKey = String(item.id);
      if (seen.has(idKey)) continue;
      seen.add(idKey);
      combined.push(item);
    }
  };
  for (const page of pages) {
    pushUniqueListings(page?.items);
  }

  if (wishlistMap && wishlistMap.size > 0) {
    const candidates = new Set<number>();
    for (const [key, wish] of wishlistMap.entries()) {
      if (options.autoBuy && (!state.currentSettings.wishlistAutoBuyEnabled || wish?.autoBuy !== true)) continue;
      const cid = Number(wish?.characterId ?? wish?.id ?? key);
      if (Number.isSafeInteger(cid) && cid > 0 && !ownedSet?.has(cid)) candidates.add(cid);
    }
    if (candidates.size > 0) {
      const ids = [...candidates];
      const lane = options.autoBuy ? 'watch' : 'preview';
      const start = Math.max(0, ids.indexOf(nextWishId[lane]));
      const wishIds = ids.slice(start, start + WISH_PROBE_LIMIT);
      nextWishId[lane] = ids[start + wishIds.length] ?? ids[0];
      const wishResults = await mapLimit(wishIds, scanConc, async (cid) => {
        if ((state.apiCooldownUntil || 0) > Date.now()) return [];
        try {
          const res = await kyaraApi(
            `/market/listings?characterId=${cid}&type=fixed&sort=price_asc&pageSize=3`,
            { auth: true }
          );
          return Array.isArray(res?.items) ? res.items : [];
        } catch {
          return [];
        }
      });
      for (const res of wishResults) {
        if (res.status === 'fulfilled') {
          pushUniqueListings(res.value);
        }
      }
    }
  }

  lastScannedListingsCount = combined.length;

  // Hydrate inline & collection prices first, then probe /market/prices/:id for unowned cards
  const missingPriceIds = hydrateInlineListingPrices(combined, Date.now());
  if (missingPriceIds.size > 0) {
    await ensureCollectionPrices(Array.from(missingPriceIds), false);
  }

  const priceCheckNow = Date.now();
  const hasFreshPriceOrNegCache = (cid: number): boolean => {
    const p = runtimeCache.collectionPrices.get(cid);
    if (!p) return false;
    const hasValidPrice =
      (Number.isFinite(Number(p.median7d)) && Number(p.median7d) > 0) ||
      (Number.isFinite(Number(p.median30d)) && Number(p.median30d) > 0);
    if (hasValidPrice && priceCheckNow - Number(p.at || 0) <= PRICES_TTL_MS) {
      return true;
    }
    if (p._marketPriceAt && priceCheckNow - p._marketPriceAt < MARKET_PRICE_NEG_CACHE_TTL_MS) {
      return true;
    }
    return false;
  };
  const newestItems = Array.isArray(pages[0]?.items) ? pages[0].items : [];
  const cheapestItems = [...combined].sort((a, b) => (Number(a?.price) || Infinity) - (Number(b?.price) || Infinity));
  const stillMissingSet = new Set<number>();
  const maxLen = Math.max(newestItems.length, cheapestItems.length);
  for (let i = 0; i < maxLen && stillMissingSet.size < 24; i += 1) {
    for (const candidate of [newestItems[i], cheapestItems[i]]) {
      if (!candidate || stillMissingSet.size >= 24) continue;
      const cid = Number(candidate.character?.id ?? candidate.characterId);
      if (Number.isFinite(cid) && cid > 0 && !hasFreshPriceOrNegCache(cid)) {
        stillMissingSet.add(cid);
      }
    }
  }
  if (stillMissingSet.size > 0 && (state.apiCooldownUntil || 0) <= Date.now()) {
    await mapLimit(Array.from(stillMissingSet), state.currentSettings.multiAccountSafeMode ? 2 : 4, async (cid) => {
      if ((state.apiCooldownUntil || 0) > Date.now()) return;
      let res: any = null;
      try {
        res = await kyaraApi(`/market/prices/${cid}`, { auth: false });
      } catch {
        res = null;
      }
      if (!res || typeof res !== 'object') return;
      const fetchedAt = Date.now();
      const existing = runtimeCache.collectionPrices.get(cid);
      const validM24 = pickNum(false, res.median24h, res.median1d);
      const m7 = Number(res.median7d);
      const m30 = Number(res.median30d);
      const validM7 = Number.isFinite(m7) && m7 > 0 ? m7 : null;
      const validM30 = Number.isFinite(m30) && m30 > 0 ? m30 : null;
      const validLast = pickNum(false, res.lastPrice);
      if (validM7 || validM30 || validM24) {
        runtimeCache.collectionPrices.set(cid, {
          ...existing,
          median24h: validM24 ?? existing?.median24h ?? null,
          median7d: validM7,
          median30d: validM30,
          lastPrice: validLast ?? existing?.lastPrice ?? null,
          sales7d: readSalesCount(res.sales7d),
          sales30d: readSalesCount(res.sales30d),
          at: fetchedAt,
          _marketPriceAt: fetchedAt
        });
      } else {
        runtimeCache.collectionPrices.set(cid, {
          ...existing,
          median7d: existing?.median7d ?? null,
          median30d: existing?.median30d ?? null,
          sales7d: readSalesCount(res.sales7d),
          sales30d: existing?.sales30d ?? null,
          at: existing?.at ?? fetchedAt,
          _marketPriceAt: fetchedAt
        });
      }
    });
  }

  const deals: any[] = [];
  const minReserve = Math.max(0, Number(state.currentSettings.autoBuyMinChakraReserve ?? 500));
  const evalSettings = options.focusRarities?.length
    ? { ...state.currentSettings, renaissanceTargetRarities: options.focusRarities }
    : state.currentSettings;

  const pricesByChar = new Map<number, Array<{ id: string; price: number }>>();
  const now = Date.now();
  for (const item of combined) {
    if (item.status !== 'active' || item.isMine || item.isSisterAccount) continue;
    if (item.endsAt && Date.parse(item.endsAt) <= now) continue;
    const cid = Number(item.character?.id ?? item.characterId);
    const price = item.type === 'fixed' ? Number(item.price) : Number(item.buyoutPrice);
    if (!Number.isFinite(cid) || cid <= 0 || !Number.isFinite(price) || price <= 0) continue;
    const list = pricesByChar.get(cid) ?? [];
    list.push({ id: String(item.id), price });
    list.sort((a, b) => a.price - b.price);
    if (list.length > 3) list.length = 3;
    pricesByChar.set(cid, list);
  }

  for (const item of combined) {
    const charId = Number(item.character?.id ?? item.characterId);
    const cachedStats = runtimeCache.collectionPrices.get(charId) || {};
    const competitors = pricesByChar.get(charId)?.filter(({ id }) => id !== String(item.id));
    const deal: any = evaluateDeal(item, {
      ...cachedStats,
      competingLowestFixed: competitors?.[0]?.price,
      competingSecondLowestFixed: competitors?.[1]?.price
    }, ownedSet, evalSettings);
    if (!deal) continue;

    // Croisement Wishlist (Mes envies)
    if (wishlistMap && wishlistMap.has(charId)) {
      const wish = wishlistMap.get(charId);
      const match = evaluateWishlistMatch(wish, item, userChakra, minReserve);
      if (match) {
        deal.isWishlistMatch = true;
        deal.wishlistMatch = match;
        if (match.shouldAutoBuy && state.currentSettings.wishlistAutoBuyEnabled) {
          deal.autoBuyWish = true;
        }
      }
    }

    if (
      deal.isWishlistMatch ||
      deal.isGoodFlip ||
      deal.isGoodMissingBuy ||
      deal.isRenaissanceNeed ||
      (deal.discountPct && deal.discountPct >= 15) ||
      (deal.isMissing && deal.buyPrice <= 10)
    ) {
      deals.push(deal);
    }
  }

  const renaissanceFocus = Boolean(state.currentSettings.renaissanceFocusEnabled);
  deals.sort((a, b) => {
    const wishDiff = Number(Boolean(b.isWishlistMatch)) - Number(Boolean(a.isWishlistMatch));
    if (wishDiff !== 0) return wishDiff;
    if (renaissanceFocus) {
      const renDiff = Number(Boolean(b.isRenaissanceNeed)) - Number(Boolean(a.isRenaissanceNeed));
      if (renDiff !== 0) return renDiff;
      if (a.isRenaissanceNeed && b.isRenaissanceNeed) {
        const renPriceDiff = (a.buyPrice ?? Infinity) - (b.buyPrice ?? Infinity);
        if (renPriceDiff !== 0) return renPriceDiff;
      }
    }
    const flipDiff = Number(Boolean(b.isGoodFlip)) - Number(Boolean(a.isGoodFlip));
    if (flipDiff !== 0) return flipDiff;
    if (a.isGoodFlip && b.isGoodFlip) {
      const profitDiff = (b.flipProfit ?? -9999) - (a.flipProfit ?? -9999);
      if (profitDiff !== 0) return profitDiff;
    }
    const missDiff = Number(Boolean(b.isMissing)) - Number(Boolean(a.isMissing));
    if (missDiff !== 0) return missDiff;
    return (a.buyPrice ?? Infinity) - (b.buyPrice ?? Infinity);
  });

  return deals;
}

export async function scanProfitableTrades(
  ownedSet: Set<number>,
  duplicateEntries: any[],
  wishlistMap: Map<number, any> = new Map()
): Promise<any[]> {
  try {
    const [baseRes, mythicRes, legRes] = await Promise.all([
      kyaraApi('/trades/offers', { auth: true }).catch(() => null),
      kyaraApi('/trades/offers?rarity=M&pageSize=50&page=1', { auth: true }).catch(() => null),
      kyaraApi('/trades/offers?rarity=L&pageSize=50&page=1', { auth: true }).catch(() => null)
    ]);
    const fallbackRes = !baseRes ? await kyaraApi('/me/trades', { auth: true }).catch(() => null) : null;
    const extractItems = (r: any): any[] =>
      Array.isArray(r) ? r : Array.isArray(r?.items) ? r.items : Array.isArray(r?.incoming) ? r.incoming : [];
    const seenOfferIds = new Set<string>();
    const rawItems: any[] = [];
    for (const item of [
      ...extractItems(baseRes),
      ...extractItems(mythicRes),
      ...extractItems(legRes),
      ...extractItems(fallbackRes)
    ]) {
      const id = String(item?.id ?? '');
      if (!id || seenOfferIds.has(id)) continue;
      seenOfferIds.add(id);
      rawItems.push(item);
    }
    if (!rawItems.length) return [];

    const catalog = runtimeCache.catalogById || (await ensureCatalog(false).catch(() => new Map()));
    const spareMap = new Map<number, any>();
    for (const d of duplicateEntries || []) {
      if (d.spare > 0 && !d.pinned) {
        spareMap.set(Number(d.characterId), d);
      }
    }

    const priceIdsToLoad = new Set<number>();
    for (const item of rawItems) {
      if (!item || item.isMine || (item.status && item.status !== 'active' && item.status !== 'pending')) continue;
      const offeredId = Number(item.character?.id ?? item.offered?.id ?? item.characterId);
      if (Number.isFinite(offeredId) && offeredId > 0) priceIdsToLoad.add(offeredId);
      const wantList: number[] = Array.isArray(item.wantIds)
        ? item.wantIds.map(Number).filter(Number.isFinite)
        : [
            Number(
              item.wantedCharacterId ??
              item.wantedCharacter?.id ??
              item.targetCharacterId ??
              item.wantedId ??
              item.wanted?.id
            )
          ].filter(Number.isFinite);
      for (const wid of wantList) {
        if (spareMap.has(wid)) priceIdsToLoad.add(wid);
      }
    }
    if (priceIdsToLoad.size > 0) {
      await ensureFairPlayPrices(Array.from(priceIdsToLoad), false);
    }

    const profitable: any[] = [];
    for (const item of rawItems) {
      if (!item || item.isMine || (item.status && item.status !== 'active' && item.status !== 'pending')) continue;

      const offeredChar = item.character || item.offered || {};
      const offeredId = Number(offeredChar.id ?? item.characterId);
      if (!Number.isFinite(offeredId) || offeredId <= 0) continue;

      const wantList: number[] = Array.isArray(item.wantIds)
        ? item.wantIds.map(Number).filter(Number.isFinite)
        : [
            Number(
              item.wantedCharacterId ??
              item.wantedCharacter?.id ??
              item.targetCharacterId ??
              item.wantedId ??
              item.wanted?.id
            )
          ].filter(Number.isFinite);
      const matchingWants = wantList.filter((wid) => spareMap.has(wid));
      if (matchingWants.length === 0) continue;

      // Pick the cheapest spare duplicate the trade creator accepts
      matchingWants.sort(
        (a, b) =>
          (runtimeCache.collectionPrices.get(a)?.median7d || 0) -
          (runtimeCache.collectionPrices.get(b)?.median7d || 0)
      );
      const wantedId = matchingWants[0];
      const myCard = spareMap.get(wantedId);
      const catOffered = catalog.get(offeredId) || {};
      const offeredPrice = runtimeCache.collectionPrices.get(offeredId)?.median7d || 0;
      const myPrice = runtimeCache.collectionPrices.get(wantedId)?.median7d || 0;
      const isMissing = ownedSet ? !ownedSet.has(offeredId) : false;
      const isWish = wishlistMap && wishlistMap.has(offeredId);
      const profit = offeredPrice - myPrice;

      if (isWish || profit >= 3 || (isMissing && profit >= -5)) {
        profitable.push({
          listingId: String(item.id),
          seller: item.user?.pseudo || item.seller?.pseudo || item.from?.pseudo || '?',
          isWish: Boolean(isWish),
          offered: {
            characterId: offeredId,
            name: offeredChar.name || catOffered.name || `Carte #${offeredId}`,
            rarity: offeredChar.rarity || catOffered.rarity || 'C',
            median7d: offeredPrice,
            isMissing,
            isWish: Boolean(isWish)
          },
          wanted: {
            characterId: wantedId,
            name: myCard.name,
            rarity: myCard.rarity,
            median7d: myPrice
          },
          profit,
          roiPct: myPrice > 0 ? Math.round((profit / myPrice) * 100) : 0,
          createdAt: item.createdAt || null
        });
      }
    }

    profitable.sort((a, b) => {
      if (Number(b.isWish) !== Number(a.isWish)) return Number(b.isWish) - Number(a.isWish);
      const aHighMissing = a.offered?.isMissing && (a.offered?.rarity === 'M' || a.offered?.rarity === 'L') ? (a.offered.rarity === 'M' ? 2 : 1) : 0;
      const bHighMissing = b.offered?.isMissing && (b.offered?.rarity === 'M' || b.offered?.rarity === 'L') ? (b.offered.rarity === 'M' ? 2 : 1) : 0;
      if (bHighMissing !== aHighMissing) return bHighMissing - aHighMissing;
      return b.profit - a.profit;
    });

    if (profitable.length > previousTradesCount && profitable.length > 0) {
      const top = profitable[0];
      notifyDesktop(
        top.isWish ? 'Échange pour carte de vos envies !' : 'Échange rentable disponible !',
        `Donne ${top.wanted.name} (${top.wanted.median7d} ◆) contre ${top.offered.name} (${top.offered.median7d} ◆) ${top.isWish ? '★ Dans vos envies !' : `· Gain +${top.profit} ◆`}`,
        'km-trade'
      );
    }
    previousTradesCount = profitable.length;
    return profitable;
  } catch {
    return [];
  }
}
