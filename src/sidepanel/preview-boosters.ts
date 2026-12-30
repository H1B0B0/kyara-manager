import type { BoosterPack, BoosterRecommendations } from '../types/kyara';

// Synthetic data only. Keep the two sort orders distinct for testing both clients.
export function previewBoosters(accountId: string, free: number, pity: number, goldenIn: number): BoosterRecommendations {
  const regular = {
    usesFreePacks: true, grantOnly: false, chakraPrice: 150, costKnown: true, limited: false, quotaKnown: true,
    openableFreeCount: free, autoOpenableFreeCount: free, canOpenNow: free > 0, goldenEligible: true
  };
  const shonen: BoosterPack = {
    ...regular, packId: 'p-shonen', name: 'Shōnen Mix', series: 'Shōnen', totalPool: 48, totalMissing: 14,
    completionPct: 70, probAtLeastOneNewPct: 88, expectedNewCards: 1.4, expectedRenaissanceCards: 2.6, expectedChakraValue: 22
  };
  const event: BoosterPack = {
    ...regular, packId: 'event-cyberpunk', name: 'Cyberpunk', series: 'Cyberpunk', totalPool: 64, totalMissing: 5,
    completionPct: 92, probAtLeastOneNewPct: 35, expectedNewCards: 0.4, expectedRenaissanceCards: 1.1, expectedChakraValue: 34,
    limited: true, dailyLeft: 3, chakraPrice: 225, openableFreeCount: Math.min(free, 3), autoOpenableFreeCount: Math.min(free, 3)
  };
  const dark: BoosterPack = {
    ...regular, packId: 'p-dark', name: 'Pack Dark Fantasy', series: 'Fantasy', totalPool: 56, totalMissing: 18,
    completionPct: 67, probAtLeastOneNewPct: 76, expectedNewCards: 1.1, expectedRenaissanceCards: 1.9, expectedChakraValue: 26
  };
  const daily: BoosterPack = {
    ...regular, packId: 'daily', name: 'Daily', series: 'Daily', totalPool: 40, totalMissing: 8,
    completionPct: 80, probAtLeastOneNewPct: 45, expectedNewCards: 0.6, expectedRenaissanceCards: 1.4, expectedChakraValue: 20,
    usesFreePacks: false, goldenEligible: false, limited: true, dailyLeft: 1, chakraPrice: 0,
    openableFreeCount: 1, autoOpenableFreeCount: 0, canOpenNow: true
  };
  return {
    accountId, observedAt: Date.now(), pityKnown: true, goldenKnown: true,
    recommendedNew: shonen, recommendedEv: event, recommendedPity: dark, recommendedGolden: event,
    recommendedRenaissance: shonen, isPityNear: pity >= 240, isGoldenNext: goldenIn <= 1, all: [shonen, dark, event, daily]
  };
}
