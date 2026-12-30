import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberRequestedUpdateRestart, shouldShowDesktopOnLaunch } from '../src/main/update-launch';

const mocks = vi.hoisted(() => {
  const listeners = new Map<string, Array<(...args: any[]) => void>>();
  return {
    listeners,
    autoUpdater: {
      autoDownload: false,
      autoInstallOnAppQuit: false,
      checkForUpdates: vi.fn(async () => ({})),
      quitAndInstall: vi.fn(),
      on: vi.fn((ev: string, fn: (...args: any[]) => void) => {
        const list = listeners.get(ev) || [];
        list.push(fn);
        listeners.set(ev, list);
      })
    }
  };
});

vi.mock('electron-updater', () => ({ default: { autoUpdater: mocks.autoUpdater } }));

describe('DesktopUpdater', () => {
  beforeEach(() => {
    mocks.listeners.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('checks and downloads in the background without installing until an explicit Windows restart', async () => {
    vi.useFakeTimers();
    const { DesktopUpdater } = await import('../src/main/updater');
    const callOrder: string[] = [];
    mocks.autoUpdater.autoInstallOnAppQuit = true;
    mocks.autoUpdater.quitAndInstall.mockImplementation(() => {
      callOrder.push('quitAndInstall');
    });

    const updater = new DesktopUpdater({
      currentVersion: '1.0.1',
      isPackaged: true,
      platform: 'win32',
      initialDelayMs: 100,
      installDelayMs: 0,
      onBeforeInstallQuit: () => callOrder.push('onBeforeInstallQuit'),
      onBeforeWindowsRestart: (version) => callOrder.push(`requested:${version}`),
      onStatus: () => {}
    });

    updater.start();
    expect(mocks.autoUpdater.autoDownload).toBe(true);
    expect(mocks.autoUpdater.autoInstallOnAppQuit).toBe(false);
    expect(await updater.installNow()).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(mocks.autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1);

    const handlers = mocks.listeners.get('update-downloaded') || [];
    expect(handlers.length).toBeGreaterThan(0);

    handlers[0]({ version: '1.0.2' });
    await vi.advanceTimersByTimeAsync(30 * 60_000);

    expect(updater.getStatus()).toMatchObject({ status: 'downloaded', availableVersion: '1.0.2' });
    expect(mocks.autoUpdater.checkForUpdates).toHaveBeenCalledTimes(3);
    expect(callOrder).toEqual([]);
    expect(mocks.autoUpdater.quitAndInstall).not.toHaveBeenCalled();

    expect(await updater.installNow()).toBe(true);
    expect(await updater.installNow()).toBe(true);
    expect(callOrder).toEqual(['onBeforeInstallQuit', 'requested:1.0.2', 'quitAndInstall']);
    expect(mocks.autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
    updater.dispose();
  });

  it('keeps the installed desktop version and never offers a stale or unrelated package for restart', async () => {
    const { DesktopUpdater } = await import('../src/main/updater');
    const updater = new DesktopUpdater({
      currentVersion: '1.3.11', platform: 'win32', isPackaged: true, onStatus: () => {}
    });
    updater.start();
    try {
      const downloaded = mocks.listeners.get('update-downloaded')![0];
      for (const version of ['1.3.11', '1.3.9', '', 'mobile-v3.0.0', '2.0.0-beta']) {
        downloaded({ version });
        expect(await updater.installNow()).toBe(false);
      }
      mocks.listeners.get('update-available')![0]({ version: '1.3.13' });
      downloaded({ version: '1.3.12' });
      expect(updater.getStatus()).toMatchObject({ status: 'available', currentVersion: '1.3.11', availableVersion: '1.3.13' });
      expect(mocks.autoUpdater.quitAndInstall).not.toHaveBeenCalled();
    } finally { updater.dispose(); }
  });

  it('reports a download failure that arrives after checking, with an explicit retry', async () => {
    const { DesktopUpdater } = await import('../src/main/updater');
    const updater = new DesktopUpdater({
      currentVersion: '1.3.11', platform: 'win32', isPackaged: true, onStatus: () => {}
    });
    updater.start();
    try {
      mocks.autoUpdater.checkForUpdates.mockImplementationOnce(async () => ({
        downloadPromise: Promise.reject(new Error('synthetic offline'))
      }));
      expect(await updater.checkNow()).toMatchObject({ status: 'error', currentVersion: '1.3.11', message: 'synthetic offline' });
      expect(await updater.installNow()).toBe(false);
      mocks.autoUpdater.checkForUpdates.mockImplementationOnce(async () => {
        mocks.listeners.get('update-not-available')![0]();
        return {};
      });
      expect(await updater.checkNow()).toMatchObject({ status: 'idle', currentVersion: '1.3.11' });
      expect(mocks.autoUpdater.quitAndInstall).not.toHaveBeenCalled();
    } finally { updater.dispose(); }
  });

  it('runs native macOS download, verify, swap-relaunch, and quit cleanly (darwin)', async () => {
    const { DesktopUpdater } = await import('../src/main/updater');
    const tmpApp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'km-upd-mac-'));
    const stagedApp = path.join(tmpApp, 'Kyara Manager Desktop.app');
    await fs.promises.mkdir(stagedApp, { recursive: true });

    const events: string[] = [];
    const launchSwap = vi.fn(async () => { events.push('launchSwap'); });
    const onBeforeQuit = vi.fn(() => { events.push('onBeforeQuit'); });
    const quitApp = vi.fn(() => { events.push('quitApp'); });

    const updater = new DesktopUpdater({
      currentVersion: '1.0.1',
      isPackaged: true,
      platform: 'darwin',
      arch: 'arm64',
      execPath: '/Applications/Kyara Manager Desktop.app/Contents/MacOS/Kyara Manager Desktop',
      initialDelayMs: 60_000,
      installDelayMs: 0,
      onBeforeInstallQuit: onBeforeQuit,
      quitApp,
      onStatus: (s) => events.push(`status:${s.status}`),
      macOps: {
        fetchManifest: async () => ({
          version: '1.0.2',
          url: 'Kyara-Manager-Desktop-1.0.2-mac-arm64.zip',
          sha512: 'ABC==',
          size: 100
        }),
        downloadAndStage: async (p) => {
          p.onProgress?.({ progressPct: 50, downloadedBytes: 50, totalBytes: 100, bytesPerSec: 500 });
          p.onVerifying?.();
          return { version: '1.0.2', stagedAppPath: stagedApp, tempRoot: tmpApp };
        },
        validateTarget: async () => ({ ok: true, appPath: '/Applications/Kyara Manager Desktop.app' }),
        launchSwapAndRelaunch: launchSwap
      }
    });

    const st = await updater.checkNow();
    expect(st.status).toBe('downloaded');
    expect(st.availableVersion).toBe('1.0.2');
    expect(events).toContain('status:checking');
    expect(events).toContain('status:downloading');
    expect(events).toContain('status:verifying');
    expect(events).toContain('status:downloaded');
    expect(launchSwap).not.toHaveBeenCalled();
    expect(onBeforeQuit).not.toHaveBeenCalled();
    expect(quitApp).not.toHaveBeenCalled();

    const installed = await updater.installNow();
    expect(installed).toBe(true);
    expect(updater.getStatus().status).toBe('installing');
    expect(launchSwap).toHaveBeenCalledTimes(1);
    expect(onBeforeQuit).toHaveBeenCalledTimes(1);
    expect(quitApp).toHaveBeenCalledTimes(1);
    expect(events.indexOf('launchSwap')).toBeLessThan(events.indexOf('quitApp'));

    await fs.promises.rm(tmpApp, { recursive: true, force: true });
    updater.dispose();
  });
});

describe('window visibility after Windows updates', () => {
  const updatedArgs = ['kyara.exe', '--updated'];
  let userData: string;

  beforeEach(() => {
    userData = fs.mkdtempSync(path.join(os.tmpdir(), 'km-restart-'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(userData, { recursive: true, force: true });
  });

  it('starts in the tray after an unattended installer launch or hidden login launch, but opens from a normal shortcut', () => {
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', updatedArgs)).toBe(false);
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', ['kyara.exe', '--hidden'])).toBe(false);
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'darwin', ['kyara'], true)).toBe(false);
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', ['kyara.exe'])).toBe(true);
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'darwin', updatedArgs)).toBe(true);
  });

  it('consumes an explicit restart only for an updated Windows launch and only once', () => {
    rememberRequestedUpdateRestart(userData, '1.0.2');

    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', ['kyara.exe'])).toBe(true);
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', updatedArgs)).toBe(true);
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', updatedArgs)).toBe(false);
  });

  it('ignores expired, mismatched and malformed markers or unavailable storage', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    rememberRequestedUpdateRestart(userData, '1.0.2');
    now.mockReturnValue(1_600_000);
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', updatedArgs)).toBe(false);

    rememberRequestedUpdateRestart(userData, '1.0.3');
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', updatedArgs)).toBe(false);
    expect(shouldShowDesktopOnLaunch(userData, '1.0.3', 'win32', updatedArgs)).toBe(false);

    fs.writeFileSync(path.join(userData, 'update-restart.json'), '{');
    expect(shouldShowDesktopOnLaunch(userData, '1.0.2', 'win32', updatedArgs)).toBe(false);
    expect(fs.existsSync(path.join(userData, 'update-restart.json'))).toBe(false);

    const missingDir = path.join(userData, 'missing');
    expect(() => rememberRequestedUpdateRestart(missingDir, '1.0.2')).not.toThrow();
    expect(shouldShowDesktopOnLaunch(missingDir, '1.0.2', 'win32', updatedArgs)).toBe(false);
  });
});
