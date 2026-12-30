import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/types/settings';
import { mockChrome } from './chrome';

const m = vi.hoisted(() => ({ api: vi.fn(), journal: vi.fn(), notify: vi.fn() }));
vi.mock('../src/content/api', () => ({ kyaraApi: m.api }));
vi.mock('../src/content/journal', () => ({ appendJournal: m.journal }));
vi.mock('../src/content/utils', () => ({ notifyDesktop: m.notify }));
vi.mock('../src/content/safety', () => ({ isInterrupted: () => false }));

const listings = [350, 373].map((price, i) => ({
  id: `test-${i}`, type: 'fixed', status: 'active', price,
  character: { id: 42, name: 'Fictional test card', rarity: 'L' }
}));
const base = { median7d: 558, median30d: 558 };
const recent = { ...base, median24h: 558, lastPrice: 558, sales7d: 6 };

async function setup(
  raw: unknown, fresh: unknown,
  flags: Partial<typeof DEFAULT_SETTINGS> = {}, qty = 1, freshListing: any = null
) {
  mockChrome();
  m.api.mockImplementation(async (path: string) => {
    if (path.startsWith('/market/listings?')) return { items: listings };
    if (path.startsWith('/me/collection/prices?')) return { '42': raw };
    if (path === '/me/collection?lean=1') return qty ? [{ characterId: 42, qty }] : [];
    if (path === '/me/bootstrap') return { me: { chakra: 3000 } };
    if (path.startsWith('/market/prices/')) {
      if (fresh instanceof Error) throw fresh;
      return fresh;
    }
    if (path.endsWith('/buy')) return { user: { chakra: 2500 } };
    if (path.startsWith('/market/listings/')) return freshListing ?? listings.find(l => path.endsWith(l.id));
    throw new Error(`Unexpected mocked request: ${path}`);
  });
  const { state } = await import('../src/content/state');
  state.currentSettings = {
    ...DEFAULT_SETTINGS,
    autoMarketEnabled: false, autoBuyFlipEnabled: true, autoBuyMissingEnabled: false,
    renaissanceFocusEnabled: false, wishlistAutoBuyEnabled: false, dryRun: false, ...flags
  };
  const { executeAutoBuy } = await import('../src/content/automation/auto-buy');
  const { runtimeCache, extractPriceEntry, hydrateCharacterPrices } = await import('../src/content/cache');
  runtimeCache.collectionPrices.clear();
  const buys = () => m.api.mock.calls.filter(([p, opts]) => String(p).endsWith('/buy') && opts?.method === 'POST');
  return { executeAutoBuy, runtimeCache, extractPriceEntry, hydrateCharacterPrices, buys };
}

describe('Flip: distinguish price estimates from confirmed sales and recheck before mutation', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it.each([undefined, null, '', ' ', false, [], {}, -1, 0.5])('does not fabricate missing/invalid sales from %j', async (value) => {
    const { extractPriceEntry } = await setup(base, recent);
    expect(extractPriceEntry({ ...base, sales7d: value }).sales7d).toBeNull();
    expect(extractPriceEntry(558).sales7d).toBeNull();
  });

  it.each(['autoBuyFlipEnabled', 'autoMarketEnabled'])('issue #24: no mutation with fabricated volume (%s)', async (flag) => {
    const { executeAutoBuy, buys, runtimeCache } = await setup(base, recent, {
      autoBuyFlipEnabled: false, autoMarketEnabled: false, [flag]: true
    });
    const result = await executeAutoBuy({ me: { chakra: 3000 } }, { manual: true });
    expect(result.boughtCount).toBe(0);
    expect(runtimeCache.collectionPrices.get(42)?.sales7d).toBeNull();
    expect(buys()).toHaveLength(0);
  });

  it.each([
    null,
    new Error('market unavailable'),
    { ...base, sales7d: 6 },
    { ...recent, sales7d: 0 },
    { ...recent, median24h: 360, lastPrice: 360 },
    { ...recent, lowestFixed: 105 },
    { ...recent, lastPrice: null },
  ])('does not spend with absent, failed or unsupported recent stats', async (fresh) => {
    const { executeAutoBuy, buys } = await setup({ ...base, sales7d: 6 }, fresh);
    await executeAutoBuy({ me: { chakra: 3000 } }, { manual: true });
    expect(buys()).toHaveLength(0);
    expect(m.api).toHaveBeenCalledWith('/market/prices/42', { auth: false, bypassSharedMarketCache: true });
  });

  it('only considers one speculative copy with fresh price evidence in this fixture', async () => {
    const { executeAutoBuy, buys } = await setup({ ...base, sales7d: 6 }, recent);
    await executeAutoBuy({ me: { chakra: 3000 } }, { manual: true });
    expect(buys()).toHaveLength(1);
    expect(m.api).toHaveBeenCalledWith('/market/prices/42', { auth: false, bypassSharedMarketCache: true });
  });

  it('does not stack a third copy when a previous surplus is already held', async () => {
    const { executeAutoBuy, buys } = await setup({ ...base, sales7d: 6 }, recent, {}, 2);
    await executeAutoBuy({ me: { chakra: 3000 } }, { manual: true });
    expect(buys()).toHaveLength(0);
  });

  it.each([
    { ...listings[0], resaleLocked: true },
    { ...listings[0], character: { ...listings[0].character, id: 99 } },
    { ...listings[0], isSisterAccount: true },
    { ...listings[0], endsAt: new Date(0).toISOString() },
  ])('does not authorize a flip with a blocked, unrelated or expired listing', async (listing) => {
    const { executeAutoBuy, buys } = await setup({ ...base, sales7d: 6 }, recent, {}, 1, listing);
    await executeAutoBuy({ me: { chakra: 3000 } }, { manual: true });
    expect(buys()).toHaveLength(0);
  });

  it('leaves explicit collection-buy intent independent from the Flip check', async () => {
    const { executeAutoBuy, buys } = await setup(base, null, {
      autoBuyMissingEnabled: true, autoBuyMissingMaxPrice: 400
    }, 0);
    await executeAutoBuy({ me: { chakra: 3000 } }, { manual: true });
    expect(buys()).toHaveLength(1);
    expect(m.api.mock.calls.some(([p]) => String(p).startsWith('/market/prices/'))).toBe(false);
  });

  it('drops old unproven cached sales while retaining the price estimate', async () => {
    const { runtimeCache, hydrateCharacterPrices } = await setup(base, recent);
    mockChrome({ kmPriceCache: { entries: { '42': { m7: 558, m30: 558, s7: 1, at: Date.now() } } } });
    await hydrateCharacterPrices([42], { detailLimit: 0 });
    expect(runtimeCache.collectionPrices.get(42)).toMatchObject({ median7d: 558, sales7d: null });
  });
});
