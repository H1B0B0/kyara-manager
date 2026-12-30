import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluateBoosterPack, rankBoostersForCollection } from '../src/lib/analytics/boosters';
import { mockChrome } from './chrome';

const api = vi.hoisted(() => vi.fn());
vi.mock('../src/content/api', () => ({ kyaraApi: api }));

describe('Kyara V3 catalog and event packs', () => {
  beforeEach(() => {
    vi.resetModules();
    api.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('updates a cached catalog when the published size changes and ignores malformed cards', async () => {
    const old = { id: 12, name: 'Old', rarity: 'C' };
    const { data } = mockChrome({ kmCatalogCache: { at: Date.now(), list: [old] } });
    const { ensureCatalog } = await import('../src/content/cache');
    expect((await ensureCatalog(false, 1)).size).toBe(1);
    api.mockResolvedValue([old, { id: 13, name: 'New', rarity: 'M' }, { id: 14 }, null]);
    expect([...(await ensureCatalog(false, 3)).keys()]).toEqual([12, 13]);
    await ensureCatalog(false, 3);
    expect(api).toHaveBeenCalledTimes(1);
    api.mockResolvedValue({ error: 'temporarily unavailable' });
    await expect(ensureCatalog(true)).rejects.toThrow();
    expect(data.kmCatalogCache.list).toHaveLength(2);
  });

  it('hydrates only new packs without resetting the TTL of previously cached pools', async () => {
    const at = Date.now() - 3_600_000;
    const { data } = mockChrome({ kmPackPoolsCache: { at, pools: { standard: [1, 2] } } });
    const { ensurePackPools } = await import('../src/content/cache');
    api.mockResolvedValue({ characters: [{ id: 3 }] });
    const packs = [{ id: 'standard' }, { id: 'event' }];
    expect(await ensurePackPools(packs)).toEqual({ standard: [1, 2], event: [3] });
    await ensurePackPools(packs);
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith('/packs/event/characters', { auth: false });
    expect(data.kmPackPoolsCache.at).toBe(at);
    await ensurePackPools([]);
    expect(data.kmPackPoolsCache.pools.standard).toEqual([1, 2]);
  });

  it('retries an unavailable event pool on the next snapshot without counting duplicate IDs twice', async () => {
    mockChrome();
    const { ensurePackPools } = await import('../src/content/cache');
    const packs = [{ id: 'event' }];
    api.mockRejectedValueOnce(new Error('temporary error'))
      .mockResolvedValueOnce({ items: [null, 0, 7, { id: 7 }, { characterId: 12 }] });
    expect(await ensurePackPools(packs)).toEqual({});
    expect(await ensurePackPools(packs)).toEqual({ event: [7, 12] });
    await ensurePackPools(packs);
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('keeps event pity distinct from global pity, and respects the remaining daily limit and schedule', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-03T00:00:00Z'));
    const schedule = { start: '2026-12-29T18:00:00.000Z', end: '2027-01-12T22:00:00.000Z' };
    const rateUp = { characterIds: [1], rarities: ['L', 'M', 'E'], share: 0.5 };
    const pack = {
      id: 'event', price: 0, chakraPrice: 225, usesFreePacks: true, limit: { perDay: 5 },
      schedule, rateUp, featuredPity: 80, goldenEligible: true
    };
    const evaluate = (left: number, count = 0) => evaluateBoosterPack(
      pack, [1], new Map([[1, { id: 1, rarity: 'L' }]]), new Set(), {}, {},
      { freePacks: 8, pity: 20 },
      { limits: { event: { left } }, featuredPity: { event: { count, threshold: 80, left: 80 - count } } }
    );
    expect(evaluate(2)).toMatchObject({
      featuredPity: 80, featuredPityCount: 0, dailyLeft: 2, openableFreeCount: 2, autoOpenableFreeCount: 2,
      canOpenNow: true, chakraPrice: 225, schedule, rateUp
    });
    expect(evaluate(2, 60).featuredPityCount).toBe(60);
    expect(evaluate(2, -1).featuredPityCount).toBeUndefined();
    expect(evaluate(0).canOpenNow).toBe(false);
    vi.setSystemTime(new Date(schedule.end));
    expect(evaluate(5).canOpenNow).toBe(false);
  });

  it('does not recommend an ineligible pack as a golden fallback', () => {
    const packs = [{ id: 'daily', goldenEligible: false }, { id: 'ticket', grantOnly: true, goldenEligible: false }];
    const recommendations = rankBoostersForCollection(packs, {}, new Map(), new Set(), {}, {}, { goldenIn: 1 });
    expect(recommendations.recommendedGolden).toBeNull();
    expect(recommendations.all).toHaveLength(2);
  });
});
