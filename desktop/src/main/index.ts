import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, ipcMain, net, protocol, shell } from 'electron';
import { pathToFileURL } from 'node:url';
import { AccountStore } from './accounts';
import { resolveLanguage } from '../../../src/lib/i18n/language';
import { AccountViewsManager } from './account-views';
import { ChromeBridge } from './chrome-bridge';
import { PowerAndTrayManager } from './power-and-tray';
import { SharedMarketHub } from './shared-market-hub';
import { DiscordDropNotifier } from './discord-webhook';
import { AutoTraderService } from './auto-trader';
import { DesktopUpdater } from './updater';
import { isWindowsUpdateLaunch, rememberRequestedUpdateRestart, shouldShowDesktopOnLaunch } from './update-launch';
import { parseExtensionMigrationJson } from './migration';
import { buildMobileTransferQr } from './mobile-transfer';
import type { AccountMode, AccountSnapshot, CatalogPayload, CockpitDrawerBounds, DesktopStatePayload, ViewportBounds } from '../shared/types';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'km-ext',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, allowServiceWorkers: false }
  }
]);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function resolvePaths() {
  const desktopRoot = path.resolve(import.meta.dirname, '..', '..');
  const extensionDir = app.isPackaged
    ? path.join(process.resourcesPath, 'extension')
    : path.join(desktopRoot, 'resources', 'extension');
  const preloadDir = path.join(desktopRoot, 'dist', 'preload');
  const rendererHtml = path.join(desktopRoot, 'dist', 'renderer', 'index.html');
  return { desktopRoot, extensionDir, preloadDir, rendererHtml };
}

function registerExtensionProtocol(extensionDir: string): void {
  protocol.handle('km-ext', async (req) => {
    const parsed = new URL(req.url);
    const rel = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
    const target = path.resolve(extensionDir, rel);
    if (!target.startsWith(extensionDir) || !fs.existsSync(target)) {
      return new Response('Not found', { status: 404 });
    }
    const resp = await net.fetch(pathToFileURL(target).href);
    const ext = path.extname(target).toLowerCase();
    const headers = new Headers(resp.headers);
    if (MIME_TYPES[ext]) headers.set('content-type', MIME_TYPES[ext]);
    return new Response(resp.body, { status: resp.status, headers });
  });
}

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;
let currentBounds: ViewportBounds | null = null;
let currentCockpitDrawer: CockpitDrawerBounds | null = null;
let miniMode = false;
let savedNormalBounds: Electron.Rectangle | null = null;

