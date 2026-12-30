import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountStore } from '../src/main/accounts';
import type { DesktopStatePayload } from '../src/shared/types';
import profile from './fixtures/desktop-v1.3.11.json';

// Generated offline with AccountStore and AutoTraderService from git show
// desktop-v1.3.11:desktop/src/main/ (e04ff75), deterministic fake players, clock,
// inventory and RPC replies. Keep the six files independent of today's serializers.
const [a, b] = profile['accounts.json'].map(account => account.id);
const originalA = profile['accounts/acc-a1763101/storage.json'];
const originalB = profile['accounts/acc-b1763102/storage.json'];
const host = vi.hoisted(() => ({
  dir: '',
  boot: null as null | (() => Promise<void>),
  tray: {} as Record<string, () => void>,
  events: new Map<string, () => void>(),
  ipc: new Map<string, (event: any, payload: any) => any>(),
  partitions: [] as string[],
  commands: [] as { accountId: string; message: any }[]
}));

// Run the actual desktop entry point and IPC handlers. Only native surfaces,
// system integrations and the far side of the game IPC are replaced.
vi.mock('electron', () => ({
  app: {
    whenReady: () => ({ then: (boot: typeof host.boot) => { host.boot = boot; } }),
    requestSingleInstanceLock: () => true,
    isPackaged: false,
    getPath: () => host.dir,
    getLocale: () => 'fr',
    on: host.events.set.bind(host.events)
  },
  protocol: { registerSchemesAsPrivileged: vi.fn(), handle: vi.fn() },
  screen: { getAllDisplays: () => [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }] },
  ipcMain: { handle: host.ipc.set.bind(host.ipc), on: host.ipc.set.bind(host.ipc) },
  BrowserWindow: class {
    webContents = { send: vi.fn() };
    contentView = { children: [], addChildView: vi.fn(), removeChildView: vi.fn() };
    isDestroyed = () => false;
    isVisible = () => true;
    loadFile = async () => {};
    once = vi.fn();
    on = vi.fn();
  },
  WebContentsView: class {
    setVisible = vi.fn();
    setBounds = vi.fn();
    webContents = {
      id: host.partitions.length + 1,
      isDestroyed: () => false, close: vi.fn(), on: vi.fn(), setWindowOpenHandler: vi.fn(),
      setAudioMuted: vi.fn(), isAudioMuted: () => true,
      loadURL: async () => {}, executeJavaScript: async () => {},
      send: (channel: string, payload: any) => {
        if (channel !== 'km:chrome:deliver-message') return;
        host.commands.push(payload);
        host.ipc.get('km:chrome:runtime-reply')!({ sender: this.webContents }, {
          reqId: payload.reqId, response: { ok: true, tradeId: 'offline' }
        });
      }
    };
    constructor(options: any) { host.partitions.push(options.webPreferences.partition); }
  }
}));

vi.mock('../src/main/updater', () => ({
  DesktopUpdater: class {
    start = vi.fn();
    dispose = vi.fn();
    getStatus = () => ({ status: 'idle' });
  }
}));
vi.mock('../src/main/power-and-tray', () => ({
  PowerAndTrayManager: class {
    setupTray = (options: typeof host.tray) => { host.tray = options; };
    setUiLanguage = vi.fn();
    setPreventSleep = vi.fn();
    setLaunchAtLogin = vi.fn();
    updateTraySummary = vi.fn();
    dispose = vi.fn();
  }
}));

function invoke(name: string, payload?: unknown, sender = 0) {
  return host.ipc.get('km:' + name)!({ sender: { id: sender } }, payload);
}
const state = (): DesktopStatePayload => invoke('desktop:get-state');
const readLocal = (id: string, sender: number) => invoke('chrome:storage-get', { accountId: id, area: 'local' }, sender);
const mode = (id: string, mode: string) => invoke('desktop:update-account', { id, patch: { mode } });

async function startDesktop() {
  vi.resetModules();
  host.partitions.length = 0;
  host.events.clear();
  host.ipc.clear();
  host.commands.length = 0;
  await import('../src/main/index');
  await host.boot!();
}

