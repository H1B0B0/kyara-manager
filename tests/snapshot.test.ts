import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockChrome } from './chrome';
const mocks = vi.hoisted(() => ({ api: vi.fn(), sale: vi.fn() }));
vi.mock('../src/content/api', () => ({ kyaraApi: mocks.api }));
vi.mock('../src/content/hud', () => ({ updateFloatingHud: vi.fn() }));
vi.mock('../src/content/scanner', () => ({ scanMarketDealsInternal: vi.fn(async () => []), scanProfitableTrades: vi.fn(async () => []) }));
vi.mock('../src/content/journal', () => ({ recordConfirmedSale: mocks.sale, rehydrateStoredBestPulls: vi.fn(async () => []) }));
vi.mock('../src/content/cache', () => ({
  ensureCatalog: async () => new Map(), ensurePackPools: async () => ({}), ensureCollectionPrices: async () => new Map(),
  runtimeCache: { collectionPrices: new Map(), rarityAvgPrices: {} }
}));
vi.mock('../src/content/utils', () => ({ notifyDesktop: vi.fn() }));

describe('snapshot integrity', () => {
  let market: any;
  beforeEach(() => {
    vi.resetModules(); vi.clearAllMocks();
    market = { listings: [] };
    mocks.api.mockImplementation(async (path) => {
      if (path === '/me/bootstrap') return { me: { id: 1, chakra: 100 } };
      if (path === '/me/market') return market;
      if (path === '/config') return {};
      return [];
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([401, 403, 429, 500, undefined])('distinguishes Android bootstrap auth from a transient failure: %s', async (status) => {
    vi.stubGlobal('__kmAndroidShimReady', true);
    const lastGood = { authenticated: true, me: { id: 'existing-test-profile' } };
    const { data } = mockChrome({ kmDashboard: lastGood });
    const normal = mocks.api.getMockImplementation()!;
    mocks.api.mockImplementation(async (path) => {
      if (path === '/me/bootstrap') throw Object.assign(new Error('synthetic failure'), { status });
      return normal(path);
    });
    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    expect((await refreshDashboardSnapshot()).authenticated).toBe(false);
    if (status === 401) {
      expect(data.kmAndroidSessionCheck).toEqual({ result: 'sign_in_required', startedAt: expect.any(Number) });
    } else {
      expect(data.kmAndroidSessionCheck).toBeUndefined();
      expect(data.kmDashboard).toEqual(lastGood);
    }
    expect(mocks.api.mock.calls.some(([path]) => path === '/me/collection?lean=1')).toBe(false);
  });

  it('reports authenticated Android recovery only after a successful full snapshot', async () => {
    vi.stubGlobal('__kmAndroidShimReady', true);
    const { data } = mockChrome();
    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    await refreshDashboardSnapshot();
    expect(data.kmDashboard).toMatchObject({ authenticated: true, me: { id: 1 } });
    expect(data.kmAndroidSessionCheck).toEqual({ result: 'verified', startedAt: expect.any(Number) });
  });

  it('coalesces simultaneous refreshes instead of racing snapshots', async () => {
    mockChrome();
    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    const first = refreshDashboardSnapshot(); const second = refreshDashboardSnapshot();
    expect(first).toBe(second);
    await Promise.all([first, second]);
    expect(mocks.api.mock.calls.filter(([path]) => path === '/me/bootstrap')).toHaveLength(1);
  });

  it('keeps Records, account limits and card quantities separate across V3 accounts', async () => {
    const { data } = mockChrome();
    const normal = mocks.api.getMockImplementation()!;
    const soundEvent = {
      id: 'kyara-records-2026', end: '2027-01-29T22:00:00.000Z', counterUntil: '2027-02-01T22:00:00.000Z'
    };
    const marketLimits = { listings: 0, buyOrders: 20, trades: 20 };
    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    let account = 1;
    mocks.api.mockImplementation(async (path) => {
      if (path === '/me/bootstrap') return { me: { id: account, marketLimits } };
      if (path === '/config') return { catalogSize: 7000, soundEvent };
      if (path === '/me/collection?lean=1') return [{ characterId: 31, qty: 3 }, { characterId: 32, qty: 1 }];
      if (path === '/me/sounds') {
        if (account === 2) throw new Error('Temporary outage');
        return { total: 3, notes: 0, owned: [31], event: { ...soundEvent, chance: 0.1 } };
      }
      return normal(path);
    });

    await refreshDashboardSnapshot();
    expect(data.kmDashboard).toMatchObject({
      me: { id: 1, marketLimits }, soundEvent, sounds: { total: 3, notes: 0, owned: 1 },
      collectionStats: { totalCards: 4, uniqueOwned: 2, catalogSize: 7000 },
      duplicates: []
    });
    // Unknown IDs from a stale character catalog must not enter the trading inventory.
    expect(data.kmOwnedCounts).toEqual({});
    account = 2;
    await refreshDashboardSnapshot();
    expect(data.kmDashboard.me.id).toBe(2);
    expect(data.kmDashboard.sounds).toBeUndefined();
  });
  it.each(['/me/collection?lean=1', '/me/market'])('does not replace missing %s data with an empty collection', async (failedPath) => {
    const { data } = mockChrome({ kmDashboard: { marker: 'last-good-snapshot' } });
    const implementation = mocks.api.getMockImplementation()!;
    mocks.api.mockImplementation(async (path) => {
      if (path === failedPath) throw new Error('network failure');
      return implementation(path);
    });
    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    await expect(refreshDashboardSnapshot()).rejects.toThrow('network failure');
    expect(data.kmDashboard).toEqual({ marker: 'last-good-snapshot' });
    expect(mocks.sale).not.toHaveBeenCalled();
  });
  it('accepts lean quantity aliases without mixing stale inventory, market or sound ids across profiles', async () => {
    const { data } = mockChrome();
    const normal = mocks.api.getMockImplementation()!;
    let id = 'a';
    mocks.api.mockImplementation(async (path) => {
      if (path === '/me/bootstrap') return { me: { id } };
      if (path === '/me/collection?lean=1') return id === 'a'
        ? [{ id: '42', count: '2' }, { characterId: 7, quantity: 3 }, { id: 8 }, { id: 9, qty: 0 }]
        : [{ characterId: 10, qty: 1 }];
      if (path === '/me/sounds') return { total: 3, notes: id === 'a' ? 0 : 7, owned: id === 'a' ? [] : [42] };
      if (path === '/me/market') return { listings: id === 'a' ? [{ id: 'a1', characterId: 7, price: 20, status: 'active' }] : [] };
      return normal(path);
    });
    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    for (id of ['a', 'b', 'a']) {
      await refreshDashboardSnapshot();
      expect(data.kmOwnedIds).toEqual(id === 'a' ? [42, 7, 8] : [10]);
      expect(data.kmDashboard.collectionStats.totalCards).toBe(id === 'a' ? 6 : 1);
      expect(data.kmDashboard.sounds.notes).toBe(id === 'a' ? 0 : 7);
    }
    expect(mocks.api.mock.calls.some(([path]) => path === '/market/listings/a1')).toBe(false);
    expect(mocks.sale).not.toHaveBeenCalled();
  });

  it.each([
    { rows: [{ id: 42, qty: 1 }, { id: '42', qty: 4 }] },
    { rows: [{ id: 7, qty: 2.5 }] },
    { rows: [{ id: 7, quantity: null }] },
    { rows: [{ id: 7, qty: 1, count: 2 }] },
    { rows: [{ id: true, qty: 1 }] },
    { rows: [null] }
  ])('keeps the previous snapshot on ambiguous collection rows $rows', async ({ rows }) => {
    const { data } = mockChrome({ kmDashboard: { marker: 'ok' }, kmOwnedIds: [9] });
    const normal = mocks.api.getMockImplementation()!;
    mocks.api.mockImplementation(async path => path === '/me/collection?lean=1' ? rows : normal(path));
    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    await expect(refreshDashboardSnapshot()).rejects.toThrow('Synchronisation incomplète');
    expect(data.kmDashboard).toEqual({ marker: 'ok' });
    expect(data.kmOwnedIds).toEqual([9]);
    expect(mocks.sale).not.toHaveBeenCalled();
  });

  it('only records a disappeared listing when the server confirms sold', async () => {
    mockChrome();
    market = { listings: [{ id: 'a', characterId: 1, status: 'active', price: 100, endsAt: new Date(Date.now() + 3600000).toISOString() }] };
    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    await refreshDashboardSnapshot();
    market = { listings: [] };
    const original = mocks.api.getMockImplementation()!;
    mocks.api.mockImplementation(async (path) => path === '/market/listings/a' ? { status: 'cancelled' } : original(path));
    await refreshDashboardSnapshot();
    expect(mocks.sale).not.toHaveBeenCalled();
    market = { listings: [{ id: 'b', characterId: 1, status: 'active', price: 100 }] };
    await refreshDashboardSnapshot();
    market = { listings: [] };
    mocks.api.mockImplementation(async (path) => path === '/market/listings/b' ? { status: 'sold' } : original(path));
    await refreshDashboardSnapshot();
    expect(mocks.sale).toHaveBeenCalledWith('b', expect.objectContaining({ price: 100 }));
  });

  it('treats an unlinked guest Kyara session as unauthenticated instead of activating autopilot', async () => {
    const { data } = mockChrome();
    mocks.api.mockImplementation(async (path) => {
      if (path === '/me/bootstrap') {
        return { me: { id: 'guest-42', pseudo: 'Invité-1234', discord: null, trust: { market: false, ranking: false } } };
      }
      return [];
    });
    const { isGuestKyaraAccount } = await import('../src/content/account-auth');
    expect(isGuestKyaraAccount({ id: 'g1', discord: null })).toBe(true);
    expect(isGuestKyaraAccount({ id: 'u1', discord: { id: '501', username: 'hibo' } })).toBe(false);

    const { refreshDashboardSnapshot } = await import('../src/content/snapshot');
    const res = await refreshDashboardSnapshot();
    expect(res.authenticated).toBe(false);
    expect(res.isGuest).toBe(true);
    expect(data.kmDashboard).toMatchObject({ authenticated: false, isGuest: true });
    expect(mocks.api.mock.calls.some(([path]) => path === '/me/collection?lean=1')).toBe(false);
  });
});
