import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../manifest.json';
import { mockChrome, mockLocks } from './chrome';
import { previousStorage, previousVersion } from './fixtures/upgrade-v2829';

// Before a release bump, use a synthetic fourth component for the Chrome event.
const version = manifest.version === previousVersion ? previousVersion + '.1' : manifest.version;
const probes = vi.hoisted(() => ({
  cycle: vi.fn(), buy: vi.fn(async () => ({ boughtCount: 0, dealsFound: 0 })),
  snapshot: vi.fn(async () => ({ authenticated: true }))
}));
// Keep the worker, content startup, settings, timers and market watcher real.
// Replace the DOM, game and messaging endpoints at the tab boundary.
vi.mock('../src/content/hud', () => ({ mountFloatingHud: () => () => {}, updateFloatingHud: vi.fn() }));
vi.mock('../src/content/messages', () => ({ setupMessageListener: () => () => {} }));
vi.mock('../src/content/overlay', () => ({ setupOverlayListeners: () => () => {} }));
vi.mock('../src/content/in-page-enhancer', () => ({ setupInPageEnhancer: () => () => {} }));
vi.mock('../src/content/automation/anti-afk', () => ({ setupAntiAfkObserver: () => () => {} }));
vi.mock('../src/content/automation/cycle', () => ({ runAutomationCycle: probes.cycle }));
vi.mock('../src/content/automation/auto-buy', () => ({ executeAutoBuy: probes.buy }));
vi.mock('../src/content/snapshot', () => ({ refreshDashboardSnapshot: probes.snapshot }));

async function setup({ running = false, managed = true, delayRead = false } = {}) {
  const initial = previousStorage(version, running, managed);
  const { chrome, data } = mockChrome(initial);
  const dispose = vi.fn();
  vi.stubGlobal('__kyaraManagerRuntime', { version: previousVersion, dispose });
  chrome.runtime.getManifest.mockReturnValue({
    ...manifest, version, ...(managed ? { update_url: 'https://updates.invalid/' } : {})
  } as any);
  // Only the first open tab still runs the old content bundle.
  chrome.tabs.query.mockResolvedValue([{ id: 1, active: true }, { id: 2 }]);
  chrome.tabs.sendMessage.mockImplementation(async (id, command) => {
    if (command.type === 'km:ping') return { version: id === 1 ? (globalThis as any).__kyaraManagerRuntime.version : version };
    return { ok: true };
  });
  let releaseRead!: () => void;
  const pending = new Promise<void>(resolve => { releaseRead = resolve; });
  const execute = vi.fn(async (script?: any) => {
    if (script.world === 'ISOLATED') {
      if (delayRead) {
        chrome.storage.local.get.mockImplementationOnce(async key => {
          expect(key).toBe('settings');
          const settings = structuredClone(data.settings);
          await pending;
          return { settings };
        });
      }
      await import('../src/content/index');
    }
    return [{ result: false }];
  });
  chrome.scripting.executeScript = execute;
  await import('../src/background/service-worker');
  const install = async () => {
    await Promise.all(chrome.runtime.onInstalled.emit({ reason: 'update', previousVersion }));
    await vi.advanceTimersByTimeAsync(0);
  };
  const save = (settings: object) => new Promise(resolve =>
    chrome.runtime.onMessage.emit({ type: 'km:save-settings', settings }, {}, resolve)
  );
  const tick = () => Promise.all(chrome.alarms.onAlarm.emit({ name: 'kyara-manager-tick' }));
  return { chrome, initial, data, dispose, execute, releaseRead, install, save, tick };
}

