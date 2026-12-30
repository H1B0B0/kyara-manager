import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockChrome } from './chrome';
import { DEFAULT_SETTINGS } from '../src/types/settings';

const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  journal: vi.fn(),
  interrupted: false
}));

vi.mock('../src/content/api', () => ({ kyaraApi: mocks.api }));
vi.mock('../src/content/journal', () => ({ appendJournal: mocks.journal }));
vi.mock('../src/content/safety', async () => {
  const actual = await vi.importActual<typeof import('../src/content/safety')>('../src/content/safety');
  return { ...actual, isInterrupted: () => mocks.interrupted };
});

describe('passive buy orders', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.interrupted = false;
    mockChrome();
  });

  async function setup(settings: Partial<typeof DEFAULT_SETTINGS> = {}) {
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...DEFAULT_SETTINGS, ...settings };
    const { runtimeCache } = await import('../src/content/cache');
    const orders = await import('../src/content/automation/buy-orders');
    return { runtimeCache, ...orders };
  }

  it('uses the rarity floor when the discounted bid is too low', async () => {
    mocks.api.mockImplementation(async (path: string) => {
      if (path.startsWith('/market/prices/')) return { median7d: 100 };
      return [];
    });

    const { scanBuyOrderOpportunities } = await setup();
    const opportunities = await scanBuyOrderOpportunities({
      wishlist: [
        { characterId: 1, rarity: 'L', budgetChakra: 100 },
        { characterId: 2, rarity: 'E', budgetChakra: 100 }
      ]
    }, { discountPct: 35 });

    expect(opportunities).toEqual([
      expect.objectContaining({ characterId: 2, suggestedBid: 65, savingsPct: 35 }),
      expect.objectContaining({ characterId: 1, suggestedBid: 100, savingsPct: 0 })
    ]);
  });

  it('counts active and pending orders against the account limit, then checks again before writing', async () => {
    const me = { chakra: 1000, marketLimits: { buyOrders: 3 } };
    const buyOrders = [
      { characterId: 7, status: 'active' }, { characterId: 8, status: 'pending' }, { characterId: 9, status: 'cancelled' }
    ];
    mocks.api.mockImplementation(async (path: string) => {
      if (path === '/me/bootstrap') return { me };
      if (path === '/me/market') return { buyOrders };
      if (path.startsWith('/market/prices/')) return { median7d: 100 };
      if (path === '/market/buy-orders') return { user: { chakra: 950 } };
      return [];
    });
    const { scanBuyOrderOpportunities, placeBatchBuyOrders, placeBuyOrder } = await setup({ dryRun: false });
    const wishlist = [1, 2, 7].map((characterId) => ({ characterId, budgetChakra: 100, rarity: 'R' }));
    expect(await scanBuyOrderOpportunities({ me, wishlist })).toHaveLength(1);
    const batch = await placeBatchBuyOrders([{ characterId: 1, price: 50 }, { characterId: 2, price: 50 }]);
    expect(batch).toMatchObject({ placedIds: [1], stoppedByLimit: true, totalLocked: 50 });
    buyOrders.push({ characterId: 1, status: 'active' });
    expect(await scanBuyOrderOpportunities({ me, wishlist })).toEqual([]);
    expect((await placeBuyOrder(2, 50)).ok).toBe(false);
    expect(mocks.api.mock.calls.filter(([path]) => path === '/market/buy-orders')).toHaveLength(1);
  });

  it('omits orders when the market cap or wishlist budget is below the minimum', async () => {
    mocks.api.mockImplementation(async (path: string) => {
      if (path.startsWith('/market/prices/')) return { median7d: 100 };
      if (path.startsWith('/market/listings?characterId=1&')) return { items: [{ status: 'active', price: 100 }] };
      return [];
    });

    const { scanBuyOrderOpportunities } = await setup();
    const opportunities = await scanBuyOrderOpportunities({
      wishlist: [
        { characterId: 1, rarity: 'L', budgetChakra: 100 },
        { characterId: 2, rarity: 'L', budgetChakra: 99 }
      ]
    }, { discountPct: 35 });

    expect(opportunities).toEqual([]);
  });

  it('rejects below-floor single and batch bids before posting them', async () => {
    mocks.api.mockResolvedValue({ me: { chakra: 500 } });
    const { runtimeCache, placeBuyOrder, placeBatchBuyOrders } = await setup({ dryRun: false });
    runtimeCache.catalogById = new Map([[1, { id: 1, name: 'Legend', series: '', rarity: 'L' }]]);

    const single = await placeBuyOrder(1, 65);
    expect(single).toEqual({ ok: false, error: 'Le prix minimum pour cette carte est de 100 ◆' });
    expect(mocks.api).not.toHaveBeenCalled();

    const batch = await placeBatchBuyOrders([{ characterId: 1, price: 65 }, { characterId: 1, price: 100 }]);
    expect(batch).toMatchObject({ placedCount: 1, failedCount: 1, totalLocked: 100, placedIds: [1] });
    const writes = mocks.api.mock.calls.filter(([path]) => path === '/market/buy-orders');
    expect(writes).toEqual([[
      '/market/buy-orders',
      expect.objectContaining({ method: 'POST', body: { characterId: 1, price: 100, qty: 1 } })
    ]]);
  });

  it('tracks placedIds and stops with stoppedByReserve when reserve would be breached', async () => {
    mocks.api.mockImplementation(async (path: string, opts?: any) => {
      if (path === '/me/bootstrap') return { me: { chakra: 250 } };
      if (path === '/market/buy-orders' && opts?.method === 'POST') {
        return { user: { chakra: 250 - opts.body.price } };
      }
      return {};
    });

    const { placeBatchBuyOrders } = await setup({ autoBuyMinChakraReserve: 200, dryRun: false });
    const res = await placeBatchBuyOrders([
      { characterId: 10, price: 30, name: 'Card 10' },
      { characterId: 20, price: 30, name: 'Card 20' },
      { characterId: 30, price: 10, name: 'Card 30' }
    ]);

    expect(res).toEqual({
      placedCount: 1,
      totalLocked: 30,
      failedCount: 0,
      placedIds: [10],
      stoppedByReserve: true,
      interrupted: false
    });
  });

  it('tracks placedIds in dryRun mode without posting to the API', async () => {
    mocks.api.mockResolvedValue({ me: { chakra: 500 } });

    const { placeBatchBuyOrders } = await setup({ autoBuyMinChakraReserve: 200, dryRun: true });
    const res = await placeBatchBuyOrders([
      { characterId: 11, price: 40 },
      { characterId: 12, price: 50 }
    ]);

    expect(res).toEqual({
      placedCount: 2,
      totalLocked: 90,
      failedCount: 0,
      placedIds: [11, 12],
      stoppedByReserve: false,
      interrupted: false
    });
    expect(mocks.api).toHaveBeenCalledTimes(1);
    expect(mocks.api).toHaveBeenCalledWith('/me/bootstrap');
  });

  it('sets interrupted=true and stops when interruption triggers mid-batch', async () => {
    mocks.api.mockImplementation(async (path: string, opts?: any) => {
      if (path === '/me/bootstrap') return { me: { chakra: 500 } };
      if (path === '/market/buy-orders' && opts?.method === 'POST') {
        mocks.interrupted = true;
        return { user: { chakra: 480 } };
      }
      return {};
    });

    const { placeBatchBuyOrders } = await setup({ autoBuyMinChakraReserve: 100, dryRun: false });
    const res = await placeBatchBuyOrders([
      { characterId: 101, price: 20 },
      { characterId: 102, price: 20 }
    ]);

    expect(res).toEqual({
      placedCount: 1,
      totalLocked: 20,
      failedCount: 0,
      placedIds: [101],
      stoppedByReserve: false,
      interrupted: true
    });
  });

  it('increments failedCount and excludes failed cards from placedIds', async () => {
    mocks.api.mockImplementation(async (path: string, opts?: any) => {
      if (path === '/me/bootstrap') return { me: { chakra: 500 } };
      if (path === '/market/buy-orders' && opts?.method === 'POST') {
        if (opts.body.characterId === 202) throw new Error('API failure');
        return { user: { chakra: 470 } };
      }
      return {};
    });

    const { placeBatchBuyOrders } = await setup({ autoBuyMinChakraReserve: 100, dryRun: false });
    const res = await placeBatchBuyOrders([
      { characterId: 201, price: 30 },
      { characterId: 202, price: 30 },
      { characterId: -5, price: 10 },
      { characterId: 203, price: 20 }
    ]);

    expect(res).toEqual({
      placedCount: 2,
      totalLocked: 50,
      failedCount: 2,
      placedIds: [201, 203],
      stoppedByReserve: false,
      interrupted: false
    });
  });
});
