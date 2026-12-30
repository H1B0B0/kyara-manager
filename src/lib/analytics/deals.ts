import { Rarity, MarketDeal } from '../../types/kyara';
import { KyaraSettings, DEFAULT_SETTINGS } from '../../types/settings';
import { computeNetProceeds } from './fees';

interface ExpectedListing {
  listingId: string;
  characterId?: number;
  rarity?: Rarity;
  type?: string;
}

/** Recheck the exact listing, including expiry while it waited for the write queue. */
export function currentListingPrice(listing: any, expected?: ExpectedListing): number | null {
  if (!listing || listing.status !== 'active' || listing.isMine || listing.isSisterAccount) return null;
  if (listing.endsAt != null && !(Date.parse(listing.endsAt) > Date.now())) return null;
  if (expected) {
    if (!expected.listingId || String(listing.id) !== String(expected.listingId)) return null;
    if (expected.type && expected.type !== listing.type) return null;
    // Older detail responses carry the listing ID but omit the nested character.
    const id = listing.character?.id ?? listing.characterId;
    if (expected.characterId != null && id != null && Number(id) !== expected.characterId) return null;
    const rarity = listing.character?.rarity ?? listing.rarity;
    if (expected.rarity && rarity && expected.rarity !== rarity) return null;
  }
  const raw = listing.type === 'fixed' ? listing.price : listing.type === 'auction' ? listing.buyoutPrice : null;
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const price = Number(raw);
  return Number.isSafeInteger(price) && price > 0 ? price : null;
}

