import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockChrome } from './chrome';
import { evaluateBoosterPack, rankBoostersForCollection } from '../src/lib/analytics/boosters';
import { DEFAULT_SETTINGS } from '../src/types/settings';

const mocks = vi.hoisted(() => ({ api: vi.fn(), navigate: vi.fn(), refresh: vi.fn(), wait: vi.fn() }));
vi.mock('../src/content/api', () => ({ kyaraApi: mocks.api }));
vi.mock('../src/content/journal', () => ({
  appendJournal: vi.fn(), recordCumulativeMetric: vi.fn(), recordBestPulls: vi.fn()
}));
vi.mock('../src/content/hud', () => ({ setHudStatusText: vi.fn() }));
vi.mock('../src/content/snapshot', () => ({ refreshDashboardSnapshot: mocks.refresh }));
vi.mock('../src/content/utils', () => ({ sleep: vi.fn(), newRequestId: () => 'issue-17', notifyDesktop: vi.fn() }));
vi.mock('../src/content/operations', () => ({
  isMiniGameRoute: () => false,
  runSpaPilotTask: (_owner: string, task: () => Promise<unknown>) => task()
}));
vi.mock('../src/content/automation/spa-navigator', () => ({
  navigateSpaTo: mocks.navigate, waitForElement: mocks.wait
}));

const dailyDefinition = {
  id: 'daily', name: 'Pack du jour', usesFreePacks: false,
  chakraPrice: 0, grantOnly: false, limit: { perDay: 1 }
};
const dailyState = { limits: { daily: { left: 1 } } };
// Reproduce a cached dashboard produced while automatic opening was still allowed.
const cachedDaily = {
  packId: 'daily', name: 'Pack du jour', canOpenNow: true,
  usesFreePacks: false, openableFreeCount: 1, autoOpenableFreeCount: 1
};
const dailyDashboard = () => ({
  me: { freePacks: 0 },
  boosters: { all: [cachedDaily], recommendedNew: cachedDaily }
});