describe('Desktop upgrade from 1.3.11', () => {
  beforeEach(async () => {
    // Keep actual disk I/O, but only advance the scheduler when a test requests it.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(profile['gift-ledger.json'][0].ts + 60_000);
    host.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-upgrade-'));
    for (const [file, contents] of Object.entries(profile)) {
      const target = path.join(host.dir, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, JSON.stringify(contents));
    }
    await startDesktop();
  });

  afterEach(() => {
    host.events.get('before-quit')?.();
    vi.useRealTimers();
    fs.rmSync(host.dir, { recursive: true, force: true });
  });

  it('retains the two profiles, their isolated storage, settings, and trade history through A → B → A and restart', async () => {
    expect(host.partitions).toEqual([`persist:kyara-acc-${a}`, `persist:kyara-acc-${b}`]);
    expect(state().config).toEqual(profile['desktop-config.json']);
    expect(state().autoTradeStatus).toMatchObject({
      quotaUsed48h: 22, quotaLimit48h: 1400, completedTotal: 2,
      recentHistory: profile['trade-history.json'], pendingSwaps: 1, pendingGifts: 0
    });
    for (const id of [a, b, a]) {
      invoke('desktop:select-account', { id });
      expect(state().config.selectedAccountId).toBe(id);
      expect(state().accounts.map(s => s.account)).toEqual(profile['accounts.json']);
      expect(state().accounts.map(s => s.needsLogin)).toEqual([false, false]);
      expect(readLocal(a, 1)).toMatchObject(originalA);
      expect(readLocal(b, 2)).toMatchObject(originalB);
      expect(() => readLocal(b, 1)).toThrow('Invalid account context');
    }
    invoke('desktop:patch-settings', { accountId: a, patch: { masterEnabled: false, loopIntervalSec: 75 } });
    invoke('desktop:update-config', { patch: { autoTrade: { rarities: ['C', 'U'] } } });
    host.events.get('before-quit')!();
    await startDesktop();
    expect(readLocal(a, 1)).toMatchObject({
      ...originalA, settings: { ...originalA.settings, masterEnabled: false, loopIntervalSec: 75 }
    });
    expect(readLocal(b, 2)).toMatchObject(originalB);
    expect(state().config.autoTrade).toEqual({ ...profile['desktop-config.json'].autoTrade, rarities: ['C', 'U'] });
    expect(state().autoTradeStatus).toMatchObject({ pendingSwaps: 0, pendingGifts: 0, completedTotal: 2 });
    await vi.advanceTimersByTimeAsync(300_000);
    expect(host.commands).toEqual([]);
  });

  it('runs scheduled commands only for enabled players and respects the imported rarity filter after resume', async () => {
    await vi.advanceTimersByTimeAsync(300_000);
    expect(host.commands.length).toBeGreaterThan(0);
    expect(host.commands.every(c => c.accountId === a && c.message.type === 'km:alarm-tick')).toBe(true);
    invoke('desktop:resume-all');
    await vi.advanceTimersByTimeAsync(300_000);
    const offers = host.commands.filter(c => c.message.type === 'km:cmd:trade-create');
    expect(offers).toHaveLength(1);
    const { give, want } = offers[0].message;
    expect([give.cards[0].characterId, want.cards[0].characterId].sort()).toEqual([201, 202]);
    expect(state().autoTradeStatus).toMatchObject({ quotaUsed48h: 22, completedTotal: 3 });
  });

  it.each(['shell', 'tray'])('keeps an explicit %s pause when leaving Free play after switching A → B → A', async source => {
    mode(a, 'manual');
    invoke('desktop:select-account', { id: b });
    if (source === 'tray') host.tray.onPauseAll();
    else invoke('desktop:pause-all');
    invoke('desktop:select-account', { id: a });
    mode(a, 'hybrid');
    expect(state().accounts.map(s => s.settings.masterEnabled)).toEqual([false, false]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(host.commands).toEqual([]);
  });

  it('still restores the previous preference after Free play if there was no global pause', () => {
    mode(a, 'manual');
    invoke('desktop:select-account', { id: b });
    invoke('desktop:select-account', { id: a });
    expect(state().accounts.map(s => s.settings.masterEnabled)).toEqual([false, false]);
    mode(a, 'hybrid');
    expect(state().accounts.map(s => s.settings.masterEnabled)).toEqual([true, false]);
  });
});

it.each([true, false])('flushes a paused profile at quit while a disk write is in flight (newer pause = %s)', async newerPause => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-upgrade-flush-'));
  const local = path.join(dir, 'accounts', a);
  fs.mkdirSync(local, { recursive: true });
  fs.writeFileSync(path.join(dir, 'accounts.json'), JSON.stringify(profile['accounts.json']));
  fs.writeFileSync(path.join(local, 'storage.json'), JSON.stringify(originalA));
  const store = new AccountStore(dir, { asyncLocalPersist: true, persistDebounceMs: 10 });
  const persisted = () => new AccountStore(dir).storageGet(a, 'local', 'settings').settings;
  const paused = { ...originalA.settings, masterEnabled: false };
  let release!: () => void;
  let writing!: () => void;
  let written!: () => void;
  const ready = new Promise<void>(resolve => { writing = resolve; });
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const finished = new Promise<void>(resolve => { written = resolve; });
  const write = fs.promises.writeFile.bind(fs.promises);
  const spy = vi.spyOn(fs.promises, 'writeFile').mockImplementationOnce(async (...args) => {
    writing();
    await blocked;
    await write(...args);
    written();
  });
  try {
    store.storageSet(a, 'local', { settings: newerPause ? originalA.settings : paused });
    await ready;
    if (newerPause) store.storageSet(a, 'local', { settings: paused });
    store.flushPendingWrites();
    const atQuit = persisted();
    release();
    await finished;
    await vi.waitFor(() => expect(fs.readdirSync(local)).toEqual(['storage.json']));
    expect(atQuit).toEqual(paused);
    expect(persisted()).toEqual(paused);
  } finally {
    release();
    spy.mockRestore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
