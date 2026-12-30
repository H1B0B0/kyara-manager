import type { BoosterPack, DashboardState } from '../types/kyara';
import type { KyaraSettings } from '../types/settings';

export const BOOSTER_FRESHNESS_MS = 120_000;
export type BoosterWaitReason = 'select' | 'missing' | 'stale' | 'paused' | 'daily' | 'bonus' |
  'cost' | 'quota' | 'unavailable' | 'reserve' | 'batch' | 'pity' | 'golden' | 'counters';
type Options = Partial<KyaraSettings>;

export function isStrictBoosterMode(settings: Options): boolean {
  const mode = settings.autoOpenMode;
  if (mode === undefined) return settings.autoOpenCustomPackId != null && settings.autoOpenCustomPackId !== '';
  return mode !== 'recommended_new' && mode !== 'recommended_ev' && mode !== 'auto' && mode !== 'renaissance';
}

// A missing mode with a dangling ID, or an unrecognized mode, needs a new explicit choice.
export function selectedBoosterId(settings: Options): string {
  const id = settings.autoOpenCustomPackId;
  return (settings.autoOpenMode === 'custom' || settings.autoOpenMode === 'strict') &&
    typeof id === 'string' && id.trim() === id && id !== '.' && id !== '..' ? id : '';
}

export function automaticBoosterTarget(boosters: DashboardState['boosters'], settings: Options) {
  const base = settings.renaissanceFocusEnabled
    ? boosters?.recommendedRenaissance || boosters?.all?.[0] || boosters?.recommendedNew
    : settings.autoBoosterStrategy === 'ev' || settings.autoOpenMode === 'recommended_ev'
      ? boosters?.recommendedEv
      : boosters?.all?.[0] || boosters?.recommendedNew;
  if (boosters?.isPityNear && boosters.recommendedPity && settings.autoOpenPitySniper !== false) {
    return { base, target: boosters.recommendedPity, priority: 'pity' as const };
  }
  if (boosters?.isGoldenNext && boosters.recommendedGolden && !boosters.isPityNear && settings.autoOpenGoldenSniper !== false) {
    return { base, target: boosters.recommendedGolden, priority: 'golden' as const };
  }
  return { base, target: base || null, priority: settings.renaissanceFocusEnabled && boosters?.recommendedRenaissance
    ? 'renaissance' as const : undefined };
}

export interface BoosterOpeningPlan {
  strict: boolean;
  priority?: 'pity' | 'golden' | 'renaissance';
  target: BoosterPack | null;
  reason: BoosterWaitReason | null;
  count: number;
}

const valid = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;

// The strict path never consults an alternative pack to spend stock. Snipers
// are vetoes at the protected draw, not permission to change the selected ID.
export function planBoosterOpening(
  dashboard: DashboardState | null | undefined, settings: Options, now = Date.now()
): BoosterOpeningPlan {
  const packs = dashboard?.boosters;
  if (!isStrictBoosterMode(settings)) {
    const { target, priority } = automaticBoosterTarget(packs, settings);
    const guaranteed = settings.autoOpenPitySniper !== false && dashboard?.me?.pity >= 249;
    const reason = guaranteed && (!packs?.recommendedPity || target?.packId !== packs.recommendedPity.packId)
      ? 'pity' : guaranteed && target?.packId === 'daily' &&
        (settings.autoOpenUseBonusPacks !== true || settings.autoOpenDailyPack === false) ? 'daily' : null;
    return { strict: false, target, priority, reason, count: 0 };
  }
  const id = selectedBoosterId(settings);
  const matches = id && Array.isArray(packs?.all) ? packs.all.filter(p => p?.packId === id) : [];
  const target = matches.length === 1 ? matches[0] : null;
  const wait = (reason: BoosterWaitReason): BoosterOpeningPlan => ({ strict: true, target, reason, count: 0 });
  if (!id) return wait('select');
  if (settings.masterEnabled !== true || settings.autoBoosterEnabled !== true) return wait('paused');
  const me = dashboard?.me;
  if (dashboard?.authenticated !== true || me?.id == null || !packs?.accountId || packs.accountId !== String(me.id) ||
      !valid(packs.observedAt) || !packs.observedAt || packs.observedAt > now || now - packs.observedAt > BOOSTER_FRESHNESS_MS) {
    return wait('stale');
  }
  if (!target) return wait('missing');
  const daily = id === 'daily';
  const bonuses = settings.autoOpenUseBonusPacks === true;
  if (daily && (!bonuses || settings.autoOpenDailyPack !== true)) return wait('daily');
  if (target.costKnown !== true || !valid(target.chakraPrice) ||
      typeof target.usesFreePacks !== 'boolean' || typeof target.grantOnly !== 'boolean') return wait('cost');
  const limited = daily || target.limited === true || target.dailyLeft != null;
  if (target.quotaKnown !== true || typeof target.limited !== 'boolean' ||
      (limited && !valid(target.dailyLeft))) return wait('quota');
  if (limited && !target.dailyLeft) return wait('unavailable');
  const schedule = target.schedule;
  if (target.canOpenNow !== true || (schedule && !(Date.parse(schedule.start) <= now && now < Date.parse(schedule.end)))) {
    return wait('unavailable');
  }
  if (!bonuses && (target.grantOnly || !target.usesFreePacks)) return wait('bonus');
  if (!valid(target.openableFreeCount) || !target.openableFreeCount) return wait('unavailable');
  const regular = target.usesFreePacks && !target.grantOnly ? me.freePacks : 0;
  const granted = bonuses ? me.grants?.[id] ?? 0 : 0;
  const bonus = bonuses && target.usesFreePacks && !target.grantOnly ? me.bonusPacks ?? 0 : 0;
  const reserve = settings.autoBoosterReserveFree ?? 0;
  if (![regular, granted, bonus, reserve].every(valid)) return wait('cost');
  const freeDaily = !target.usesFreePacks && !target.grantOnly && target.chakraPrice === 0 && limited ? target.dailyLeft : 0;
  const stock = Math.max(0, regular - reserve) + bonus + granted + freeDaily;
  let count = Math.min(10, stock, target.openableFreeCount, limited ? target.dailyLeft : 10, daily ? 1 : 10);
  if (!valid(count) || count === 0) return wait(regular > 0 && reserve >= regular ? 'reserve' : 'unavailable');
  const pity = settings.autoOpenPitySniper !== false;
  const golden = settings.autoOpenGoldenSniper !== false;
  if ((pity && (!packs.pityKnown || !valid(me.pity) || me.pity > 249)) ||
      (golden && (!packs.goldenKnown || !valid(me.goldenIn)))) return wait('counters');
  const exactPity = pity && me.pity === 249;
  const exactGolden = golden && me.goldenIn <= 1;
  if (exactPity && packs.recommendedPity?.packId !== id) return wait('pity');
  if (exactGolden && (packs.recommendedGolden?.packId !== id || target.goldenEligible === false)) return wait('golden');
  const batch = Math.max(1, Math.min(10, settings.autoOpenMinBatch ?? 1));
  if (count < batch && regular < (me.freePacksMax ?? 10) && !exactPity && !exactGolden && !daily) return wait('batch');
  // Always re-evaluate the exact protected draw against fresh counters.
  if (pity) count = Math.min(count, exactPity ? 1 : 249 - me.pity);
  if (golden) count = Math.min(count, exactGolden ? 1 : me.goldenIn - 1);
  return { strict: true, target, reason: null, count };
}