async function boot(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  const { desktopRoot, extensionDir, preloadDir, rendererHtml } = resolvePaths();
  registerExtensionProtocol(extensionDir);

  const userData = app.getPath('userData');
  const store = new AccountStore(userData, { asyncLocalPersist: true });
  const bridge = new ChromeBridge(store);
  const sharedHub = new SharedMarketHub(store);
  const discordNotifier = new DiscordDropNotifier(store);
  const powerTray = new PowerAndTrayManager();

  store.onStorageChanged((accountId, area, changes) => {
    if (area === 'local' && Array.isArray(changes.kmBestPulls?.newValue)) {
      void discordNotifier.handleBestPullsChange(accountId, changes.kmBestPulls.newValue);
    }
  });

  let stateTimer: NodeJS.Timeout | null = null;
  let schedulePushState = () => {};
  const views = new AccountViewsManager(
    extensionDir,
    path.join(preloadDir, 'kyara-preload.cjs'),
    path.join(preloadDir, 'cockpit-preload.cjs'),
    (url) => void shell.openExternal(url),
    () => schedulePushState()
  );

  const applyUiLanguage = (preference: unknown) => {
    const language = resolveLanguage(preference ?? 'auto', app.getLocale());
    views.setUiLanguage(language);
    powerTray.setUiLanguage(language);
  };
  applyUiLanguage(store.getConfig().uiLanguage);

  const buildSnapshot = (accountId: string): AccountSnapshot | null => {
    const acc = store.getAccount(accountId);
    if (!acc) return null;
    const raw = store.storageGet(accountId, 'local', [
      'settings',
      'kmDashboard',
      'kmBestPulls',
      'kmJournal',
      'kmCumulativeStats',
      'kmPinnedCards',
      'kmWishlist',
      'kmOwnedIds',
      'kmOwnedCounts'
    ]);
    const meta = views.getViewMeta(accountId);
    const dashboard = raw.kmDashboard || null;
    const isGuest = Boolean(dashboard?.isGuest);
    const needsLogin = Boolean(
      !dashboard ||
      dashboard.authenticated !== true ||
      isGuest ||
      /\/(login|connexion|auth)\b/i.test(meta.url)
    );
    return {
      account: acc,
      settings: raw.settings || {},
      dashboard,
      bestPulls: Array.isArray(raw.kmBestPulls) ? raw.kmBestPulls : [],
      journal: Array.isArray(raw.kmJournal) ? raw.kmJournal : [],
      cumulativeStats: raw.kmCumulativeStats || null,
      pinnedCards: Array.isArray(raw.kmPinnedCards) ? raw.kmPinnedCards : [],
      wishlist: Array.isArray(raw.kmWishlist) ? raw.kmWishlist : [],
      ownedIds: Array.isArray(raw.kmOwnedIds) ? raw.kmOwnedIds.map(Number).filter(Number.isFinite) : [],
      ownedCounts: raw.kmOwnedCounts && typeof raw.kmOwnedCounts === 'object' ? raw.kmOwnedCounts : {},
      url: meta.url,
      loading: meta.loading,
      busy: bridge.isGamesRunActive(accountId),
      gamesTabOpen: meta.gamesTabOpen,
      needsLogin,
      isGuest,
      lastError: meta.lastError
    };
  };

  const readCachedCatalog = (): CatalogPayload => {
    let best: { at: number; list: any[] } | null = null;
    for (const acc of store.getAccounts()) {
      const cached = store.storageGet(acc.id, 'local', 'kmCatalogCache').kmCatalogCache;
      if (cached && Array.isArray(cached.list) && cached.list.length > 0) {
        const at = Number(cached.at || 0);
        if (!best || at > best.at) {
          best = { at, list: cached.list };
        }
      }
    }
    return best ? { updatedAt: best.at, items: best.list } : { updatedAt: 0, items: [] };
  };

  const autoTrader = new AutoTraderService({
    baseDir: app.getPath('userData'),
    getConfig: () => store.getConfig().autoTrade!,
    getSnapshots: () => store.getAccounts().map((a) => buildSnapshot(a.id)).filter((s): s is AccountSnapshot => Boolean(s)),
    getCatalog: () => readCachedCatalog().items,
    sendCommand: (accountId, command) => bridge.handleRuntimeMessage(accountId, 'shell', command),
    setSisterShieldIds: (accountId, ids) => {
      const prev = store.storageGet(accountId, 'local', 'kmSisterNeededIds').kmSisterNeededIds;
      if (JSON.stringify(Array.isArray(prev) ? prev : []) !== JSON.stringify(ids)) {
        store.storageSet(accountId, 'local', { kmSisterNeededIds: ids });
      }
    },
    onStateChanged: () => schedulePushState()
  });

  const updater = new DesktopUpdater({
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
    onBeforeInstallQuit: () => {
      isQuitting = true;
      mainWindow?.removeAllListeners('close');
      store.flushPendingWrites();
      updater.dispose();
      autoTrader.dispose();
      bridge.dispose();
      powerTray.dispose();
      views.disposeAll();
    },
    onBeforeWindowsRestart: (version) => rememberRequestedUpdateRestart(userData, version),
    quitApp: () => app.exit(0),
    onStatus: (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('km:desktop:updater', status);
      }
    }
  });

  const buildPayload = (): DesktopStatePayload => ({
    appVersion: app.getVersion(),
    accounts: store.getAccounts().map((a) => buildSnapshot(a.id)).filter((s): s is AccountSnapshot => Boolean(s)),
    config: store.getConfig(),
    updater: updater.getStatus(),
    sharedHub: sharedHub.getStats(),
    autoTradeStatus: autoTrader.getStatus(),
    miniMode
  });

  const syncLayout = () => {
    const cfg = store.getConfig();
    const sel = cfg.selectedAccountId ? store.getAccount(cfg.selectedAccountId) : store.getAccounts()[0];
    views.layoutViewport(sel?.id || null, miniMode ? 'silent' : sel?.mode || 'silent', currentBounds, miniMode ? null : currentCockpitDrawer);
  };

  let applyMiniMode = (_enabled: boolean) => false;

  const pushStateNow = () => {
    const payload = buildPayload();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('km:desktop:state', payload);
    }
    powerTray.updateTraySummary(payload.accounts, {
      miniMode,
      onToggleMiniMode: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
          mainWindow.focus();
        }
        applyMiniMode(!miniMode);
      }
    });
    syncLayout();
  };

  schedulePushState = () => {
    if (stateTimer) return;
    stateTimer = setTimeout(() => {
      stateTimer = null;
      pushStateNow();
    }, 120);
  };

  bridge.attachHooks({
    getTargetWebContents: (accId, role) => views.getTargetWebContents(accId, role),
    ensureGamesWebContents: (accId) => views.ensureGamesWebContents(accId),
    closeGamesView: (accId) => views.closeGamesView(accId),
    getAllAccountWebContents: (accId) => views.getAllAccountWebContents(accId),
    openKyaraUrlForAccount: (accId, url) => {
      const acc = store.getAccount(accId);
      if (acc && acc.mode === 'silent') store.updateAccount(accId, { mode: 'hybrid' });
      store.updateConfig({ selectedAccountId: accId });
      if (url) views.navigateAccount(accId, url);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
      pushStateNow();
    },
    openExternalUrl: (url) => { if (/^https?:/i.test(url)) void shell.openExternal(url); },
    notify: (title, msg) => powerTray.showNotification(title, msg),
    onStateDirty: () => schedulePushState()
  });

  // Preload & Chrome shim IPC
  ipcMain.on('km:preload:get-context', (ev) => {
    const ctx = views.getContextByWebContentsId(ev.sender.id);
    ev.returnValue = ctx ? { ...ctx, extensionDir, version: app.getVersion() } : null;
  });
  ipcMain.handle('km:chrome:storage-get', (_e, p) => bridge.handleStorageGet(p.accountId, p.area, p.keys));
  ipcMain.handle('km:chrome:storage-set', (_e, p) => bridge.handleStorageSet(p.accountId, p.area, p.items));
  ipcMain.handle('km:chrome:storage-remove', (_e, p) => bridge.handleStorageRemove(p.accountId, p.area, p.keys));
  ipcMain.handle('km:chrome:runtime-send-message', (_e, p) => bridge.handleRuntimeMessage(p.accountId, p.role, p.message));
  ipcMain.on('km:chrome:runtime-reply', (_e, p) => bridge.resolveReply(p.reqId, p.response, p.error));
  ipcMain.handle('km:chrome:tabs-create', (_e, p) => bridge.handleTabsCreate(p.accountId, p.url));
  ipcMain.handle('km:hub:get-cache', (_e, p) => sharedHub.get(p.accountId, p.path));
  ipcMain.handle('km:hub:put-cache', (_e, p) => sharedHub.put(p.accountId, p.path, p.data));

  const patchSettings = (accId: string, patch: Record<string, any>) => {
    const cur = store.storageGet(accId, 'local', 'settings').settings || {};
    store.storageSet(accId, 'local', { settings: { ...cur, ...patch } });
  };

  // Desktop shell IPC
  ipcMain.handle('km:desktop:get-state', () => buildPayload());
  ipcMain.handle('km:desktop:create-account', (_e, p) => {
    const acc = store.createAccount(String(p?.name || ''), p?.mode);
    views.ensureAccountView(acc.id);
    pushStateNow();
    return acc;
  });
  ipcMain.handle('km:desktop:update-account', (_e, p: { id: string; patch: { name?: string; mode?: AccountMode } }) => {
    const prev = store.getAccount(p.id);
    const updated = store.updateAccount(p.id, p.patch || {});
    if (updated && prev && p.patch?.mode && p.patch.mode !== prev.mode) {
      if (p.patch.mode === 'manual') {
        const curMaster = Boolean(store.storageGet(p.id, 'local', 'settings').settings?.masterEnabled);
        store.storageSet(p.id, 'session', { kmPrevMasterEnabled: curMaster });
        patchSettings(p.id, { masterEnabled: false });
      } else if (prev.mode === 'manual') {
        const prevMaster = store.storageGet(p.id, 'session', 'kmPrevMasterEnabled').kmPrevMasterEnabled;
        if (typeof prevMaster === 'boolean') patchSettings(p.id, { masterEnabled: prevMaster });
      }
    }
    pushStateNow();
    return updated;
  });
  ipcMain.handle('km:desktop:delete-account', (_e, p) => {
    const targetId = String(p?.id || '');
    const ok = store.deleteAccount(targetId);
    if (ok) {
      views.removeAccountViews(targetId);
      if (currentCockpitDrawer?.accountId === targetId) currentCockpitDrawer = null;
    }
    pushStateNow();
    return ok;
  });
  ipcMain.handle('km:desktop:select-account', (_e, p) => {
    store.updateConfig({ selectedAccountId: p.id });
    pushStateNow();
  });
  ipcMain.handle('km:desktop:update-config', (_e, p) => {
    const cfg = store.updateConfig(p?.patch || {});
    applyUiLanguage(cfg.uiLanguage);
    powerTray.setPreventSleep(cfg.preventSleep);
    powerTray.setLaunchAtLogin(Boolean(cfg.launchAtLogin));
    pushStateNow();
    return cfg;
  });
  ipcMain.handle('km:desktop:patch-settings', (_e, p) => {
    patchSettings(p.accountId, p.patch || {});
    pushStateNow();
  });
  ipcMain.handle('km:desktop:account-command', (_e, p) => bridge.handleRuntimeMessage(p.accountId, 'shell', p.command));
  ipcMain.handle('km:desktop:navigate-account', (_e, p) => views.navigateAccount(p.accountId, p.url));
  ipcMain.handle('km:desktop:reload-account', (_e, p) => views.reloadAccount(p.accountId));
  ipcMain.handle('km:desktop:pause-all', () => {
    for (const a of store.getAccounts()) patchSettings(a.id, { masterEnabled: false });
    pushStateNow();
  });
  ipcMain.handle('km:desktop:resume-all', () => {
    for (const a of store.getAccounts()) {
      if (a.mode !== 'manual') patchSettings(a.id, { masterEnabled: true });
    }
    pushStateNow();
  });
  ipcMain.handle('km:desktop:set-viewport-bounds', (_e, bounds: ViewportBounds | null) => {
    currentBounds = bounds;
    syncLayout();
  });
  ipcMain.handle('km:desktop:set-cockpit-drawer', (_e, drawer: CockpitDrawerBounds | null) => {
    currentCockpitDrawer = drawer;
    syncLayout();
  });
  ipcMain.handle('km:desktop:get-catalog', (): CatalogPayload => readCachedCatalog());
  ipcMain.handle('km:desktop:run-auto-trades', () => autoTrader.runCycle({ manual: true }));
  ipcMain.handle('km:desktop:check-updates', () => updater.checkNow());
  ipcMain.handle('km:desktop:install-update', () => updater.installNow());
  ipcMain.handle('km:desktop:open-external', (_e, url: string) => {
    if (typeof url === 'string' && url.startsWith('https://github.com/H1B0B0/kyara-manager')) {
      void shell.openExternal(url);
    }
  });
  ipcMain.handle('km:desktop:test-discord', (_e, patch) => discordNotifier.sendTestDrop(patch));
  ipcMain.handle('km:desktop:set-mini-mode', (_e, p) => applyMiniMode(Boolean(p?.enabled)));
  ipcMain.handle('km:desktop:build-mobile-transfer-qr', (_e, p) =>
    buildMobileTransferQr(store, { includeDiscord: p?.includeDiscord !== false })
  );
  ipcMain.handle('km:desktop:import-extension-config', (_e, p) => {
    const targetId = String(p?.accountId || store.getConfig().selectedAccountId || '');
    const acc = store.getAccount(targetId);
    if (!acc) return { ok: false, message: 'Compte cible introuvable.' };
    const parsed = parseExtensionMigrationJson(String(p?.rawJson || ''));
    if (!parsed.ok) return { ok: false, message: 'error' in parsed ? parsed.error : 'JSON invalide.' };
    const snap = buildSnapshot(acc.id);
    const curSettings = store.storageGet(acc.id, 'local', 'settings').settings || {};
    const nextSettings = {
      ...curSettings,
      ...parsed.settings,
      masterEnabled: snap?.needsLogin ? false : Boolean(curSettings.masterEnabled)
    };
    const items: Record<string, any> = { settings: nextSettings };
    if (parsed.pinnedCards.length > 0) items.kmPinnedCards = parsed.pinnedCards;
    if (parsed.wishlist.length > 0) items.kmWishlist = parsed.wishlist;
    store.storageSet(acc.id, 'local', items);
    pushStateNow();
    return {
      ok: true,
      message: `Importé sur ${acc.name} (${parsed.pinnedCards.length} carte(s) protégée(s), ${parsed.wishlist.length} envie(s)).`
    };
  });

  const iconFile = fs.existsSync(path.join(desktopRoot, 'resources', 'icon.png'))
    ? path.join(desktopRoot, 'resources', 'icon.png')
    : path.join(extensionDir, 'icons', 'icon-128.png');

  const showOnLaunch = !app.isPackaged || shouldShowDesktopOnLaunch(userData, app.getVersion(), process.platform, process.argv);
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1020,
    minHeight: 680,
    title: 'Kyara Manager Desktop',
    backgroundColor: '#050507',
    icon: iconFile,
    show: showOnLaunch,
    paintWhenInitiallyHidden: showOnLaunch,
    webPreferences: {
      preload: path.join(preloadDir, 'shell-preload.cjs'),
      contextIsolation: true,
      sandbox: false,
      backgroundThrottling: true
    }
  });

  const notifyWindowVisibility = (visible: boolean) => {
    views.setWindowVisible(visible);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('km:desktop:window-visibility', visible);
    }
  };
  mainWindow.on('hide', () => notifyWindowVisibility(false));
  mainWindow.on('minimize', () => notifyWindowVisibility(false));
  mainWindow.on('show', () => notifyWindowVisibility(true));
  mainWindow.on('restore', () => notifyWindowVisibility(true));

  applyMiniMode = (enabled: boolean) => {
    miniMode = Boolean(enabled);
    if (!mainWindow || mainWindow.isDestroyed()) return miniMode;
    if (miniMode) {
      savedNormalBounds = mainWindow.getBounds();
      currentCockpitDrawer = null;
      for (const a of store.getAccounts()) {
        if (a.mode !== 'silent') store.updateAccount(a.id, { mode: 'silent' });
      }
      mainWindow.setMinimumSize(320, 420);
      mainWindow.setSize(368, 560);
      mainWindow.setAlwaysOnTop(true, 'floating');
    } else {
      mainWindow.setAlwaysOnTop(false);
      mainWindow.setMinimumSize(1020, 680);
      if (savedNormalBounds) {
        mainWindow.setBounds(savedNormalBounds);
        savedNormalBounds = null;
      } else {
        mainWindow.setSize(1440, 920);
      }
    }
    pushStateNow();
    return miniMode;
  };

  views.attachWindow(mainWindow);
  views.setWindowVisible(mainWindow.isVisible());
  for (const acc of store.getAccounts()) {
    views.ensureAccountView(acc.id);
  }
  powerTray.setPreventSleep(store.getConfig().preventSleep);
  powerTray.setLaunchAtLogin(Boolean(store.getConfig().launchAtLogin));
  powerTray.setupTray({
    iconPath: iconFile,
    getWindow: () => mainWindow,
    onPauseAll: () => { for (const a of store.getAccounts()) patchSettings(a.id, { masterEnabled: false }); pushStateNow(); },
    onResumeAll: () => { for (const a of store.getAccounts()) { if (a.mode !== 'manual') patchSettings(a.id, { masterEnabled: true }); } pushStateNow(); },
    onQuit: () => { isQuitting = true; app.quit(); }
  });

  mainWindow.on('close', (ev) => {
    if (!isQuitting && store.getConfig().minimizeToTray) {
      ev.preventDefault();
      mainWindow?.hide();
    }
  });

  app.on('second-instance', (_event, argv) => {
    if (app.isPackaged && isWindowsUpdateLaunch(process.platform, argv)) return;
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  await mainWindow.loadFile(rendererHtml);
  notifyWindowVisibility(mainWindow.isVisible());
  bridge.startScheduler();
  autoTrader.start();
  updater.start();
  pushStateNow();

  app.on('before-quit', () => {
    isQuitting = true;
    store.flushPendingWrites();
    updater.dispose();
    autoTrader.dispose();
    bridge.dispose();
    powerTray.dispose();
    views.disposeAll();
  });
}

void app.whenReady().then(boot);
app.on('window-all-closed', () => {
  if (isQuitting || process.platform !== 'darwin') app.quit();
});