describe('GitHub issue #17 — preserve the daily pack when reserve use is off', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockChrome();
    mocks.api.mockResolvedValue({ cards: [{ id: 1, rarity: 'C', isNew: true }] });
    mocks.navigate.mockResolvedValue(false);
    mocks.wait.mockResolvedValue(null);
    mocks.refresh.mockResolvedValue({ me: { freePacks: 0 }, boosters: { all: [], recommendedNew: null } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['default settings', {}],
    ['reserve use disabled', { autoOpenUseBonusPacks: false }],
    ['daily opening disabled', { autoOpenUseBonusPacks: true, autoOpenDailyPack: false }]
  ] as const)('keeps the daily pack manually available with %s', (_label, settings) => {
    const evaluated = evaluateBoosterPack(
      dailyDefinition, [], new Map(), new Set(), {}, {},
      { freePacks: 0, bonusPacks: 0, grants: {} }, dailyState, settings
    );
    expect(evaluated.canOpenNow).toBe(true);
    expect(evaluated.openableFreeCount).toBe(1);
    expect(evaluated.autoOpenableFreeCount).toBe(0);
  });

  it.each([false, true])('does not navigate or send an opening request (backgroundOnly=%s)', async (backgroundOnly) => {
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: false };
    const { executeAutoOpenBoosters } = await import('../src/content/automation/live-opening');

    expect((await executeAutoOpenBoosters(dailyDashboard(), { backgroundOnly })).openedCount).toBe(0);
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it.each(['custom', 'recommended_ev', 'golden', 'pity', 'renaissance'])('does not bypass reserve protection through the %s strategy', async (mode) => {
    const { state } = await import('../src/content/state');
    state.currentSettings = {
      ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: false,
      autoOpenMode: mode, autoOpenCustomPackId: 'daily',
      renaissanceFocusEnabled: mode === 'renaissance'
    };
    const { executeAutoOpenBoosters } = await import('../src/content/automation/live-opening');
    const dashboard = dailyDashboard();
    Object.assign(dashboard.boosters, {
      recommendedEv: cachedDaily, recommendedGolden: cachedDaily,
      recommendedPity: cachedDaily, recommendedRenaissance: cachedDaily,
      isGoldenNext: mode === 'golden', isPityNear: mode === 'pity'
    });

    expect((await executeAutoOpenBoosters(dashboard, { backgroundOnly: true })).openedCount).toBe(0);
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('still respects the separate daily switch when reserve use is enabled', async () => {
    const { state } = await import('../src/content/state');
    state.currentSettings = {
      ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: true, autoOpenDailyPack: false,
      autoOpenMode: 'custom', autoOpenCustomPackId: 'daily'
    };
    const { executeAutoOpenBoosters } = await import('../src/content/automation/live-opening');

    expect((await executeAutoOpenBoosters(dailyDashboard(), { backgroundOnly: true })).openedCount).toBe(0);
    expect(mocks.api).not.toHaveBeenCalled();
  });

  it('opens the daily pack once when reserve use and daily opening are enabled', async () => {
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: true, autoOpenDailyPack: true };
    const { executeAutoOpenBoosters } = await import('../src/content/automation/live-opening');
    expect(evaluateBoosterPack(
      dailyDefinition, [], new Map(), new Set(), {}, {}, { freePacks: 0 }, dailyState, state.currentSettings
    ).autoOpenableFreeCount).toBe(1);

    expect((await executeAutoOpenBoosters(dailyDashboard(), { backgroundOnly: true })).openedCount).toBe(1);
    expect(mocks.api).toHaveBeenCalledTimes(1);
    expect(mocks.api).toHaveBeenCalledWith('/packs/daily/open', expect.objectContaining({ body: { maxChakra: 0 } }));
  });

  it('keeps explicit manual daily opening available when reserve use is off', async () => {
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: false, autoOpenDailyPack: false };
    const { pilotLiveBoosterOpening } = await import('../src/content/automation/live-opening');

    expect((await pilotLiveBoosterOpening('daily', 'Pack du jour', 1)).openedCount).toBe(1);
    expect(mocks.api).toHaveBeenCalledWith('/packs/daily/open', expect.objectContaining({ body: { maxChakra: 0 } }));
  });

  it('stops a second pack after a pause while retaining the confirmed daily reward', async () => {
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...DEFAULT_SETTINGS, masterEnabled: true, autoOpenUseBonusPacks: true, autoOpenDailyPack: true };
    const { executeAutoOpenBoosters } = await import('../src/content/automation/live-opening');
    const regular = { ...cachedDaily, packId: 'standard', usesFreePacks: true };
    mocks.refresh.mockImplementationOnce(async () => {
      state.currentSettings.masterEnabled = false;
      return { me: { freePacks: 1 }, boosters: { all: [regular], recommendedNew: regular } };
    });
    const result = await executeAutoOpenBoosters(dailyDashboard(), {
      backgroundOnly: true, canContinue: () => state.currentSettings.masterEnabled
    });
    expect(result.openedCount).toBe(1);
    expect(mocks.api).toHaveBeenCalledTimes(1);
    expect(mocks.api.mock.calls[0][1].canWrite()).toBe(false);
  });

  it('cancels the API fallback when reserve use is disabled during live navigation', async () => {
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: true };
    mocks.navigate.mockImplementation(async () => {
      state.currentSettings.autoOpenUseBonusPacks = false;
      return false;
    });
    const { executeAutoOpenBoosters } = await import('../src/content/automation/live-opening');

    expect((await executeAutoOpenBoosters(dailyDashboard())).openedCount).toBe(0);
    expect(mocks.navigate).toHaveBeenCalledWith('/ouvrir/daily', expect.anything());
    expect(mocks.api).not.toHaveBeenCalled();
    expect(state.isLiveOpening).toBe(false);
  });

  it('does not click the live opening button when reserve use is disabled while waiting for it', async () => {
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: true };
    const openButton = {
      innerText: 'Ouvrir gratuit', innerHTML: 'Gratuit', disabled: false,
      offsetWidth: 100, offsetHeight: 40, classList: { contains: () => false }, click: vi.fn()
    };
    vi.stubGlobal('KeyboardEvent', class {});
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      querySelector: () => null,
      querySelectorAll: (selector: string) => selector.startsWith('button.btn.btn-open') ? [openButton] : []
    });
    mocks.navigate.mockResolvedValue(true);
    mocks.wait.mockImplementationOnce(async () => {
      state.currentSettings.autoOpenUseBonusPacks = false;
      return openButton;
    });
    const { executeAutoOpenBoosters } = await import('../src/content/automation/live-opening');

    expect((await executeAutoOpenBoosters(dailyDashboard())).openedCount).toBe(0);
    expect(mocks.wait).toHaveBeenCalledWith('.multi, button.btn.btn-open, button.btn-open, button.btn', expect.anything());
    expect(openButton.click).not.toHaveBeenCalled();
    expect(mocks.api).not.toHaveBeenCalled();
    expect(state.isLiveOpening).toBe(false);
  });

  it('continues opening regular free packs while preserving the daily pack, bonus packs and the free-pack reserve', async () => {
    const { state } = await import('../src/content/state');
    state.currentSettings = { ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: false, autoBoosterReserveFree: 2 };
    const me = { freePacks: 5, freePacksMax: 10, bonusPacks: 7, grants: {} };
    const boosters = rankBoostersForCollection(
      [dailyDefinition, { id: 'standard', name: 'Standard', usesFreePacks: true }],
      {}, new Map(), new Set(), {}, {}, me, dailyState, state.currentSettings
    );
    expect(boosters.all[0].packId).toBe('standard');
    mocks.api.mockResolvedValue({ results: Array.from({ length: 3 }, () => ({ cards: [] })) });
    const { executeAutoOpenBoosters } = await import('../src/content/automation/live-opening');

    expect((await executeAutoOpenBoosters({ me, boosters }, { backgroundOnly: true })).openedCount).toBe(3);
    expect(mocks.api).toHaveBeenCalledTimes(1);
    expect(mocks.api).toHaveBeenCalledWith('/packs/standard/open-many', expect.objectContaining({ body: { count: 3, maxChakra: 0 } }));
  });
});
