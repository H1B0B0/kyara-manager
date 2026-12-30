import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeSettings, normalizeSettings, type KyaraSettings } from '../src/types/settings';
import { mockChrome, mockLocks } from './chrome';

const mocks = vi.hoisted(() => ({ api: vi.fn(), journal: vi.fn() }));
vi.mock('../src/content/api', () => ({ kyaraApi: mocks.api }));
vi.mock('../src/content/journal', () => ({ appendJournal: mocks.journal }));
vi.mock('../src/content/utils', () => ({ notifyDesktop: vi.fn() }));

const listing = (id: number, price = 3) => ({
  id: 'listing-' + id, type: 'fixed', status: 'active', price,
  character: { id, rarity: 'C', name: 'Card ' + id }, prices: { median7d: 3, sales7d: 0 }
});
const wish = (characterId: number) => ({ characterId, budgetChakra: 4, autoBuy: true });

async function setup(flags: Partial<KyaraSettings> = {}, wishes: any[] = [wish(1)]) {
  const { state } = await import('../src/content/state');
  const { runMarketWatchTick } = await import('../src/content/automation/market-watcher');
  const { scanMarketDealsInternal } = await import('../src/content/scanner');
  const { executeBatchMissingBuy } = await import('../src/content/automation/batch-buy');
  const settings = normalizeSettings({ masterEnabled: true, wishlistAutoBuyEnabled: true, ...flags });
  const profile = { id: 'fixture', chakra: 1000 };
  const { chrome, data } = mockChrome({
    settings, kmDashboard: { authenticated: true, me: profile }, kmWishlist: wishes
  });
  state.currentSettings = settings;
  const offers = [listing(1), listing(2)];
  const buys: string[] = [];
  const responses = {
    collection: () => [] as unknown[],
    fresh: async (item: any): Promise<any> => item,
    buy: async (): Promise<any> => ({ user: { chakra: 997 } }),
    search: (_path: string) => offers,
    profile: (): any => profile
  };
  mocks.api.mockImplementation(async (path: string, opts: any = {}) => {
    if (path === '/me/bootstrap') return { me: responses.profile() };
    if (path === '/me/collection?lean=1') return responses.collection();
    if (path.startsWith('/market/listings?')) return { items: responses.search(path) };
    if (path.endsWith('/buy') && opts.method === 'POST') {
      buys.push(path);
      return responses.buy();
    }
    if (path.startsWith('/market/listings/')) return responses.fresh(offers.find(item => path.endsWith('/' + item.id)));
    throw new Error('Unexpected mocked read: ' + path);
  });
  return { runMarketWatchTick, scanMarketDealsInternal, executeBatchMissingBuy, state, chrome, data, offers, buys, responses };
}

