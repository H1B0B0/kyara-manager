import fs from 'node:fs';
import updaterPkg from 'electron-updater';
import {
  compareSemver,
  DESKTOP_RELEASES_URL,
  downloadAndStageMacUpdate,
  fetchMacManifest,
  launchMacSwapAndRelaunch,
  resolveMacAppBundlePath,
  validateMacInstallTarget,
  type StagedMacUpdate
} from './mac-updater';
import type { SupportedLanguage } from '../../../src/lib/i18n/language';
import { mainText } from './main-i18n';
import type { UpdaterStatus } from '../shared/types';

const { autoUpdater } = updaterPkg;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const INITIAL_CHECK_DELAY_MS = 5 * 1000;
const INSTALL_ANIM_DELAY_MS = 900;

export interface MacUpdaterOps {
  fetchManifest: typeof fetchMacManifest;
  downloadAndStage: typeof downloadAndStageMacUpdate;
  resolveAppPath: typeof resolveMacAppBundlePath;
  validateTarget: typeof validateMacInstallTarget;
  launchSwapAndRelaunch: typeof launchMacSwapAndRelaunch;
}

const DEFAULT_MAC_OPS: MacUpdaterOps = {
  fetchManifest: fetchMacManifest,
  downloadAndStage: downloadAndStageMacUpdate,
  resolveAppPath: resolveMacAppBundlePath,
  validateTarget: validateMacInstallTarget,
  launchSwapAndRelaunch: launchMacSwapAndRelaunch
};

export interface UpdaterDeps {
  currentVersion: string;
  isPackaged: boolean;
  platform?: NodeJS.Platform;
  arch?: string;
  execPath?: string;
  onBeforeInstallQuit?: () => void;
  onBeforeWindowsRestart?: (version: string) => void;
  quitApp?: () => void;
  onStatus: (status: UpdaterStatus) => void;
  initialDelayMs?: number;
  installDelayMs?: number;
  getLanguage?: () => SupportedLanguage;
  macOps?: Partial<MacUpdaterOps>;
}

/** Background GitHub Releases updater supporting both Windows (`electron-updater`) and unsigned macOS self-replacement. */
export class DesktopUpdater {
  private status: UpdaterStatus;
  private initialTimer: NodeJS.Timeout | null = null;
  private timer: NodeJS.Timeout | null = null;
  private checkPromise: Promise<UpdaterStatus> | null = null;
  private stagedMac: StagedMacUpdate | null = null;
  private installing = false;
  private listenersReady = false;
  private readonly platform: NodeJS.Platform;
  private readonly arch: string;
  private readonly macOps: MacUpdaterOps;

  constructor(private readonly deps: UpdaterDeps) {
    this.platform = deps.platform ?? process.platform;
    this.arch = deps.arch ?? process.arch;
    this.macOps = { ...DEFAULT_MAC_OPS, ...(deps.macOps || {}) };
    this.status = { status: 'idle', currentVersion: deps.currentVersion };
  }

  private lang(): SupportedLanguage {
    return this.deps.getLanguage?.() || 'fr';
  }

  private isUpgrade(version?: string): version is string {
    return !!version && /^\d+\.\d+\.\d+$/.test(version) && compareSemver(version, this.deps.currentVersion) > 0;
  }

  getStatus(): UpdaterStatus {
    return { ...this.status };
  }

  private setStatus(next: Partial<UpdaterStatus>): void {
    this.status = { ...this.status, ...next, currentVersion: this.deps.currentVersion };
    this.deps.onStatus(this.getStatus());
  }