describe('Chrome upgrade from v2.8.29', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', { getElementById: () => null });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('No network during migration tests'); }));
    mockLocks();
  });
  afterEach(() => {
    (globalThis as any).__kyaraManagerRuntime?.dispose();
    vi.useRealTimers();
    const fetcher = globalThis.fetch;
    vi.unstubAllGlobals();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('clears the old staged update and injects the manifest once, without resuming paused automations', async () => {
    const { install, initial, chrome, data, execute, dispose, tick, save } = await setup();
    await install();
    expect(data.kmUpdate).toMatchObject({ status: 'updated', currentVersion: version, cwsInstall: true, source: 'cws', cwsReady: false });
    expect(data.kmUpdate.availableVersion).toBeUndefined();
    expect(data.kmUpdate.lastCheckStatus).toBeUndefined();
    expect(chrome.alarms.create).toHaveBeenCalledWith('kyara-manager-tick', { periodInMinutes: 1 });
    expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls.map(([script]) => [script.target.tabId, script.world, script.files])).toEqual([
      [1, undefined, undefined], [1, 'MAIN', manifest.content_scripts[0].js], [1, 'ISOLATED', manifest.content_scripts[1].js]
    ]);
    expect(chrome.scripting.insertCSS).toHaveBeenCalledWith({ target: { tabId: 1 }, files: manifest.content_scripts[1].css });
    expect(chrome.tabs.reload).not.toHaveBeenCalled();
    expect(data.settings).toEqual(initial.settings);
    expect(probes.snapshot).toHaveBeenCalledTimes(1);
    await Promise.all(chrome.runtime.onStartup.emit());
    await tick();
    expect(await Promise.all([save({ language: 'en' }), save({ soundEnabled: true })])).toEqual([{ ok: true }, { ok: true }]);
    await vi.advanceTimersByTimeAsync(90_000);
    const { state } = await import('../src/content/state');
    expect(data.settings).toMatchObject({ ...initial.settings, language: 'en', soundEnabled: true });
    expect(state.currentSettings).toEqual(data.settings);
    expect(data.kmWishlist).toEqual(initial.kmWishlist);
    expect(data.kmPinnedCards).toEqual(initial.kmPinnedCards);
    expect(chrome.tabs.sendMessage.mock.calls.every(([, message]) => message.type === 'km:ping')).toBe(true);
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    expect(chrome.runtime.reload).not.toHaveBeenCalled();
    expect(probes.cycle).not.toHaveBeenCalled();
    expect(probes.buy).not.toHaveBeenCalled();
  });

  it('keeps an enabled, wishlist-only pilot enabled and stops it on the next pause', async () => {
    const { install, data, initial, save, tick, chrome } = await setup({ running: true });
    await install();
    expect(chrome.action.setBadgeText).toHaveBeenCalledWith({ text: 'ON' });
    expect(probes.cycle).toHaveBeenCalledExactlyOnceWith({ manual: false });
    await vi.advanceTimersByTimeAsync(6_000);
    expect(probes.buy).toHaveBeenCalledTimes(1);
    expect(await save({ masterEnabled: false })).toEqual({ ok: true });
    await tick();
    await vi.advanceTimersByTimeAsync(90_000);
    expect(data.settings).toMatchObject({ ...initial.settings, masterEnabled: false });
    expect(data.kmWishlist).toEqual(initial.kmWishlist);
    expect(probes.cycle).toHaveBeenCalledTimes(1);
    expect(probes.buy).toHaveBeenCalledTimes(1);
  });

  it('does not undo a pause and permission revocation delivered during the initial settings read', async () => {
    const { install, save, releaseRead, data } = await setup({ running: true, delayRead: true });
    await install();
    expect(probes.snapshot).not.toHaveBeenCalled();
    expect(await save({ masterEnabled: false, wishlistAutoBuyEnabled: false })).toEqual({ ok: true });
    releaseRead();
    await vi.advanceTimersByTimeAsync(90_000);
    const { state } = await import('../src/content/state');
    expect(data.settings.masterEnabled).toBe(false);
    expect(state.currentSettings).toEqual(data.settings);
    expect(probes.snapshot).toHaveBeenCalledTimes(1);
    expect(probes.cycle).not.toHaveBeenCalled();
    expect(probes.buy).not.toHaveBeenCalled();
  });

  it('does not claim that a local update came from the Web Store', async () => {
    const { install, data } = await setup({ managed: false });
    await install();
    expect(data.kmUpdate).toMatchObject({ status: 'updated', currentVersion: version, cwsInstall: false });
    expect(data.kmUpdate.source).toBeUndefined();
  });

  it.each([
    [1, 'km:alarm-tick'],
    [99, 'km:cmd:run-games-farm']
  ] as const)('cancels the scheduled command if paused while waking tab %i', async (tabId, type) => {
    const { install, save, chrome, tick, data } = await setup({ running: true });
    await install();
    if (tabId === 99) {
      await chrome.storage.local.set({ kmDashboard: { arcade: { enabled: true } } });
      await save({ autoGamesEnabled: true });
    }
    chrome.tabs.sendMessage.mockImplementation(async (id, command) => {
      if (id === tabId && command.type === 'km:ping') await save({ masterEnabled: false });
      return { ok: true, version };
    });
    await tick();
    expect(data.settings.masterEnabled).toBe(false);
    expect(data.kmLastWorkerGamesAt).toBeUndefined();
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalledWith(tabId, expect.objectContaining({ type }));
  });
});