describe('Issue #24 — purchase authorization in the independent watcher', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockLocks();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rotates targeted reads beyond the first 20 without letting preview scans consume the next group', async () => {
    const wishes = Array.from({ length: 21 }, (_, i) => wish(i + 1));
    const { offers, responses, buys, scanMarketDealsInternal, runMarketWatchTick } = await setup({}, wishes);
    offers.push(listing(21));
    responses.search = (path) => path.includes('characterId=21&') ? [offers[2]] : [];
    const targeted = () => mocks.api.mock.calls.filter(([path]) => path.startsWith('/market/listings?characterId='));
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 0 });
    expect(targeted()).toHaveLength(20);
    await scanMarketDealsInternal(new Set(), new Map(wishes.map(w => [w.characterId, w])), 1000);
    mocks.api.mockClear();
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 1 });
    expect(targeted()).toHaveLength(1);
    expect(buys).toEqual(['/market/listings/listing-21/buy']);
  });

  it.each([
    { autoBuy: false }, { autoBuy: 'false' }, { budgetChakra: 2 },
    { budgetChakra: undefined }, { budgetChakra: -1 }, { budgetChakra: 'invalid' }
  ])('does not buy an unapproved or over-budget wish or an unrelated card with %j', async (override) => {
    const { runMarketWatchTick, buys } = await setup({}, [{ ...wish(1), ...override }]);
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 0 });
    expect(buys).toEqual([]);
  });

  it('keeps wishlist and Renaissance permissions distinct and stops at the selected rarity target', async () => {
    const { runMarketWatchTick, data, offers, buys } = await setup({
      renaissanceFocusEnabled: true, renaissanceTargetRarities: ['C'], autoBuyMissingEnabled: false
    });
    data.kmDashboard.renaissance = { byRarity: { C: { remainingForTarget: 0 }, U: { remainingForTarget: 8 } } };
    offers[1].character.rarity = 'U';
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 1 });
    expect(buys).toEqual(['/market/listings/listing-1/buy']);
    expect(mocks.journal).toHaveBeenCalledWith('buy', expect.any(String), expect.objectContaining({ mode: 'wishlist' }));
  });

  it('respects manual deselection of E after migration of legacy defaults, including for batch buys', async () => {
    const migrated = normalizeSettings({ renaissanceFocusEnabled: true, renaissanceTargetRarities: ['C', 'U', 'R'] });
    expect(migrated.renaissanceTargetRarities).toEqual(['C', 'U', 'R', 'E']);
    const edited = mergeSettings(migrated, { renaissanceTargetRarities: ['C', 'U', 'R'] });
    const { runMarketWatchTick, executeBatchMissingBuy, offers, buys, state } = await setup(edited, []);
    expect(state.currentSettings.renaissanceTargetRarities).toEqual(['C', 'U', 'R']);
    for (const offer of offers) offer.character.rarity = 'E';
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 0 });
    expect(await executeBatchMissingBuy({ rarity: 'RENAISSANCE', maxUnitPrice: 10, qty: 1 })).toMatchObject({ boughtCount: 0 });
    expect(buys).toEqual([]);
  });

  it('does not spend through the reserve if a purchase returns a stale or malformed wallet', async () => {
    const { runMarketWatchTick, responses, buys } = await setup({ autoBuyMinChakraReserve: 995 }, [wish(1), wish(2)]);
    responses.buy = async () => ({ user: { chakra: 'invalid' } });
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 1 });
    expect(buys).toEqual(['/market/listings/listing-1/buy']);
  });

  it.each([
    { status: 'sold' }, { id: 'different' }, { character: { id: 9 } }, { type: 'auction', buyoutPrice: 1 },
    { price: 4 }, { isMine: true }, { isSisterAccount: true }, { endsAt: 'bad-date' }, { endsAt: '2000-01-01T00:00:00Z' }
  ])('applies the same fresh listing checks to all purchase reasons with %j', async (override) => {
    const { runMarketWatchTick, responses, buys } = await setup({ autoBuyMissingEnabled: true, renaissanceFocusEnabled: true });
    responses.fresh = async item => ({ ...item, ...override });
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 0 });
    expect(buys).toEqual([]);
  });

  it.each(['masterEnabled', 'wishlistAutoBuyEnabled'] as const)('stops if %s is turned off during the listing read', async key => {
    const { state, runMarketWatchTick, responses, buys, chrome } = await setup();
    expect(state.abortWhenMasterOff).toBe(false);
    responses.fresh = async item => {
      state.currentSettings = { ...state.currentSettings, [key]: false };
      return item;
    };
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 0 });
    expect(buys).toEqual([]);
    expect(chrome.storage.onChanged.listeners.size).toBe(0);
  });

  it('invalidates the active scan when an item is removed during its final check', async () => {
    const { runMarketWatchTick, responses, chrome, buys } = await setup();
    responses.fresh = async item => {
      await chrome.storage.local.set({ kmWishlist: [] });
      return item;
    };
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 0 });
    expect(buys).toEqual([]);
  });

  it('records an already-sent purchase but stops after pause even if the player immediately resumes', async () => {
    const { runMarketWatchTick, responses, chrome, state, buys, data } = await setup({}, [wish(1), wish(2)]);
    responses.buy = async () => {
      await chrome.storage.local.set({ settings: { ...state.currentSettings, masterEnabled: false } });
      await chrome.storage.local.set({ settings: state.currentSettings });
      return { user: { chakra: 997 } };
    };
    expect(await runMarketWatchTick()).toMatchObject({ ok: true, boughtCount: 1 });
    expect(buys).toEqual(['/market/listings/listing-1/buy']);
    expect(data.kmDashboard.me.chakra).toBe(997);
    expect(data.kmDashboard.marketWatch.active).toBe(false);
  });

  it.each([
    [{ id: 2, qty: 1 }, { id: '2', quantity: 0 }],
    [{ characterId: 1, count: false }],
    [{ characterId: 1, qty: 0, quantity: 2 }]
  ])('stops before buying if the lean collection is ambiguous (%j)', async (...rows) => {
    const { responses, runMarketWatchTick, buys } = await setup();
    responses.collection = () => rows;
    expect(await runMarketWatchTick()).toMatchObject({ ok: false });
    expect(buys).toEqual([]);
  });

  it('does not use a previous account or a stale balance as permission to spend', async () => {
    const { runMarketWatchTick, responses, buys } = await setup();
    responses.profile = () => ({ id: 'another-account', chakra: 900 });
    await runMarketWatchTick();
    responses.profile = () => ({ id: 'fixture' });
    await runMarketWatchTick();
    expect(buys).toEqual([]);
  });

  it('does not substitute an unselected listing when a previewed offer is gone', async () => {
    const { executeBatchMissingBuy, buys } = await setup();
    const result = await executeBatchMissingBuy({ rarity: 'C', maxUnitPrice: 5, qty: 2, listingIds: ['listing-2', 'gone'] });
    expect(result.boughtCount).toBe(1);
    expect(buys).toEqual(['/market/listings/listing-2/buy']);
  });

  it('honors the batch reserve by default and stops after a pause during a confirmed purchase', async () => {
    const { executeBatchMissingBuy, state, chrome, responses, buys } = await setup({ autoBuyMinChakraReserve: 999 });
    const req = { rarity: 'C' as const, maxUnitPrice: 5, qty: 2 };
    expect(await executeBatchMissingBuy(req)).toMatchObject({ boughtCount: 0 });
    responses.buy = async () => {
      await chrome.storage.local.set({ settings: { ...state.currentSettings, masterEnabled: false } });
      await chrome.storage.local.set({ settings: state.currentSettings });
      return { user: { chakra: 997 } };
    };
    expect(await executeBatchMissingBuy({ ...req, ignoreReserve: true })).toMatchObject({ boughtCount: 1 });
    expect(buys).toEqual(['/market/listings/listing-1/buy']);
    expect(chrome.storage.onChanged.listeners.size).toBe(0);
  });

  it('never treats an empty batch selection or malformed spending cap as unrestricted', async () => {
    const { executeBatchMissingBuy, buys } = await setup();
    const req = { rarity: 'C' as const, maxUnitPrice: 5, qty: 2 };
    expect(await executeBatchMissingBuy({ ...req, listingIds: [] })).toMatchObject({ boughtCount: 0 });
    expect(await executeBatchMissingBuy({ ...req, characterIds: [] })).toMatchObject({ boughtCount: 0 });
    await expect(executeBatchMissingBuy({ ...req, maxTotalBudget: -1 })).rejects.toThrow('budget');
    expect(buys).toEqual([]);
  });
});