  start(): void {
    if (this.platform !== 'darwin' && !this.listenersReady) {
      this.listenersReady = true;
      autoUpdater.autoDownload = true;
      autoUpdater.autoInstallOnAppQuit = false;

      autoUpdater.on('checking-for-update', () => {
        this.setStatus({
          status: 'checking',
          message: mainText(this.lang(), 'updater.checking'),
          lastCheckedAt: Date.now()
        });
      });
      autoUpdater.on('update-available', (info) => {
        if (!this.isUpgrade(info?.version)) return;
        this.setStatus({
          status: 'available',
          releaseUrl: undefined,
          availableVersion: info?.version,
          progressPct: 0,
          message: mainText(this.lang(), 'updater.available', { version: info?.version || '' })
        });
      });
      autoUpdater.on('download-progress', (p: any) => {
        const pct = Math.round(Number(p?.percent || 0));
        this.setStatus({
          status: 'downloading',
          progressPct: pct,
          bytesPerSec: typeof p?.bytesPerSecond === 'number' ? p.bytesPerSecond : undefined,
          downloadedBytes: typeof p?.transferred === 'number' ? p.transferred : undefined,
          totalBytes: typeof p?.total === 'number' ? p.total : undefined,
          message: mainText(this.lang(), 'updater.downloading', { pct })
        });
      });
      autoUpdater.on('update-not-available', () => {
        this.setStatus({
          status: 'idle',
          availableVersion: undefined,
          progressPct: undefined,
          bytesPerSec: undefined,
          downloadedBytes: undefined,
          totalBytes: undefined,
          releaseUrl: undefined,
          message: mainText(this.lang(), 'updater.upToDate'),
          lastCheckedAt: Date.now()
        });
      });
      autoUpdater.on('update-downloaded', (info) => {
        if (!this.isUpgrade(info?.version)) return;
        if (this.status.availableVersion && compareSemver(info.version, this.status.availableVersion) < 0) return;
        this.setStatus({
          status: 'downloaded',
          availableVersion: info.version,
          releaseUrl: undefined,
          progressPct: 100,
          bytesPerSec: undefined,
          message: mainText(this.lang(), 'updater.ready', { version: info?.version || '' })
        });
      });
      autoUpdater.on('error', (err) => {
        this.installing = false;
        this.setStatus({
          status: 'error',
          releaseUrl: DESKTOP_RELEASES_URL,
          message: err?.message ? String(err.message) : mainText(this.lang(), 'updater.errorCheck')
        });
      });
    }

    if (this.deps.isPackaged) {
      const delay = this.deps.initialDelayMs ?? INITIAL_CHECK_DELAY_MS;
      if (!this.initialTimer) {
        this.initialTimer = setTimeout(() => {
          this.initialTimer = null;
          void this.checkNow();
        }, delay);
      }
      if (!this.timer) {
        this.timer = setInterval(() => void this.checkNow(), CHECK_INTERVAL_MS);
      }
    }
  }

  async checkNow(): Promise<UpdaterStatus> {
    if (this.installing) return this.getStatus();

    if (!this.deps.isPackaged) {
      this.setStatus({
        status: 'idle',
        message: mainText(this.lang(), 'updater.devMode'),
        lastCheckedAt: Date.now()
      });
      return this.getStatus();
    }
    if (this.checkPromise) return this.checkPromise;

    this.checkPromise = (this.platform === 'darwin' ? this.checkMac() : this.checkElectronUpdater()).finally(
      () => {
        this.checkPromise = null;
      }
    );
    return this.checkPromise;
  }

  private async checkElectronUpdater(): Promise<UpdaterStatus> {
    try {
      const result = await autoUpdater.checkForUpdates();
      // The check resolves before the optional download. Keep both in the
      // same in-flight operation and handle a rejected download as well.
      await result?.downloadPromise;
    } catch (err: any) {
      this.setStatus({
        status: 'error',
        releaseUrl: DESKTOP_RELEASES_URL,
        message: err?.message || mainText(this.lang(), 'updater.githubUnreachable')
      });
    }
    return this.getStatus();
  }

