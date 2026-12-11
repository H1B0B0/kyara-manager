import { app, Notification, powerSaveBlocker, Tray, Menu, nativeImage, type BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import type { AccountSnapshot } from '../shared/types';
import type { SupportedLanguage } from '../../../src/lib/i18n/language';

const trayLabels = {
  fr: { show: 'Afficher Kyara Manager Desktop', mini: 'Mode Mini (toujours visible)', resume: 'Reprendre tous les comptes', pause: 'Mettre tous les comptes en pause', quit: 'Quitter complètement', signIn: 'Connexion requise', pity: 'Pitié', packs: 'packs' },
  en: { show: 'Show Kyara Manager Desktop', mini: 'Mini mode (always on top)', resume: 'Resume all accounts', pause: 'Pause all accounts', quit: 'Quit Kyara Manager', signIn: 'Sign-in required', pity: 'Pity', packs: 'packs' },
  es: { show: 'Mostrar Kyara Manager Desktop', mini: 'Modo Mini (siempre visible)', resume: 'Reanudar todas las cuentas', pause: 'Pausar todas las cuentas', quit: 'Salir de Kyara Manager', signIn: 'Inicio de sesión requerido', pity: 'Garantía', packs: 'sobres' }
};

export interface TraySetupOptions {
  iconPath: string;
  getWindow: () => BrowserWindow | null;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onQuit: () => void;
}

export class PowerAndTrayManager {
  private blockerId: number | null = null;
  private tray: Tray | null = null;
  private preventSleep = true;
  private setupOpts: TraySetupOptions | null = null;
  private lastSignature = '';
  private uiLanguage: SupportedLanguage = 'fr';

  setUiLanguage(language: SupportedLanguage): void {
    if (this.uiLanguage === language) return;
    this.uiLanguage = language;
    this.lastSignature = '';
  }

  setPreventSleep(enabled: boolean): boolean {
    this.preventSleep = Boolean(enabled);
    if (this.preventSleep) {
      if (this.blockerId === null || !powerSaveBlocker.isStarted(this.blockerId)) {
        this.blockerId = powerSaveBlocker.start('prevent-app-suspension');
      }
    } else if (this.blockerId !== null) {
      if (powerSaveBlocker.isStarted(this.blockerId)) {
        powerSaveBlocker.stop(this.blockerId);
      }
      this.blockerId = null;
    }
    return this.isPreventSleepActive();
  }

  setLaunchAtLogin(enabled: boolean): void {
    try {
      app.setLoginItemSettings({
        openAtLogin: Boolean(enabled),
        openAsHidden: true,
        ...(process.platform === 'win32' ? { args: ['--hidden'] } : {})
      });
    } catch {}
  }

  isPreventSleepActive(): boolean {
    return this.blockerId !== null && powerSaveBlocker.isStarted(this.blockerId);
  }

  private showMainWindow(): void {
    const win = this.setupOpts?.getWindow();
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  private buildMenu(
    summaryItems: MenuItemConstructorOptions[],
    miniMode: boolean,
    onToggleMiniMode?: () => void
  ): Menu {
    const opts = this.setupOpts!;
    const labels = trayLabels[this.uiLanguage];
    const template: MenuItemConstructorOptions[] = [
      ...summaryItems,
      ...(summaryItems.length > 0 ? [{ type: 'separator' as const }] : []),
      { label: labels.show, click: () => this.showMainWindow() },
      ...(onToggleMiniMode
        ? [{ label: labels.mini, type: 'checkbox' as const, checked: miniMode, click: () => onToggleMiniMode() }]
        : []),
      { type: 'separator' },
      { label: labels.resume, click: () => opts.onResumeAll() },
      { label: labels.pause, click: () => opts.onPauseAll() },
      { type: 'separator' },
      { label: labels.quit, click: () => opts.onQuit() }
    ];
    return Menu.buildFromTemplate(template);
  }

  setupTray(opts: TraySetupOptions): void {
    this.setupOpts = opts;
    if (this.tray) return;
    let icon = nativeImage.createFromPath(opts.iconPath);
    if (!icon.isEmpty()) {
      icon = icon.resize({ width: 18, height: 18 });
    }
    this.tray = new Tray(icon);
    this.tray.setToolTip('Kyara Manager Desktop');
    this.tray.setContextMenu(this.buildMenu([], false));
    if (process.platform === 'win32') {
      this.tray.on('click', () => this.showMainWindow());
    }
    this.tray.on('double-click', () => this.showMainWindow());
  }

  updateTraySummary(
    accounts: AccountSnapshot[],
    opts: { miniMode: boolean; onToggleMiniMode: () => void }
  ): void {
    if (!this.tray || !this.setupOpts) return;
    const labels = trayLabels[this.uiLanguage];
    const rows = accounts.map((s) => {
      const me = s.dashboard?.me;
      const synced = Boolean(s.dashboard?.authenticated && me && !s.isGuest);
      if (s.needsLogin || !synced) {
        return { label: `○ ${s.account.name} — ${labels.signIn}`, chakra: 0, packs: 0, packsMax: 0, maxPity: 0 };
      }
      const chakra = Number(me.chakra ?? 0);
      const packs = Number(me.freePacks ?? 0);
      const packsMax = Number(me.freePacksMax ?? 10);
      const pity = Number(me.pity ?? 0);
      const dot = s.settings?.masterEnabled ? '●' : '⏸';
      return {
        label: `${dot} ${s.account.name} — ${chakra.toLocaleString(this.uiLanguage)} ◆ · ${packs}/${packsMax} ${labels.packs} · ${labels.pity} ${pity}/250`,
        chakra,
        packs,
        packsMax,
        maxPity: pity
      };
    });

    const sig = `${opts.miniMode}|${rows.map((r) => r.label).join(';')}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    const totChakra = rows.reduce((a, r) => a + r.chakra, 0);
    const totPacks = rows.reduce((a, r) => a + r.packs, 0);
    const totPacksMax = rows.reduce((a, r) => a + r.packsMax, 0);
    const maxPity = rows.reduce((a, r) => Math.max(a, r.maxPity), 0);
    const tip = rows.some((r) => r.packsMax > 0)
      ? `Kyara Manager · ${totChakra.toLocaleString(this.uiLanguage)} ◆ · ${totPacks}/${totPacksMax} ${labels.packs} · ${labels.pity} ${maxPity}/250`
      : 'Kyara Manager Desktop';
    this.tray.setToolTip(tip);

    const summaryItems: MenuItemConstructorOptions[] = rows.map((r) => ({ label: r.label, enabled: false }));
    this.tray.setContextMenu(this.buildMenu(summaryItems, opts.miniMode, opts.onToggleMiniMode));
  }

  showNotification(title: string, body: string): void {
    try {
      if (Notification.isSupported()) {
        new Notification({ title, body, silent: true }).show();
      }
    } catch {}
  }

  dispose(): void {
    this.setPreventSleep(false);
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}
