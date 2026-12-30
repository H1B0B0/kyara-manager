import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockChrome } from './chrome';
import { evaluateBoosterPack } from '../src/lib/analytics/boosters';
import { BOOSTER_FRESHNESS_MS, planBoosterOpening } from '../src/lib/booster-selection';
import { PLAYSTYLE_PRESETS } from '../src/lib/presets';
import { DEFAULT_SETTINGS, mergeSettings, normalizeSettings } from '../src/types/settings';
import { state, loadSettings } from '../src/content/state';
import { executeAutoOpenBoosters } from '../src/content/automation/live-opening';

const mocks = vi.hoisted(() => ({ api: vi.fn(), navigate: vi.fn(), refresh: vi.fn() }));
vi.mock('../src/content/api', () => ({ kyaraApi: mocks.api }));
vi.mock('../src/content/journal', () => ({
  appendJournal: vi.fn(), recordCumulativeMetric: vi.fn(), recordBestPulls: vi.fn()
}));
vi.mock('../src/content/hud', () => ({ setHudStatusText: vi.fn() }));
vi.mock('../src/content/snapshot', () => ({ refreshDashboardSnapshot: mocks.refresh }));
vi.mock('../src/content/utils', () => ({ sleep: vi.fn(), newRequestId: () => 'fixture', notifyDesktop: vi.fn() }));
vi.mock('../src/content/operations', () => ({
  isMiniGameRoute: () => false, runSpaPilotTask: (_owner: string, task: () => Promise<unknown>) => task()
}));
vi.mock('../src/content/automation/spa-navigator', () => ({ navigateSpaTo: mocks.navigate, waitForElement: vi.fn() }));

const strict = (id = 'event') => normalizeSettings({
  ...DEFAULT_SETTINGS, dryRun: false, masterEnabled: true, autoBoosterEnabled: true, autoOpenMode: 'custom',
  autoOpenCustomPackId: id, autoOpenDailyPack: true, autoOpenUseBonusPacks: true,
  autoOpenPitySniper: true, autoOpenGoldenSniper: false
});
function fixture(pity = 239, quota = 10) {
  const me = { id: 'a', pity, goldenIn: 4, freePacks: 10, freePacksMax: 10, bonusPacks: 0, chakra: 0 };
  const make = (id: string, name: string) => evaluateBoosterPack(
    { id, name, usesFreePacks: id !== 'daily', chakraPrice: id === 'daily' ? 0 : 225,
      limit: { perDay: 10 }, goldenEligible: id !== 'daily' }, [], new Map(), new Set(), {}, {}, me,
    { limits: { [id]: { left: id === 'event' ? quota : 1 } } }, strict()
  );
  const event = make('event', 'Cyberpunk');
  const other = make('other', 'Shōnen Mix');
  const daily = make('daily', 'Daily');
  return { authenticated: true, me, updatedAt: Date.now(), boosters: {
    observedAt: Date.now(), accountId: me.id, pityKnown: true, goldenKnown: true,
    all: [other, event, daily], recommendedEv: event, recommendedNew: other, recommendedGolden: other,
    recommendedPity: other, isGoldenNext: false, isPityNear: pity >= 240
  } };
}