  private async checkMac(): Promise<UpdaterStatus> {
    const lang = this.lang();
    this.setStatus({
      status: 'checking',
      releaseUrl: undefined,
      message: mainText(lang, 'updater.checking'),
      lastCheckedAt: Date.now()
    });
    try {
      const manifest = await this.macOps.fetchManifest(this.arch, undefined, undefined, lang);
      if (!manifest || !this.isUpgrade(manifest.version)) {
        this.setStatus({
          status: 'idle',
          availableVersion: undefined,
          progressPct: undefined,
          bytesPerSec: undefined,
          downloadedBytes: undefined,
          totalBytes: undefined,
          releaseUrl: undefined,
          message: mainText(lang, 'updater.upToDate'),
          lastCheckedAt: Date.now()
        });
        return this.getStatus();
      }

      if (this.stagedMac?.version === manifest.version && fs.existsSync(this.stagedMac.stagedAppPath)) {
        this.setStatus({
          status: 'downloaded',
          availableVersion: manifest.version,
          progressPct: 100,
          message: mainText(lang, 'updater.ready', { version: manifest.version })
        });
        return this.getStatus();
      }

      this.setStatus({
        status: 'available',
        availableVersion: manifest.version,
        progressPct: 0,
        totalBytes: manifest.size,
        releaseUrl: DESKTOP_RELEASES_URL,
        message: mainText(lang, 'updater.available', { version: manifest.version })
      });

      const staged = await this.macOps.downloadAndStage({
        manifest,
        lang,
        onProgress: (p) => {
          this.setStatus({
            status: 'downloading',
            availableVersion: manifest.version,
            progressPct: p.progressPct,
            downloadedBytes: p.downloadedBytes,
            totalBytes: p.totalBytes,
            bytesPerSec: p.bytesPerSec,
            message: mainText(lang, 'updater.downloadingMac', { version: manifest.version, pct: p.progressPct })
          });
        },
        onVerifying: () => {
          this.setStatus({
            status: 'verifying',
            availableVersion: manifest.version,
            progressPct: 100,
            bytesPerSec: undefined,
            message: mainText(lang, 'updater.verifying')
          });
        }
      });

      this.stagedMac = staged;
      this.setStatus({
        status: 'downloaded',
        availableVersion: manifest.version,
        progressPct: 100,
        bytesPerSec: undefined,
        releaseUrl: DESKTOP_RELEASES_URL,
        message: mainText(lang, 'updater.ready', { version: manifest.version })
      });
    } catch (err: any) {
      this.setStatus({
        status: 'error',
        releaseUrl: DESKTOP_RELEASES_URL,
        bytesPerSec: undefined,
        message: err?.message || mainText(lang, 'updater.macError')
      });
    }
    return this.getStatus();
  }

  async installNow(): Promise<boolean> {
    if (this.installing) return true;
    if (!this.deps.isPackaged || this.status.status !== 'downloaded' ||
        !this.isUpgrade(this.status.availableVersion)) return false;
    this.installing = true;

    const lang = this.lang();
    try {
      const stagedMac = this.stagedMac;
      const macTarget = this.platform === 'darwin'
        ? await this.macOps.validateTarget(this.macOps.resolveAppPath(this.deps.execPath ?? process.execPath), lang)
        : null;
      if (macTarget !== null && (!macTarget.ok || !stagedMac)) {
        throw new Error(macTarget.ok === false ? macTarget.reason : mainText(lang, 'updater.macMissing'));
      }
      this.setStatus({
        status: 'installing',
        progressPct: 100,
        message: mainText(lang, 'updater.installing', { version: this.status.availableVersion || '' })
      });
      const delay = this.deps.installDelayMs ?? INSTALL_ANIM_DELAY_MS;
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));

      if (macTarget?.ok && stagedMac) {
        await this.macOps.launchSwapAndRelaunch({
          pid: process.pid,
          targetAppPath: macTarget.appPath,
          stagedAppPath: stagedMac.stagedAppPath,
          tempRoot: stagedMac.tempRoot
        });
        this.deps.onBeforeInstallQuit?.();
        this.deps.quitApp?.();
      } else {
        this.deps.onBeforeInstallQuit?.();
        if (this.platform === 'win32' && this.status.availableVersion) {
          this.deps.onBeforeWindowsRestart?.(this.status.availableVersion);
        }
        autoUpdater.quitAndInstall(true, true);
      }
      return true;
    } catch (err: any) {
      this.installing = false;
      this.setStatus({
        status: 'error',
        releaseUrl: DESKTOP_RELEASES_URL,
        message: err?.message || mainText(lang, 'updater.installFailed')
      });
      return false;
    }
  }

  dispose(): void {
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.timer) clearInterval(this.timer);
    this.initialTimer = null;
    this.timer = null;
  }
}
