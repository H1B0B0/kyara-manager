import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockChrome } from './chrome';
import { evaluateDuplicate } from '../src/lib/analytics/duplicates';
import { computeNetProceeds } from '../src/lib/analytics/fees';
import { DEFAULT_RECYCLE_VALUES } from '../src/lib/analytics/constants';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/types/settings';
import { buildSettingsBackup, parseSettingsBackup } from '../src/sidepanel/components/tabs/SettingsTab';

const mocks = vi.hoisted(() => ({ api: vi.fn(), journal: vi.fn(), metric: vi.fn() }));
vi.mock('../src/content/api', () => ({ kyaraApi: mocks.api }));
vi.mock('../src/content/snapshot', () => ({
  refreshDashboardSnapshot: vi.fn(),
  extractActiveListings: (market: any) => market.listings.filter((l: any) => l.status === 'active')
}));
vi.mock('../src/content/journal', () => ({ appendJournal: mocks.journal, recordCumulativeMetric: mocks.metric }));

describe('GitHub Issue #8 — Smart Auto-Recycle per-rarity net threshold', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockChrome();
  });

  it('normalizes autoRecycleMaxNetByRarity (keeps C/U/R/E > 0, drops 0/negative/NaN/empty and L/M)', () => {
    expect(normalizeSettings({}).autoRecycleMaxNetByRarity).toEqual({});

    const normalized = normalizeSettings({
      autoRecycleMaxNetByRarity: {
        C: 3,
        U: 3.4,
        R: 5,
        E: 0,
        L: 25,
        M: 100
      } as any
    });
    expect(normalized.autoRecycleMaxNetByRarity).toEqual({ C: 3, U: 3, R: 5 });

    const dirty = normalizeSettings({
      autoRecycleMaxNetByRarity: {
        C: -4,
        U: Number.NaN,
        R: '' as any,
        E: 99999
      } as any
    });
    expect(dirty.autoRecycleMaxNetByRarity).toEqual({ E: 5000 });
  });

  it('recycles Rares priced <= 7 (net <= 5) and sells >= 8 (net >= 6) in patient/adaptive modes', () => {
    expect(computeNetProceeds(7)).toBe(5);
    expect(computeNetProceeds(8)).toBe(6);

    const baseSettings = normalizeSettings({
      autoRecycleEnabled: true,
      autoRecycleRarities: ['C', 'U', 'R'],
      autoRecycleMaxNetByRarity: { C: 3, U: 3, R: 5 },
      autoSellTurboLiquidity: false,
      speculateHoldSurging: true
    });

    for (const mode of ['patient', 'adaptive', 'fast', 'normal'] as const) {
      const settings = { ...baseSettings, autoSellMode: mode };

      const rare7 = evaluateDuplicate(
        { id: 801, name: 'Rare 7', rarity: 'R' },
        { characterId: 801, qty: 2, locked: 0 },
        { median7d: 7, lowestFixed: 7, sales7d: 10 },
        DEFAULT_RECYCLE_VALUES,
        settings
      );
      expect(rare7.verdict).toBe('RECYCLER');
      expect(rare7.canAutoRecycle).toBe(true);
      expect(rare7.canAutoSell).toBe(false);

      const rare8 = evaluateDuplicate(
        { id: 802, name: 'Rare 8', rarity: 'R' },
        { characterId: 802, qty: 2, locked: 0 },
        { median7d: 8, lowestFixed: 8, sales7d: 10 },
        DEFAULT_RECYCLE_VALUES,
        settings
      );
      expect(rare8.verdict).toBe('VENDRE');
      expect(rare8.canAutoSell).toBe(true);
      expect(rare8.canAutoRecycle).toBe(false);
    }
  });

  it('recycles Commons at 5 (net 3 <= 3) and sells at 6 (net 4 > 3) in patient mode, even if surging', () => {
    const settings = normalizeSettings({
      autoRecycleEnabled: true,
      autoRecycleRarities: ['C', 'U', 'R'],
      autoRecycleMaxNetByRarity: { C: 3, R: 5 },
      autoSellMode: 'patient',
      autoSellTurboLiquidity: false,
      speculateHoldSurging: true
    });

    const common5 = evaluateDuplicate(
      { id: 803, name: 'Common 5', rarity: 'C' },
      { characterId: 803, qty: 3, locked: 0 },
      { median7d: 5, lowestFixed: 5, sales7d: 15 },
      DEFAULT_RECYCLE_VALUES,
      settings
    );
    expect(common5.verdict).toBe('RECYCLER');
    expect(common5.canAutoRecycle).toBe(true);

    const common6 = evaluateDuplicate(
      { id: 804, name: 'Common 6', rarity: 'C' },
      { characterId: 804, qty: 3, locked: 0 },
      { median7d: 6, lowestFixed: 6, sales7d: 15 },
      DEFAULT_RECYCLE_VALUES,
      settings
    );
    expect(common6.verdict).toBe('VENDRE');
    expect(common6.canAutoSell).toBe(true);

    const surgingRare7 = evaluateDuplicate(
      { id: 805, name: 'Surging Rare', rarity: 'R' },
      { characterId: 805, qty: 2, locked: 0 },
      { median7d: 7, median30d: 4, lowestFixed: 7, sales7d: 12 },
      DEFAULT_RECYCLE_VALUES,
      settings
    );
    expect(surgingRare7.isSurging).toBe(true);
    expect(surgingRare7.verdict).toBe('RECYCLER');
    expect(surgingRare7.canAutoRecycle).toBe(true);
  });

  it('honors pinned protection, unchecked rarities, and keeps default empty thresholds unchanged', () => {
    const settings = normalizeSettings({
      autoRecycleEnabled: true,
      autoRecycleRarities: ['C', 'U', 'R'], // E is excluded
      autoRecycleMaxNetByRarity: { C: 3, R: 5, E: 10 },
      autoSellMode: 'patient',
      autoSellTurboLiquidity: false
    });

    const pinnedRare7 = evaluateDuplicate(
      { id: 806, name: 'Pinned Rare', rarity: 'R' },
      { characterId: 806, qty: 3, locked: 0 },
      { median7d: 7, lowestFixed: 7, sales7d: 10 },
      DEFAULT_RECYCLE_VALUES,
      settings,
      0,
      new Set([806])
    );
    expect(pinnedRare7.verdict).toBe('PROTÉGÉ');
    expect(pinnedRare7.canAutoRecycle).toBe(false);

    const uncheckedEpic = evaluateDuplicate(
      { id: 807, name: 'Unchecked Epic', rarity: 'E' },
      { characterId: 807, qty: 2, locked: 0 },
      { median7d: 10, lowestFixed: 10, sales7d: 10 },
      DEFAULT_RECYCLE_VALUES,
      settings
    );
    expect(uncheckedEpic.verdict).toBe('VENDRE');
    expect(uncheckedEpic.canAutoRecycle).toBe(false);

    const defaultPatientRare7 = evaluateDuplicate(
      { id: 808, name: 'Default Rare 7', rarity: 'R' },
      { characterId: 808, qty: 2, locked: 0 },
      { median7d: 7, lowestFixed: 7, sales7d: 10 },
      DEFAULT_RECYCLE_VALUES,
      { ...DEFAULT_SETTINGS, autoSellMode: 'patient', autoSellTurboLiquidity: false, autoSellMinNetOverRecycle: 2 }
    );
    expect(defaultPatientRare7.verdict).toBe('VENDRE');
    expect(defaultPatientRare7.canAutoSell).toBe(true);
  });

  it('recycles cards crossing custom threshold during executeAutoSell even in patient mode without turbo', async () => {
    mocks.api.mockImplementation(async (path: string, options: any = {}) => {
      if (options.method === 'POST' && path.includes('/recycle')) return { gained: 3 };
      if (options.method === 'POST' && path === '/market/listings') return { id: 'listed-1' };
      if (path.startsWith('/market/prices')) return { median7d: 7, median30d: 7, sales7d: 10 };
      if (path.startsWith('/market/listings?')) return { items: [{ price: 7 }, { price: 8 }] };
      return [];
    });

    const { state } = await import('../src/content/state');
    state.currentSettings = normalizeSettings({
      autoRecycleEnabled: true,
      autoRecycleRarities: ['C', 'U', 'R'],
      autoRecycleMaxNetByRarity: { R: 5 },
      autoSellMode: 'patient',
      autoSellTurboLiquidity: false
    });
    const { buildCardLedger } = await import('../src/content/safety');
    const { executeAutoSell } = await import('../src/content/automation/auto-sell');

    const res = await executeAutoSell(
      {
        duplicates: [
          {
            characterId: 809,
            name: 'Rare Stale -> Live 7',
            series: 'S',
            rarity: 'R',
            owned: 3,
            spare: 2,
            canAutoSell: true,
            canAutoRecycle: false,
            referenceMedian: 12,
            sales7d: 10,
            recycleValue: 3,
            fees: { netProceeds: 10 },
            saleProb: { p12h: 50 },
            sellProfile: { turbo: false }
          }
        ]
      },
      buildCardLedger([{ characterId: 809, qty: 3, locked: 0 }], [], [])
    );

    expect(res.recycledCopies).toBe(2);
    expect(res.listedCount).toBe(0);
    expect(mocks.api).toHaveBeenCalledWith('/me/collection/809/recycle', expect.objectContaining({ method: 'POST', body: { qty: 2 } }));
  });

  it('keeps threshold matches out of auto-sell when recycling fails, without blocking other sales', async () => {
    mocks.api.mockImplementation(async (path: string, options: any = {}) => {
      if (path === '/me/collection/810/recycle') throw new Error('Try again later');
      if (options.method === 'POST' && path === '/market/listings') return { id: 'listed-811' };
      if (path.startsWith('/market/prices/')) {
        const price = path.endsWith('/810') ? 7 : 20;
        return { median7d: price, median30d: price, sales7d: 10 };
      }
      return [];
    });

    const { state } = await import('../src/content/state');
    state.currentSettings = normalizeSettings({
      autoRecycleEnabled: true,
      autoRecycleMaxNetByRarity: { R: 5 },
      autoSellMode: 'patient',
      autoSellTurboLiquidity: false
    });
    const { buildCardLedger } = await import('../src/content/safety');
    const { executeAutoRecycle } = await import('../src/content/automation/auto-recycle');
    const { executeAutoSell } = await import('../src/content/automation/auto-sell');
    const entries = [810, 811].map((characterId) => ({ characterId, qty: 3 }));
    const duplicates = entries.map((entry) => evaluateDuplicate(
      { id: entry.characterId, rarity: 'R' }, entry, { median7d: 20, sales7d: 10 },
      DEFAULT_RECYCLE_VALUES, state.currentSettings,
    ));
    const dashboard = { duplicates };
    const ledger = buildCardLedger(entries, [], []);
    const protectedFromSale = new Set<number>();

    expect((await executeAutoRecycle(dashboard, ledger, protectedFromSale)).recycledCopies).toBe(0);
    expect(protectedFromSale).toEqual(new Set([810]));
    expect(ledger.get(810).recyclable).toBe(2);

    await executeAutoSell(dashboard, ledger, { protectedFromSale });
    const listings = mocks.api.mock.calls.filter(([path, options]) => path === '/market/listings' && options?.method === 'POST');
    expect(listings.map(([, options]) => options.body.characterId)).toEqual([811]);
    expect(mocks.api.mock.calls.filter(([path]) => path === '/market/prices/810')).toHaveLength(1);
  });

  it('keeps the threshold inactive when Smart Auto-Recycle is disabled', () => {
    const settings = normalizeSettings({
      autoRecycleEnabled: false,
      autoRecycleMaxNetByRarity: { R: 5 },
      autoSellMode: 'patient'
    });
    const card = evaluateDuplicate(
      { id: 812, rarity: 'R' }, { characterId: 812, qty: 3 }, { median7d: 7, sales7d: 10 },
      DEFAULT_RECYCLE_VALUES, settings,
    );
    expect(card.matchesAutoRecycleThreshold).toBe(false);
    expect(card.canAutoSell).toBe(true);
  });

  it('preserves autoRecycleMaxNetByRarity across JSON backup export/import', () => {
    const custom = normalizeSettings({ autoRecycleMaxNetByRarity: { C: 3, U: 3, R: 5 } });
    const backup = buildSettingsBackup(custom);
    const parsed = parseSettingsBackup(JSON.parse(JSON.stringify(backup)));
    expect(parsed.settings.autoRecycleMaxNetByRarity).toEqual({ C: 3, U: 3, R: 5 });
  });
});
