// Frozen from git show v2.8.29:src/types/settings.ts. Keep this independent of
// the current defaults so newly enabled modules cannot sneak into the fixture.
export const previousVersion = '2.8.29';
const defaults = {
  masterEnabled: true,
  autoSellEnabled: true,
  autoSellStrategy: 'recent20_median',
  autoSellMode: 'adaptive',
  autoSellCheapBelow: 12,
  autoSellPremiumAbove: 60,
  autoSellMinNetOverRecycle: 2,
  autoSellDurationHours: 12,
  autoSellPatientRotationMinutes: 90,
  autoSellMedianFloorPct: 70,
  autoSellMaxListings: 10,
  autoSellVelocityFirst: true,
  autoSellCrashProtection: true,
  autoSellTurboLiquidity: true,
  autoSellTurboMaxNetProfit: 4,
  autoSellExpireHours: 12,
  autoSellRecycleExpired: true,
  autoSellRepriceDiscountPct: 6,
  wishlistAutoBuyEnabled: false,
  speculateHoldSurging: true,
  autoRecycleEnabled: true,
  autoRecycleRarities: ['C', 'U', 'R'],
  autoRecycleKeepCopies: 1,
  autoRecycleMaxNetByRarity: {},
  autoBoosterEnabled: true,
  autoBoosterStrategy: 'new',
  autoBoosterReserveFree: 0,
  autoOpenEnabled: true,
  autoOpenDailyPack: true,
  autoOpenMode: 'recommended_new',
  autoOpenCustomPackId: '',
  autoOpenMinBatch: 1,
  autoOpenPitySniper: true,
  autoOpenGoldenSniper: true,
  autoOpenUseBonusPacks: false,
  buyOrderDiscountPct: 25,
  autoMarketEnabled: false,
  autoMarketMinMarginPct: 20,
  autoMarketMinProfit: 5,
  autoMarketReserveChakra: 200,
  autoBuyFlipEnabled: false,
  autoBuyMissingEnabled: false,
  autoBuyMinChakraReserve: 200,
  autoSellRarities: ['C', 'U', 'R', 'E'],
  autoSellIncludeL: false,
  autoSellIncludeM: false,
  multiAccountSafeMode: false,
  autoClaimMissionsEnabled: true,
  autoClaimMissions: true,
  autoClaimAdventEnabled: true,
  autoGamesEnabled: true,
  autoGamesDailyEnabled: true,
  autoGamesSolverOverlay: true,
  autoGamesDedicatedTab: true,
  autoGamesTargetGame: 'all',
  antiAfkEnabled: true,
  refreshIntervalMinutes: 5,
  loopIntervalSec: 45,
  notificationsEnabled: true,
  soundEnabled: false,
  dryRun: false,
  language: 'fr',
  renaissanceFocusEnabled: false,
  renaissanceTargetRarities: ['C', 'U', 'R', 'E'],
  renaissanceTargets: {},
  batchBuyDefaultMaxPrice: { C: 5, U: 6, R: 10, E: 35, L: 140, M: 600 }
};

export function previousStorage(availableVersion: string, running = false, managed = true) {
  const settings = {
    ...defaults, masterEnabled: running, language: 'es',
    autoBoosterEnabled: false, autoOpenEnabled: false, autoOpenDailyPack: false,
    autoSellEnabled: false, autoRecycleEnabled: false, autoGamesEnabled: false,
    autoClaimMissionsEnabled: false, autoClaimMissions: false, autoClaimAdventEnabled: false,
    wishlistAutoBuyEnabled: true, autoMarketReserveChakra: 765, autoBuyMinChakraReserve: 765,
    renaissanceTargetRarities: ['R'], renaissanceTargets: { R: 37 }
  };
  // v2.8.29 messages.ts persisted both budget aliases on each wish.
  const wishes = [true, false].map((autoBuy, i) => ({
    characterId: 101 + i, name: 'Fixture ' + i, series: 'Fixture', rarity: 'R',
    maxBudget: 10 + i, budgetChakra: 10 + i, autoBuy, addedAt: 1700000000000 + i
  }));
  return {
    settings, kmWishlist: wishes, kmPinnedCards: [101],
    kmDashboard: { authenticated: true, me: { id: 'fixture', chakra: 1200 }, wishlist: wishes },
    kmUpdate: managed ? {
      status: 'installing', currentVersion: previousVersion, availableVersion,
      source: 'cws', cwsInstall: true, cwsReady: true, cwsPending: false,
      lastCheckStatus: 'update_available', checkedAt: 1700000000000
    } : {
      status: 'available', currentVersion: previousVersion, availableVersion,
      source: 'github', cwsInstall: false, cwsReady: false, cwsPending: false,
      remoteCheckedAt: 1700000000000
    }
  };
}
