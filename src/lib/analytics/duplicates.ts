import { Rarity, DuplicateCard, DecisionPedagogy } from '../../types/kyara';
import { KyaraSettings, DEFAULT_SETTINGS, PricingStrategy, getAutoRecycleNetThreshold, isRarityAllowedForAutoSell } from '../../types/settings';
import { DEFAULT_RECYCLE_VALUES, RARITY_PRICE_FLOORS, RARITY_LABELS } from './constants';
import { computeSpareCopies, computeRecyclableCopies, computeNetProceeds, computeListingFee, computeSaleTax } from './fees';
import { LiveMarketDepth, computeLiveMarketDepth, estimateSaleProbability } from './market-depth';
import { resolveSellProfile } from './sell-profile';
import { dashboardCopy } from './dashboard-copy';

export function evaluateDuplicate(
  card: any,
  collectionEntry: any,
  marketStats: any = {},
  recycleMap: Record<string, number> = DEFAULT_RECYCLE_VALUES,
  settings: Partial<KyaraSettings> = DEFAULT_SETTINGS,
  activeListedQty = 0,
  pinnedCardIds: Set<number> | number[] | null = null
): DuplicateCard {
  const label = dashboardCopy(settings.language);
  const charId = Number(card?.id ?? collectionEntry?.characterId);
  const rarity: Rarity = card?.rarity || collectionEntry?.rarity || 'C';
  const recycleValue = Number(recycleMap[rarity] ?? DEFAULT_RECYCLE_VALUES[rarity] ?? 1);
  const rarityFloor = Number(RARITY_PRICE_FLOORS[rarity] ?? 3);
  const keepCopies = Math.max(1, Math.floor(Number(settings?.autoRecycleKeepCopies ?? 1)));
  const spare = computeSpareCopies(collectionEntry, activeListedQty, keepCopies);
  const recyclableSpare = computeRecyclableCopies(collectionEntry, activeListedQty, keepCopies);

  const pickPositive = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const median7d = pickPositive(marketStats?.median7d);
  const median30d = pickPositive(marketStats?.median30d);
  const lastPrice = pickPositive(marketStats?.lastPrice);
  const referenceMedian = median7d ?? median30d ?? lastPrice ?? null;
  const rawSales7d = marketStats?.sales7d;
  const sales7d =
    rawSales7d !== null && rawSales7d !== undefined && rawSales7d !== '' && Number.isFinite(Number(rawSales7d)) && Number(rawSales7d) >= 0
      ? Number(rawSales7d)
      : null;

  const liveDepth: LiveMarketDepth | null =
    marketStats.liveDepth ||
    (Array.isArray(marketStats.liveListings) ? computeLiveMarketDepth(marketStats.liveListings, referenceMedian) : null);
  const lowestFixed = Number.isFinite(liveDepth?.lowestFixed)
    ? liveDepth!.lowestFixed
    : Number.isFinite(marketStats.lowestFixed) && marketStats.lowestFixed > 0
      ? marketStats.lowestFixed
      : null;
  const highestFixed = Number.isFinite(liveDepth?.highestFixed)
    ? liveDepth!.highestFixed
    : Number.isFinite(marketStats.highestFixed) && marketStats.highestFixed > 0
      ? marketStats.highestFixed
      : null;
  const liveTop5 = Number.isFinite(liveDepth?.top5Median) ? liveDepth!.top5Median : null;
  const liveMedian20 = Number.isFinite(liveDepth?.liveMedian20) ? liveDepth!.liveMedian20 : lowestFixed;
  const liveAvg20 = Number.isFinite(liveDepth?.liveAvg20) ? liveDepth!.liveAvg20 : lowestFixed;

  const isCrash = Boolean(liveDepth?.isCrashDetected);
  const crashDiscountPct = liveDepth?.crashDiscountPct || 0;
  const bestBuyOrder = Number.isFinite(marketStats.bestBuyOrder) && marketStats.bestBuyOrder > 0 ? marketStats.bestBuyOrder : null;

  const actualMarketPrice =
    lowestFixed !== null && referenceMedian !== null
      ? Math.min(lowestFixed, referenceMedian)
      : (lowestFixed ?? referenceMedian);
  const actualMarketNet = actualMarketPrice !== null ? computeNetProceeds(actualMarketPrice) : null;

  const surgeThresholdPct = 20;
  const trendPct = median7d && median30d ? Math.round(((median7d - median30d) / median30d) * 100) : 0;
  const isSurging = Boolean(
    median7d &&
    median30d &&
    trendPct >= surgeThresholdPct &&
    median7d - median30d >= 3 &&
    (sales7d ?? 0) >= 2
  );

  const isPinned = Boolean(
    collectionEntry?.pinned ||
    (pinnedCardIds &&
      (pinnedCardIds instanceof Set ? pinnedCardIds.has(charId) : Array.isArray(pinnedCardIds) && pinnedCardIds.includes(charId)))
  );

  // Cheap cards sell fast, premium cards wait: the profile depends on the card's own market price.
  const profile = resolveSellProfile(settings, referenceMedian ?? lowestFixed);
  const medianFloorPct = Math.max(30, Math.min(100, profile.medianFloorPct));
  const baseMedianGuardFloor = referenceMedian ? Math.ceil((referenceMedian * medianFloorPct) / 100) : 0;
  const liveAnchor = liveTop5 ?? (liveDepth ? liveMedian20 : null);
  const liveGuardFloor = liveAnchor ? Math.ceil(liveAnchor * 0.85) : 0;
  const isLiveFarBelowMedian = Boolean(
    liveAnchor && referenceMedian && liveAnchor <= referenceMedian * 0.75
  );
  const effectiveGuardFloor =
    liveGuardFloor > 0 && (isLiveFarBelowMedian || (isCrash && settings?.autoSellCrashProtection !== false))
      ? Math.min(baseMedianGuardFloor, liveGuardFloor)
      : baseMedianGuardFloor;

  const minSafePrice = Math.max(recycleValue + 1, rarityFloor, effectiveGuardFloor);

  // Asking prices alone do not justify a premium beyond the existing max-price strategy.
  const premiumCeiling = referenceMedian !== null ? Math.round(referenceMedian * 1.25) : null;
  const overpricedBook = premiumCeiling !== null && lowestFixed !== null && lowestFixed > premiumCeiling;
  const competitiveAsk = overpricedBook ? null : lowestFixed;

  let rawQuick = referenceMedian ?? rarityFloor;
  if (bestBuyOrder && referenceMedian && bestBuyOrder >= referenceMedian * 0.85) {
    rawQuick = bestBuyOrder;
  } else if (competitiveAsk !== null) {
    rawQuick = Math.max(rarityFloor, competitiveAsk - 1);
  } else if (referenceMedian !== null) {
    rawQuick = Math.max(rarityFloor, Math.round(referenceMedian * 0.95));
  }
  const quickPrice = Math.max(minSafePrice, Math.round(rawQuick));

  const medianSource = overpricedBook ? null : liveTop5 ?? liveMedian20;
  const rawRecent20Median =
    medianSource !== null
      ? Math.max(rarityFloor, lowestFixed !== null ? Math.min(medianSource, lowestFixed - 1) : medianSource)
      : rawQuick;
  const recent20MedianPrice = Math.max(minSafePrice, Math.round(rawRecent20Median));

  const avgSource = overpricedBook ? null : (
    liveTop5 !== null && liveAvg20 !== null ? Math.min(liveAvg20, liveTop5) : (liveTop5 ?? liveAvg20)
  );
  const rawRecent20Avg =
    avgSource !== null
      ? Math.max(rarityFloor, lowestFixed !== null ? Math.min(Math.round(avgSource), lowestFixed - 1) : Math.round(avgSource))
      : rawQuick;
  const recent20AvgPrice = Math.max(minSafePrice, Math.round(rawRecent20Avg));

  const rawFlash = competitiveAsk !== null
    ? Math.max(rarityFloor, competitiveAsk - 1)
    : bestBuyOrder || (overpricedBook ? rawQuick : minSafePrice);
  const flashPrice = Math.max(recycleValue + 1, rarityFloor, Math.round(rawFlash));

  const rawBalanced = referenceMedian ?? lowestFixed ?? rarityFloor;
  const balancedPrice = Math.max(minSafePrice, Math.round(rawBalanced));

  const rawMax = highestFixed
    ? Math.min(highestFixed, premiumCeiling ?? highestFixed)
    : referenceMedian
      ? Math.round(referenceMedian * 1.15)
      : balancedPrice;
  const maxPrice = Math.max(balancedPrice, Math.round(rawMax));

  // Patient: aim for the 7d median, but never sit more than 5% above the cheapest live offer.
  const patientPrice = Math.max(
    minSafePrice,
    lowestFixed !== null ? Math.min(balancedPrice, Math.ceil(lowestFixed * 1.05)) : balancedPrice
  );
  const strategy: PricingStrategy = profile.strategy;
  const uncappedRecommended =
    profile.tier === 'patient'
      ? patientPrice
      : strategy === 'recent20_median'
      ? recent20MedianPrice
      : strategy === 'recent20_avg'
        ? recent20AvgPrice
        : strategy === 'flash'
          ? flashPrice
          : strategy === 'max'
            ? maxPrice
            : strategy === 'balanced'
              ? balancedPrice
              : quickPrice;
  const recommendedPrice =
    lowestFixed !== null && liveAnchor !== null && liveAnchor <= (referenceMedian || Infinity) * 0.75
      ? Math.min(uncappedRecommended, Math.max(minSafePrice, lowestFixed))
      : uncappedRecommended;

  const netProceeds = computeNetProceeds(recommendedPrice);
  const listingFee = computeListingFee(recommendedPrice);
  const saleTax = computeSaleTax(recommendedPrice);
  const netGainOverRecycle = netProceeds - recycleValue;

  const saleProb = estimateSaleProbability(sales7d, recommendedPrice, referenceMedian, lowestFixed);

  const minNetDiff = Number(settings?.autoSellMinNetOverRecycle ?? 2);
  const minSalesForLowMargin = 2;
  const maxRecycleNet = 6;

  const velocityFirst = profile.velocityFirst;
  const turboEnabled = profile.turbo;
  const configuredTurboCap = Number(settings.autoSellTurboMaxNetProfit ?? DEFAULT_SETTINGS.autoSellTurboMaxNetProfit);
  const turboMaxNet = Number.isFinite(configuredTurboCap) && configuredTurboCap >= 0
    ? configuredTurboCap
    : DEFAULT_SETTINGS.autoSellTurboMaxNetProfit;
  const minVelocity12h = 20;
  const estimatedSales48h = sales7d !== null ? Math.round(((sales7d / 7) * 2) * 10) / 10 : null;
  const isSlowMover = sales7d !== null && (sales7d < 3 || saleProb.p12h < minVelocity12h);

  let verdict: 'VENDRE' | 'RECYCLER' | 'CONSERVER' | 'PROTÉGÉ' = 'VENDRE';
  let verdictReason = label('net', netProceeds, netGainOverRecycle, recycleValue);

  const allowedRecycleRarities = Array.isArray(settings?.autoRecycleRarities)
    ? settings.autoRecycleRarities
    : ['C', 'U', 'R'];

  const customMaxNet = getAutoRecycleNetThreshold(settings, rarity);
  const matchesAutoRecycleThreshold =
    !isPinned &&
    customMaxNet > 0 &&
    actualMarketNet !== null &&
    actualMarketNet <= customMaxNet;

  const recycleCap = customMaxNet > 0 ? customMaxNet : turboEnabled ? turboMaxNet : null;
  const withinRecycleCap = recycleCap === null || netProceeds <= recycleCap;
  let recycleSaleNet = netProceeds;
  const recycleAtMarketNet = actualMarketNet !== null && actualMarketNet <= recycleValue &&
    (recycleCap === null || actualMarketNet <= recycleCap);

  if (isPinned) {
    verdict = 'PROTÉGÉ';
    verdictReason = label('pinned');
  } else if (matchesAutoRecycleThreshold) {
    verdict = 'RECYCLER';
    recycleSaleNet = actualMarketNet;
    verdictReason = label('threshold', rarity, actualMarketPrice, actualMarketNet, customMaxNet, recycleValue);
  } else if (
    recycleAtMarketNet &&
    rarity !== 'L' &&
    rarity !== 'M'
  ) {
    verdict = 'RECYCLER';
    recycleSaleNet = actualMarketNet;
    verdictReason = label('lessThanRecycle', actualMarketPrice, actualMarketNet, recycleValue);
  } else if (isSurging && settings?.speculateHoldSurging !== false) {
    verdict = 'CONSERVER';
    verdictReason = label('surge', trendPct);
  } else if (referenceMedian === null && lowestFixed === null) {
    if (withinRecycleCap && allowedRecycleRarities.includes(rarity) && rarity !== 'E' && rarity !== 'L' && rarity !== 'M') {
      verdict = 'RECYCLER';
      verdictReason = label('noDemand', recycleValue);
    } else {
      verdict = 'CONSERVER';
      verdictReason = label('unknownPrice');
    }
  } else if (rarity === 'L') {
    verdict = 'VENDRE';
    verdictReason = label('legendary', recommendedPrice, netProceeds);
  } else if (!withinRecycleCap) {
    verdictReason = label('aboveThreshold', recommendedPrice, netProceeds, recycleCap);
    if ((actualMarketNet !== null && actualMarketNet <= recycleValue) || (velocityFirst && isSlowMover && netProceeds > 15)) {
      verdict = 'CONSERVER';
    }
  } else if (
    turboEnabled &&
    netProceeds <= turboMaxNet &&
    (rarity === 'C' || rarity === 'U' || isSlowMover)
  ) {
    verdict = 'RECYCLER';
    verdictReason = label('turbo', recommendedPrice, netProceeds, Math.min(turboMaxNet, recycleCap ?? turboMaxNet));
  } else if (isCrash && strategy === 'flash' && netGainOverRecycle >= minNetDiff) {
    verdict = 'VENDRE';
    verdictReason = label('flash', crashDiscountPct, recommendedPrice, netProceeds, netGainOverRecycle);
  } else if (isCrash && netGainOverRecycle < minNetDiff) {
    verdict = 'RECYCLER';
    verdictReason = label('crash', lowestFixed, netProceeds, recycleValue);
  } else if (velocityFirst && isSlowMover && (rarity === 'C' || rarity === 'U' || netProceeds <= 15)) {
    verdict = 'RECYCLER';
    verdictReason = label('stalled', RARITY_LABELS[rarity] || rarity, estimatedSales48h ?? 0, recycleValue);
  } else if (velocityFirst && isSlowMover && netProceeds > 15) {
    verdict = 'CONSERVER';
    verdictReason = label('slow', saleProb.p12h);
  } else if (netGainOverRecycle < minNetDiff) {
    verdict = 'RECYCLER';
    verdictReason = label('lowMargin', netProceeds, recycleValue);
  } else if (netProceeds <= maxRecycleNet && sales7d !== null && sales7d < minSalesForLowMargin) {
    verdict = 'RECYCLER';
    verdictReason = label('lowLiquidity', sales7d, netProceeds);
  } else if (
    lowestFixed !== null &&
    lowestFixed <= rarityFloor &&
    referenceMedian !== null &&
    referenceMedian <= rarityFloor + 1 &&
    sales7d !== null &&
    sales7d < 5
  ) {
    verdict = 'RECYCLER';
    verdictReason = label('atFloor', lowestFixed, recycleValue);
  }

  // A recycle verdict on a rarity that auto-recycle ignores would strand the card forever:
  // sell it instead whenever the sale beats the recycle value, otherwise conserve.
  if (verdict === 'RECYCLER' && !isPinned && !allowedRecycleRarities.includes(rarity)) {
    if (netProceeds > recycleValue && spare > 0) {
      verdict = 'VENDRE';
      verdictReason = label('recycleDisabledSell', RARITY_LABELS[rarity] || rarity, recommendedPrice, netProceeds);
    } else if (actualMarketNet !== null ? actualMarketNet <= recycleValue : netProceeds <= recycleValue) {
      // NEVER turn into CONSERVER: selling loses chakra compared to commission-free recycling!
      // Keep verdict = 'RECYCLER' so the UI displays RECYCLER and the Recycler button!
    } else {
      verdict = 'CONSERVER';
      verdictReason = label('recycleDisabledHold', RARITY_LABELS[rarity] || rarity);
    }
  }
  if (verdict === 'VENDRE') {
    if (profile.tier === 'fast') verdictReason += label('fastSuffix');
    else if (profile.tier === 'patient') verdictReason += label('patientSuffix');
  }

  const isUnprofitableRare =
    rarity === 'R' &&
    (actualMarketNet !== null ? actualMarketNet <= recycleValue : netProceeds <= recycleValue);

  const canAutoRecycle =
    verdict === 'RECYCLER' &&
    !isPinned &&
    recyclableSpare > 0 &&
    (allowedRecycleRarities.includes(rarity) || isUnprofitableRare);

  const canAutoSell =
    verdict === 'VENDRE' &&
    !isPinned &&
    spare > 0 &&
    isRarityAllowedForAutoSell(rarity, settings);

  const hourlyExpectedChakra = Math.round(((netProceeds * ((saleProb.p12h || 0) / 100)) / 12) * 100) / 100;

  const score = Math.round(
    (verdict === 'VENDRE'
      ? hourlyExpectedChakra * 10 + netGainOverRecycle * 2 + (saleProb.p12h || 0) * 0.6
      : netProceeds * 2 + (saleProb.p12h || 0) * 0.5 + (sales7d || 0) * 1.5) +
      (verdict === 'VENDRE' ? 50 : verdict === 'RECYCLER' ? 20 : 0)
  );

  const pedagogy: DecisionPedagogy = {
    decision: verdict,
    title: `${label(verdict === 'VENDRE' ? 'sellTitle' : verdict === 'RECYCLER' ? 'recycleTitle' : verdict === 'CONSERVER' ? 'holdTitle' : 'protectedTitle')} : ${card?.name || label('card', charId)}`,
    why: verdictReason,
    delayEstimate:
      saleProb.p12h >= 60 ? label('soon') : saleProb.p24h >= 50 ? label('medium') : label('later'),
    gainAnalysis: netGainOverRecycle > 0
      ? label('gain', netProceeds, netGainOverRecycle, recycleValue)
      : label('breakEven', netProceeds, recycleValue),
    competition: lowestFixed ? label('offer', lowestFixed, liveDepth?.count || 1) : label('noCompetition'),
    isCrash,
    crashDiscountPct,
    hourlyExpectedChakra
  };

  return {
    characterId: charId,
    name: card?.name || collectionEntry?.name || label('card', charId),
    series: card?.series || collectionEntry?.series || '',
    rarity,
    owned: Math.max(0, Number(collectionEntry?.qty) || 1),
    spare,
    recyclableSpare,
    recycleValue,
    referenceMedian,
    lowestFixed,
    highestFixed,
    liveMedian20,
    liveAvg20,
    isCrash,
    crashDiscountPct,
    sales7d: sales7d || 0,
    sales12h: estimatedSales48h ? Math.round(estimatedSales48h / 4) : 0,
    isSlowMover,
    isSurging,
    trendPct,
    verdict,
    verdictReason,
    pinned: isPinned,
    canAutoSell,
    canAutoRecycle,
    matchesAutoRecycleThreshold,
    sellTier: profile.tier,
    sellProfile: profile,
    score,
    hourlyExpectedChakra,
    prices: {
      quick: quickPrice,
      recent20Median: recent20MedianPrice,
      recent20Avg: recent20AvgPrice,
      flash: flashPrice,
      balanced: balancedPrice,
      max: maxPrice,
      recommended: recommendedPrice,
      undercut: quickPrice,
      median: referenceMedian || recommendedPrice,
      minSafe: minSafePrice
    },
    autoRecycleNetCap: recycleCap,
    fees: {
      sellerTax: saleTax,
      depositFee: listingFee,
      netProceeds,
      netGainOverRecycle,
      recycleSaleNet
    },
    saleProb,
    pedagogy
  };
}
