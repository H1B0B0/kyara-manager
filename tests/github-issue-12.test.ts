import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockChrome } from './chrome';
import { evaluateDuplicate } from '../src/lib/analytics/duplicates';
import { normalizeSettings } from '../src/types/settings';

const mocks = vi.hoisted(() => ({ api: vi.fn(), journal: vi.fn(), metric: vi.fn() }));
vi.mock('../src/content/api', () => ({ kyaraApi: mocks.api }));
vi.mock('../src/content/journal', () => ({ appendJournal: mocks.journal, recordCumulativeMetric: mocks.metric }));

const settings = normalizeSettings({
  autoRecycleEnabled: true,
  autoRecycleRarities: ['U'],
  autoRecycleMaxNetByRarity: { U: 2 },
  autoSellTurboLiquidity: true,
  autoSellTurboMaxNetProfit: 2,
  autoSellRecycleExpired: false
});

function evaluateUncommon(median: number, sales7d: number) {
  return evaluateDuplicate(
    { id: median, name: `Uncommon ${median}`, rarity: 'U' },
    { characterId: median, qty: 2 },
    { median7d: median, median30d: median, lowestFixed: median, sales7d },
    undefined,
    settings
  );
}

function mockUncommonMarket() {
  mocks.api.mockImplementation(async (path: string, options: { method?: string } = {}) => {
    if (path === '/market/listings' && options.method === 'POST') return { id: 'listed' };
    if (path.endsWith('/recycle')) return { gained: 1 };
    const median = Number(path.match(/characterId=(\d+)|\/prices\/(\d+)/)?.slice(1).find(Boolean));
    if (path.startsWith('/market/listings?')) return { items: [{ price: median }] };
    if (path.startsWith('/market/prices/')) return { median7d: median, median30d: median, sales7d: 10 };
    return [];
  });
}

describe('Issue #12 — net proceeds cap for automatic recycling', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockChrome();
  });

  it.each([
    { median: 5, net: 2, verdict: 'RECYCLER' },
    { median: 6, net: 3, verdict: 'VENDRE' },
    { median: 7, net: 4, verdict: 'VENDRE' }
  ])('uses the total net of $net for an uncommon at median $median', ({ median, net, verdict }) => {
    const card = evaluateUncommon(median, 10);
    expect(card.fees?.netProceeds).toBe(net);
    expect(card.verdict).toBe(verdict);
  });

  it('does not override the cap for a slow-moving card', () => {
    const card = evaluateUncommon(6, 1);
    expect(card.isSlowMover).toBe(true);
    expect(card.canAutoRecycle).toBe(false);
  });

  it('uses the snapshot prices when a known card cannot be probed', async () => {
    const { triageDuplicatesLive } = await import('../src/content/automation/market-triage');
    const { buildCardLedger } = await import('../src/content/safety');
    const card = evaluateUncommon(7, 10);
    const book = buildCardLedger([{ characterId: 7, qty: 2 }], [], []);
    const [triaged] = await triageDuplicatesLive([card], book, settings, 0);
    expect(triaged.fees.netProceeds).toBe(4);
    expect(triaged.canAutoRecycle).toBe(false);
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it('recycles the card at net 2 and sells the cards at net 3 and 4 when slots are free', async () => {
    mockUncommonMarket();
    const { state } = await import('../src/content/state');
    state.currentSettings = settings;
    const { buildCardLedger } = await import('../src/content/safety');
    const { executeAutoSell } = await import('../src/content/automation/auto-sell');
    const duplicates = [
      evaluateUncommon(5, 10),
      evaluateUncommon(6, 10),
      evaluateUncommon(7, 10)
    ];
    const book = buildCardLedger([5, 6, 7].map((characterId) => ({ characterId, qty: 2 })), [], []);

    const result = await executeAutoSell({ duplicates }, book);

    expect(result).toMatchObject({ recycledCopies: 1, listedCount: 2, slotsAvailable: 8 });
    const recycleCalls = mocks.api.mock.calls.filter(([path]) => path.endsWith('/recycle'));
    expect(recycleCalls.map(([path]) => path)).toEqual(['/me/collection/5/recycle']);
    expect(mocks.journal).toHaveBeenCalledWith(
      'recycle',
      expect.stringContaining('4 ◆ (2 ◆ nets) · Seuil de recyclage 2 ◆ nets')
    );
  });

  it('keeps a card above the cap even with recycle-after-stagnation enabled', async () => {
    mockUncommonMarket();
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...settings, autoSellRecycleExpired: true };
    const { buildCardLedger } = await import('../src/content/safety');
    const { saveRepriceHints } = await import('../src/content/automation/reprice');
    const { executeAutoSell } = await import('../src/content/automation/auto-sell');
    const card = evaluateUncommon(7, 10);
    const book = buildCardLedger([{ characterId: 7, qty: 2 }], [], []);
    await saveRepriceHints(new Map([[7, { ceiling: 2, steps: 1, at: Date.now() }]]));

    const result = await executeAutoSell({ duplicates: [card] }, book);

    expect(result.recycledCopies).toBe(0);
    expect(mocks.api.mock.calls.some(([path]) => path.endsWith('/recycle'))).toBe(false);
  });
});
