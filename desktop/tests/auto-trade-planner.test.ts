import { describe, expect, it } from 'vitest';
import type { AccountSnapshot, CatalogCard } from '../src/shared/types';
import {
  DEFAULT_SAFE_GIFT_LIMIT_48H,
  GIFT_WINDOW_MS,
  KYARA_GIFT_LIMIT_48H,
  computeNextQuotaFreeAt,
  computeRollingGiftUsage48h,
  computeSisterNeededCardIds,
  planCrossAccountAutoTrades
} from '../src/main/auto-trade-planner';

function makeAcc(
  id: string,
  name: string,
  ownedIds: number[],
  ownedCounts: Record<number, number>,
  chakra = 500
): AccountSnapshot {
  return {
    account: { id, name, mode: 'silent', createdAt: 1 },
    settings: {},
    dashboard: { authenticated: true, me: { chakra } },
    bestPulls: [],
    journal: [],
    cumulativeStats: null,
    pinnedCards: [],
    wishlist: [],
    ownedIds,
    ownedCounts,
    url: 'https://kyara.games/',
    loading: false,
    busy: false,
    gamesTabOpen: false,
    needsLogin: false,
    lastError: null
  };
}

const CATALOG: CatalogCard[] = [
  { id: 1, name: 'Gojo', series: 'JJK', rarity: 'M' },
  { id: 2, name: 'Sukuna', series: 'JJK', rarity: 'M' },
  { id: 3, name: 'Yuji', series: 'JJK', rarity: 'L' },
  { id: 4, name: 'Megumi', series: 'JJK', rarity: 'E' }
];

describe('auto-trade-planner', () => {
  it('prioritizes equivalent same-rarity 1-for-1 swaps first with 0 gift quota used', () => {
    const main = makeAcc('a1', 'Main', [1, 3], { 1: 2 });
    const smurf = makeAcc('a2', 'Smurf', [2, 3], { 2: 2 });

    const plan = planCrossAccountAutoTrades([main, smurf], CATALOG, []);
    expect(plan.swaps).toHaveLength(1);
    expect(plan.swaps[0]).toMatchObject({
      accountAId: 'a1',
      giveCardId: 1,
      accountBId: 'a2',
      receiveCardId: 2,
      rarity: 'M',
      counterChakra: 0,
      netGiftValue: 0
    });
    expect(plan.gifts).toHaveLength(0);
    expect(plan.quotaUsed48h).toBe(0);
  });

  it('always includes a mandatory >= 1 Chakra counter-offer on gifts and enforces the 48h rolling limit', () => {
    const now = 1_700_000_000_000;
    const main = makeAcc('a1', 'Main', [1, 2, 3, 4], { 1: 2, 3: 2 });
    const smurf = makeAcc('a2', 'Smurf', [4], {}, 100);

    // 2550 Chakra already gifted inside the 48h window, plus an expired entry older than 48h
    const ledger = [
      { fromAccountId: 'a1', toAccountId: 'a2', netGiftValue: 2550, ts: now - 60_000 },
      { fromAccountId: 'a1', toAccountId: 'a2', netGiftValue: 2000, ts: now - GIFT_WINDOW_MS - 10_000 }
    ];

    expect(computeRollingGiftUsage48h(ledger, 'a1', now)).toBe(2550);

    const plan = planCrossAccountAutoTrades([main, smurf], CATALOG, ledger, {
      now,
      safeGiftLimit48h: DEFAULT_SAFE_GIFT_LIMIT_48H, // 2800 (< 3000 max)
      pricesById: { 1: 450, 3: 90 }
    });

    // Card 3 (Yuji, 90 - 1 = 89 net) fits inside remaining 250 quota; Card 1 (Gojo, 450 - 1 = 449) is deferred safely
    expect(plan.gifts).toHaveLength(1);
    expect(plan.gifts[0]).toMatchObject({
      cardId: 3,
      counterChakra: 1,
      netGiftValue: 89
    });
    expect(plan.deferredByQuota).toHaveLength(1);
    expect(plan.deferredByQuota[0].cardId).toBe(1);
    expect(plan.quotaLimit48h).toBeLessThanOrEqual(KYARA_GIFT_LIMIT_48H);
    expect(plan.quotaUsed48h).toBe(2550 + 89);
  });

  it('routes gifts toward priorityAccountId when configured and computes sister shield IDs + quota release time', () => {
    const now = 1_700_000_000_000;
    const accA = makeAcc('a1', 'Principal', [4], {}, 300);
    const accB = makeAcc('a2', 'Smurf 1', [1, 2], { 1: 2, 2: 2 }, 300);
    const accC = makeAcc('a3', 'Smurf 2', [3], { 3: 2 }, 300);

    const prioPlan = planCrossAccountAutoTrades([accA, accB, accC], CATALOG, [], {
      now,
      priorityAccountId: 'a1'
    });
    expect(prioPlan.gifts.length).toBeGreaterThan(0);
    expect(prioPlan.gifts[0].toAccountId).toBe('a1');

    const shield = computeSisterNeededCardIds([accA, accB, accC], ['M', 'L'], CATALOG);
    expect(shield.a2).toEqual([1, 2]);
    expect(shield.a3).toEqual([3]);

    const releaseAt = computeNextQuotaFreeAt(
      [{ fromAccountId: 'a2', toAccountId: 'a1', netGiftValue: 200, ts: now - 1_000 }],
      now
    );
    expect(releaseAt).toBe(now - 1_000 + GIFT_WINDOW_MS);
  });
});