describe('strict booster / #28', () => {
  beforeEach(() => {
    mockChrome();
    vi.resetAllMocks();
    Object.assign(state, { currentSettings: strict(), boosterObservedAt: 0, boosterRevision: 0, settingsRevision: 0,
      disposed: false, updatePending: false, isLiveOpening: false, lastManualPullAt: 0 });
    mocks.api.mockImplementation(async (_path, opts) => {
      if (!opts.canWrite()) throw Error('cancelled');
      return opts.body.count ? { results: Array.from({ length: opts.body.count }, () => ({ cards: [] })) } : { cards: [] };
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it.each([[239, 10], [248, 1], [249, 0]])('does not spend the protected draw at %i', async (pity, count) => {
    const dashboard = fixture(pity);
    const result = await executeAutoOpenBoosters(dashboard);
    expect(result.openedCount).toBe(count);
    expect(result.targetPack.packId).toBe('event');
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.api).toHaveBeenCalledTimes(count ? 1 : 0);
    if (!count) expect(result.waitReason).toBe('pity');
    else expect(mocks.api).toHaveBeenCalledWith(
      count === 1 ? '/packs/event/open' : '/packs/event/open-many',
      expect.objectContaining({ body: count === 1 ? { maxChakra: 0 } : { count, maxChakra: 0 } })
    );
  });

  it('only spends the protected draw on the authorized exact target', async () => {
    const dashboard = fixture(249);
    dashboard.boosters.recommendedPity = dashboard.boosters.recommendedEv;
    expect((await executeAutoOpenBoosters(dashboard)).openedCount).toBe(1);
    expect(mocks.api.mock.calls.map(c => c[0])).toEqual(['/packs/event/open']);
  });

  it('caps at quota, keeps reserved stock and stops before a different golden target', async () => {
    const d = fixture(239, 4);
    state.currentSettings.autoBoosterReserveFree = 7;
    expect(planBoosterOpening(d, state.currentSettings).count).toBe(3);
    state.currentSettings.autoOpenGoldenSniper = true;
    d.me.goldenIn = 1;
    expect(planBoosterOpening(d, state.currentSettings).reason).toBe('golden');
    d.me.goldenIn = 3;
    expect((await executeAutoOpenBoosters(d)).openedCount).toBe(2);
    expect(mocks.api.mock.calls[0][1].body).toEqual({ count: 2, maxChakra: 0 });
  });

  it('does not use a configured daily maximum as an observed quota or a default price as a known cost', () => {
    const d = fixture();
    const evaluate = (pack: object, limits: object) => evaluateBoosterPack(
      { id: 'event', ...pack }, [], new Map(), new Set(), {}, {}, d.me, { limits }, strict()
    );
    expect(evaluate({ usesFreePacks: true, limit: { perDay: 4 } }, {}).quotaKnown).toBe(false);
    expect(evaluate({ usesFreePacks: true }, { event: { left: -1 } }).quotaKnown).toBe(false);
    expect(evaluate({ usesFreePacks: true }, { event: { left: '3' } }).quotaKnown).toBe(false);
    expect(evaluate({ chakraPrice: null }, {}).costKnown).toBe(false);
    expect(evaluate({ usesFreePacks: true }, {}).costKnown).toBe(false);
    expect(evaluate({ grantOnly: true }, {}).costKnown).toBe(false);
    expect(evaluate({ usesFreePacks: 'false', price: 225 }, {}).costKnown).toBe(false);
    expect(evaluate({ price: '0' }, {}).costKnown).toBe(false);
    expect(evaluate({ price: 0 }, {}).quotaKnown).toBe(true);
  });

  it.each([
    ['select', () => { state.currentSettings.autoOpenCustomPackId = ''; }],
    ['missing', (d: any) => { d.boosters.all.splice(1, 1); }],
    ['missing', (d: any) => { d.boosters.all.push(d.boosters.all[1]); }],
    ['unavailable', (d: any) => { d.boosters.all[1].dailyLeft = 0; }],
    ['unavailable', (d: any) => { d.boosters.all[1].canOpenNow = false; }],
    ['unavailable', (d: any) => { d.boosters.all[1].schedule = { start: '2021-01-01', end: '2021-01-02' }; }],
    ['quota', (d: any) => { d.boosters.all[1].quotaKnown = false; }],
    ['cost', (d: any) => { d.boosters.all[1].costKnown = false; }],
    ['counters', (d: any) => { d.boosters.pityKnown = false; }],
    ['stale', (d: any) => { d.boosters.observedAt -= BOOSTER_FRESHNESS_MS + 1; }],
    ['stale', (d: any) => { d.boosters.observedAt += 30_000; }],
    ['stale', (d: any) => { d.me.id = 'b'; }],
    ['stale', (d: any) => { delete d.boosters.observedAt; }],
    ['paused', () => { state.currentSettings.masterEnabled = false; }],
    ['paused', () => { state.currentSettings.autoBoosterEnabled = false; }],
    ['reserve', () => { state.currentSettings.autoBoosterReserveFree = 10; }]
  ] as const)('waits (%s) even with an eligible daily and alternative pack', async (reason, mutate) => {
    const d = fixture();
    mutate(d);
    expect(await executeAutoOpenBoosters(d)).toMatchObject({ openedCount: 0, waitReason: reason });
    expect(mocks.api).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('opens only an explicitly allowed Daily, exactly once', async () => {
    state.currentSettings = strict('daily');
    state.currentSettings.autoOpenDailyPack = false;
    expect((await executeAutoOpenBoosters(fixture())).waitReason).toBe('daily');
    state.currentSettings.autoOpenDailyPack = true;
    state.currentSettings.autoOpenUseBonusPacks = false;
    expect((await executeAutoOpenBoosters(fixture())).waitReason).toBe('daily');
    state.currentSettings.autoOpenUseBonusPacks = true;
    expect((await executeAutoOpenBoosters(fixture())).openedCount).toBe(1);
    expect(mocks.api.mock.calls.map(c => c[0])).toEqual(['/packs/daily/open']);
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it('retains the selection through storage A/B/A and rejects incomplete migrations', async () => {
    const a = strict();
    const b = strict('daily');
    for (const settings of [a, b, a]) {
      await chrome.storage.local.set({ settings });
      const read = await loadSettings();
      expect(planBoosterOpening(fixture(), read).target?.packId).toBe(settings.autoOpenCustomPackId);
    }
    for (const raw of [{ autoOpenMode: 'custom' }, { autoOpenMode: 'unknown', autoOpenCustomPackId: 'other' },
      { autoOpenCustomPackId: 'other' }, { autoOpenMode: 'custom', autoOpenCustomPackId: '   ' }]) {
      expect(planBoosterOpening(fixture(), normalizeSettings(raw)).reason).toBe('select');
    }
    expect(normalizeSettings({})).toMatchObject({ autoOpenMode: 'recommended_new' });
    expect(planBoosterOpening(fixture(), normalizeSettings({ ...strict('daily'), autoOpenDailyPack: undefined })).reason).toBe('daily');
    expect(normalizeSettings({ autoOpenMode: 'strict', autoOpenCustomPackId: 'event' })).toMatchObject(
      { autoOpenMode: 'custom', autoOpenCustomPackId: 'event' });
  });

  it.each(['pause', 'mode', 'profile', 'expiry', 'pull', 'A/B/A'])('rechecks %s at the queued write', async change => {
    vi.useFakeTimers();
    const d = fixture();
    mocks.api.mockImplementationOnce(async (_path, opts) => {
      if (change === 'pause') state.currentSettings.masterEnabled = false;
      if (change === 'mode') state.currentSettings.autoOpenMode = 'recommended_ev';
      if (change === 'profile') d.me.id = 'b';
      if (change === 'expiry') vi.advanceTimersByTime(BOOSTER_FRESHNESS_MS + 1);
      if (change === 'pull') state.boosterRevision++;
      if (change === 'A/B/A') state.settingsRevision += 2;
      expect(opts.canWrite()).toBe(false);
      throw new Error('cancelled');
    });
    const result = await executeAutoOpenBoosters(d);
    expect(result.waitReason).toBe(change === 'pause' ? 'paused' : 'stale');
    expect(result.openedCount).toBe(0);
    expect(mocks.api).toHaveBeenCalledTimes(1);
  });

  it.each(['timeout', 'empty', 'confirmed'])('requires a new snapshot after a %s response', async outcome => {
    const dashboard = fixture(248);
    if (outcome === 'timeout') mocks.api.mockRejectedValueOnce(new Error('timeout'));
    if (outcome === 'empty') mocks.api.mockResolvedValueOnce(null);
    const first = await executeAutoOpenBoosters(dashboard);
    if (outcome !== 'confirmed') expect(first.waitReason).toBe('unavailable');
    expect((await executeAutoOpenBoosters(dashboard)).waitReason).toBe('stale');
    expect(mocks.api).toHaveBeenCalledTimes(1);
  });

  it('never chains another target after a mode change during a Daily pull', async () => {
    state.currentSettings = strict('daily');
    mocks.api.mockImplementationOnce(async () => {
      state.currentSettings = normalizeSettings({});
      return { cards: [] };
    });
    expect((await executeAutoOpenBoosters(fixture())).openedCount).toBe(1);
    expect(mocks.api.mock.calls.map(c => c[0])).toEqual(['/packs/daily/open']);
  });

  it('stops Auto after its Daily if switched to strict while awaiting refresh', async () => {
    state.currentSettings = normalizeSettings({ ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: true });
    mocks.refresh.mockImplementationOnce(async () => { state.currentSettings = strict(); return fixture(); });
    await executeAutoOpenBoosters(fixture(), { backgroundOnly: true });
    expect(mocks.api.mock.calls.map(c => c[0])).toEqual(['/packs/daily/open']);
  });

  it('keeps the Auto Daily pass from spending a mythic reserved for another pack', async () => {
    state.currentSettings = normalizeSettings({ ...DEFAULT_SETTINGS, autoOpenUseBonusPacks: true });
    const d = fixture(249);
    await executeAutoOpenBoosters(d, { backgroundOnly: true });
    expect(mocks.api.mock.calls.map(c => c[0])).toEqual(['/packs/other/open']);
    delete d.boosters.recommendedPity;
    expect((await executeAutoOpenBoosters(d, { backgroundOnly: true })).waitReason).toBe('pity');
    expect(mocks.api).toHaveBeenCalledTimes(1);
  });

  it('uses the Chakra farming recommendation outside protected windows and keeps Auto priority', async () => {
    const farm = PLAYSTYLE_PRESETS.find(p => p.id === 'farm_chakra')!;
    const settings = mergeSettings(DEFAULT_SETTINGS, farm.patch);
    state.currentSettings = settings;
    const d = fixture();
    expect(planBoosterOpening(d, settings).target?.name).toBe('Cyberpunk');
    expect((await executeAutoOpenBoosters(d, { backgroundOnly: true })).targetPack.name).toBe('Cyberpunk');
    expect(planBoosterOpening(fixture(249), settings).target?.name).toBe('Shōnen Mix');
    expect(planBoosterOpening(d, mergeSettings(settings, { autoBoosterStrategy: 'new' })).target?.name).toBe('Shōnen Mix');
  });
});