export function evaluateDeal(
  listing: any,
  arg2: any = null,
  arg3: any = null,
  arg4: any = null
): MarketDeal | null {
  const buyPrice = currentListingPrice(listing);
  if (buyPrice === null) return null;

  // Determine parameters: evaluateDeal(listing, ownedSet, settings) vs evaluateDeal(listing, marketStats, ownedSet, settings)
  const isDirectCall = arg2 instanceof Set || Array.isArray(arg2) || arg2 === null;
  const ownedSet = isDirectCall ? arg2 : arg3;
  const marketStats = isDirectCall ? {} : (arg2 || {});
  const settings: Partial<KyaraSettings> = (isDirectCall ? arg3 : arg4) || DEFAULT_SETTINGS;

  const char = listing.character || {};
  const rawCharId = Number(char.id ?? listing.characterId);
  if (!Number.isSafeInteger(rawCharId) || rawCharId <= 0) return null;
  const characterId = rawCharId;
  const rarity = (char.rarity || 'C') as Rarity;
  const focusRarities =
    Array.isArray(settings.renaissanceTargetRarities) && settings.renaissanceTargetRarities.length
      ? settings.renaissanceTargetRarities
      : (['C', 'U', 'R'] as Rarity[]);
  const isMissing = Boolean(
    ownedSet &&
    (ownedSet instanceof Set ? !ownedSet.has(characterId) : Array.isArray(ownedSet) && !ownedSet.includes(characterId))
  );
  const isRenaissanceNeed = Boolean(isMissing && focusRarities.includes(rarity));
  const missingMaxPrice = Number.isFinite(Number(settings.autoBuyMissingMaxPrice))
    ? Number(settings.autoBuyMissingMaxPrice)
    : 25;

  const pickPositive = (...vals: unknown[]): number | null => {
    for (const v of vals) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return null;
  };
  const median24h = pickPositive(marketStats?.median24h, marketStats?.median1d, listing.prices?.median24h, listing.prices?.median1d, listing.median24h);
  const median7d = pickPositive(marketStats?.median7d, listing.prices?.median7d, listing.median7d, char.median7d);
  const median30d = pickPositive(marketStats?.median30d, listing.prices?.median30d, listing.median30d, char.median30d);
  const lastPrice = pickPositive(marketStats?.lastPrice, listing.prices?.lastPrice, listing.lastPrice, char.lastPrice);
  const competingRaw = pickPositive(
    marketStats?.competingLowestFixed,
    marketStats?.secondLowestFixed
  );
  const nextCompetitor = pickPositive(marketStats?.competingSecondLowestFixed);
  const refMedian = median7d ?? median30d ?? median24h ?? lastPrice ?? null;
  const rawSales = marketStats?.sales7d ?? listing.prices?.sales7d ?? listing.sales7d ?? char.sales7d;
  const sales7d = (typeof rawSales === 'number' || (typeof rawSales === 'string' && rawSales.trim() !== ''))
    && Number.isSafeInteger(Number(rawSales)) && Number(rawSales) >= 0 ? Number(rawSales) : 0;

  if (!refMedian || refMedian <= 0) {
    return {
      listingId: String(listing.id),
      characterId,
      name: char.name || `Carte #${characterId}`,
      series: char.series || '',
      rarity,
      type: listing.type,
      buyPrice,
      refMedian: null,
      sales7d,
      discountPct: 0,
      targetResalePrice: null,
      netResale: null,
      flipProfit: null,
      roiPct: null,
      isMissing,
      isRenaissanceNeed,
      isGoodFlip: false,
      isGoodMissingBuy: Boolean(isMissing && buyPrice <= missingMaxPrice)
    };
  }

  // With agreeing weekly and monthly medians, a low ask or one transaction alone
  // does not establish a falling market. Recent sales or several lower offers can.
  const stableHistory = median7d !== null && median30d !== null
    && Math.abs(median7d - median30d) <= median30d * 0.05;
  const lowerPrice = refMedian * 0.9;
  const isLow = (price: number | null) => price !== null && price < lowerPrice;
  const decliningMarket = (isLow(median24h) && (isLow(lastPrice) || isLow(competingRaw)))
    || isLow(nextCompetitor);
  const useStableHistory = stableHistory && !decliningMarket;
  const competitionCap = competingRaw !== null && (!useStableHistory || !isLow(competingRaw))
    ? Math.max(1, competingRaw - 1)
    : refMedian;
  const anchorPrice = useStableHistory
    ? Math.min(refMedian, isLow(median24h) ? refMedian : (median24h ?? refMedian), competitionCap)
    : Math.min(refMedian, median24h ?? refMedian, lastPrice ?? refMedian, competitionCap);

  const drop7vs30 = median7d && median30d && median7d < median30d ? (median30d - median7d) / median30d : 0;
  const dropRecentVs7 = median7d && anchorPrice < median7d ? (median7d - anchorPrice) / median7d : 0;
  const bearishHaircut = Math.min(0.15, Math.max(drop7vs30, dropRecentVs7) * 0.6);
  const resaleMultiplier = useStableHistory ? 1 : Math.max(0.75, 0.93 - bearishHaircut);

  const discountPct = Math.round(((refMedian - buyPrice) / refMedian) * 100);
  const targetResalePrice = Math.max(1, Math.floor(anchorPrice * resaleMultiplier));
  const netResale = computeNetProceeds(targetResalePrice);
  const flipProfit = netResale - buyPrice;
  const roiPct = Math.round((flipProfit / buyPrice) * 100);

  const rawMinDiscount = settings.autoBuyMinDiscountPct ?? settings.autoMarketMinMarginPct ?? 18;
  const minDiscount = Number.isFinite(Number(rawMinDiscount)) ? Number(rawMinDiscount) : 18;
  const rawMinProfit = settings.autoMarketMinProfit ?? settings.autoBuyMinFlipProfit ?? 5;
  const minProfit = Number.isFinite(Number(rawMinProfit)) ? Number(rawMinProfit) : 5;
  const rawMinMargin = settings.autoMarketMinMarginPct ?? 15;
  const minMargin = Number.isFinite(Number(rawMinMargin)) ? Number(rawMinMargin) : 15;
  const rawMinSales = settings.autoBuyMinSales7d ?? 1;
  const minSales = Number.isFinite(Number(rawMinSales)) ? Number(rawMinSales) : 1;
  const rawMaxUnit = settings.autoBuyMaxUnitPrice ?? 400;
  const maxUnit = Number.isFinite(Number(rawMaxUnit)) ? Number(rawMaxUnit) : 400;

  const isGoodFlip =
    discountPct >= minDiscount &&
    flipProfit >= minProfit &&
    roiPct >= minMargin &&
    sales7d > 0 && sales7d >= minSales &&
    buyPrice <= maxUnit;

  const isGoodMissingBuy = Boolean(
    isMissing &&
    buyPrice <= missingMaxPrice &&
    discountPct >= -10
  );

  return {
    listingId: String(listing.id),
    characterId,
    name: char.name || `Carte #${characterId}`,
    series: char.series || '',
    rarity,
    type: listing.type,
    buyPrice,
    refMedian,
    sales7d,
    discountPct,
    targetResalePrice,
    netResale,
    flipProfit,
    roiPct,
    isMissing,
    isRenaissanceNeed,
    isGoodFlip,
    isGoodMissingBuy
  };
}
