import { describe, expect, it } from 'vitest';
import type { AccountSnapshot, CatalogCard } from '../src/shared/types';
import { buildMultiAccountCollections } from '../src/renderer/collections-aggregator';

function makeAcc(
  id: string,
  name: string,
  ownedIds: number[],
  duplicates: Array<{ characterId: number; spare: number }> = []
): AccountSnapshot {
  return {
    account: { id, name, mode: 'silent', createdAt: 1 },
    settings: {},
    dashboard: { authenticated: true, duplicates },
    bestPulls: [],
    journal: [],
    cumulativeStats: null,
    pinnedCards: [],
    wishlist: [],
    ownedIds,
    url: 'https://kyara.games/',
    loading: false,
    busy: false,
    gamesTabOpen: false,
    needsLogin: false,
    lastError: null
  };
}

const CATALOG: CatalogCard[] = [
  { id: 1, name: 'Eren Yeager', series: 'Attack on Titan', rarity: 'L' },
  { id: 2, name: 'Mikasa Ackerman', series: 'Attack on Titan', rarity: 'E' },
  { id: 3, name: 'Armin Arlert', series: 'Attack on Titan', rarity: 'R' },
  { id: 4, name: 'Saitama', series: 'One Punch Man', rarity: 'M' },
  { id: 5, name: 'Genos', series: 'One Punch Man', rarity: 'L' }
];

describe('buildMultiAccountCollections', () => {
  it('combines owned cards across accounts to detect completed collections and track per-account bonus & spares', () => {
    const main = makeAcc('acc-1', 'Main', [1, 2], [{ characterId: 2, spare: 2 }]);
    const smurf = makeAcc('acc-2', 'Smurf', [2, 3, 4], [{ characterId: 3, spare: 1 }]);

    const report = buildMultiAccountCollections(CATALOG, [main, smurf], ['acc-1', 'acc-2'], 'acc-1');

    expect(report.summary.totalSeries).toBe(2);
    expect(report.summary.completedSeriesCount).toBe(1);
    expect(report.summary.totalCards).toBe(5);
    expect(report.summary.combinedUniqueCards).toBe(4);
    expect(report.summary.primaryUniqueCards).toBe(2);
    expect(report.summary.bonusFromOtherAccounts).toBe(2);

    const aot = report.collections.find((c) => c.series === 'Attack on Titan')!;
    expect(aot.isComplete).toBe(true);
    expect(aot.combinedOwned).toBe(3);
    expect(aot.primaryOwned).toBe(2);
    expect(aot.addedByOtherAccounts).toBe(1);
    expect(aot.completionPct).toBe(100);

    const armin = aot.cards.find((c) => c.id === 3)!;
    expect(armin.isOwnedCombined).toBe(true);
    expect(armin.ownedBy).toEqual([{ accountId: 'acc-2', accountName: 'Smurf', spare: 1 }]);

    const opm = report.collections.find((c) => c.series === 'One Punch Man')!;
    expect(opm.isComplete).toBe(false);
    expect(opm.completionPct).toBe(50);
  });

  it('respects includedAccountIds filtering', () => {
    const main = makeAcc('acc-1', 'Main', [1, 2]);
    const smurf = makeAcc('acc-2', 'Smurf', [3]);

    const onlyMain = buildMultiAccountCollections(CATALOG, [main, smurf], ['acc-1'], 'acc-1');
    expect(onlyMain.summary.completedSeriesCount).toBe(0);
    expect(onlyMain.summary.combinedUniqueCards).toBe(2);
    expect(onlyMain.summary.bonusFromOtherAccounts).toBe(0);
  });

  it('handles empty catalog or unsynced accounts safely', () => {
    const unsynced = makeAcc('acc-1', 'Main', []);
    expect(buildMultiAccountCollections([], [unsynced], ['acc-1'])).toEqual({
      summary: {
        totalSeries: 0,
        completedSeriesCount: 0,
        nearCompleteSeriesCount: 0,
        totalCards: 0,
        combinedUniqueCards: 0,
        primaryUniqueCards: 0,
        bonusFromOtherAccounts: 0
      },
      collections: []
    });

    const withCat = buildMultiAccountCollections(CATALOG, [unsynced], ['acc-1']);
    expect(withCat.summary.totalCards).toBe(5);
    expect(withCat.summary.combinedUniqueCards).toBe(0);
  });

  it('uses full untrunacted ownedCounts to compute spare copies even when duplicates slice is empty', () => {
    const main = {
      ...makeAcc('acc-1', 'Main', [1, 4], []),
      ownedCounts: { 4: 3 }
    };
    const report = buildMultiAccountCollections(CATALOG, [main], ['acc-1'], 'acc-1');
    const saitama = report.collections.find((c) => c.series === 'One Punch Man')!.cards.find((c) => c.id === 4)!;
    expect(saitama.ownedBy).toEqual([{ accountId: 'acc-1', accountName: 'Main', spare: 2 }]);
  });
});
