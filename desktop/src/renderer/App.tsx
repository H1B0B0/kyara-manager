import { accountBoosterCommand } from './account-boosters';
import { useDesktopLocale } from './locale';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AccountMode,
  CatalogPayload,
  CockpitDrawerBounds,
  DesktopStatePayload,
  DiscordConfig,
  MobileTransferQrPayload,
  UpdaterStatus,
  ViewportBounds
} from '../shared/types';
import { SilentDashboard, type SilentTab } from './SilentDashboard';
import { HybridViewport } from './HybridViewport';
import { AccountCockpit } from './AccountCockpit';
import { extractAccountMetrics, normalizeKyaraAssetUrl } from './dashboard-metrics';
import { UpdateOverlay } from './UpdateOverlay';
import { DiscordModal } from './DiscordModal';
import { MobileTransferModal } from './MobileTransferModal';
import { QuickGuideModal } from './QuickGuideModal';
import { Topbar, type DesktopTheme } from './Topbar';
import { AccountsSidebar } from './AccountsSidebar';
import { PreferencesModal } from './PreferencesModal';
import { AddAccountModal, DeleteAccountModal, RenameAccountModal } from './AccountModals';
import { OnboardingHero } from './OnboardingHero';
import { MiniCompanionView } from './MiniCompanionView';
import { CardFoilModal, type InspectableCard } from './CardFoilModal';
import { DropToastHost } from './DropToastHost';
import { buildCommandItems, CommandPalette } from './CommandPalette';
import { isSoundEnabled, setSoundEnabled } from './sound-fx';

const RELEASES_FALLBACK_URL = 'https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest';

declare global {
  interface Window {
    kyaraDesktop: {
      getState: () => Promise<DesktopStatePayload>;
      getCatalog: () => Promise<CatalogPayload>;
      runAutoTrades: () => Promise<any>;
      createAccount: (name: string, mode?: AccountMode) => Promise<any>;
      updateAccount: (id: string, patch: { name?: string; mode?: AccountMode }) => Promise<any>;
      deleteAccount: (id: string) => Promise<boolean>;
      selectAccount: (id: string) => Promise<void>;
      updateConfig: (patch: any) => Promise<any>;
      patchAccountSettings: (accountId: string, patch: Record<string, any>) => Promise<void>;
      sendAccountCommand: (accountId: string, command: Record<string, any>) => Promise<any>;
      navigateAccount: (accountId: string, url: string) => Promise<void>;
      reloadAccount: (accountId: string) => Promise<void>;
      pauseAllAccounts: () => Promise<void>;
      resumeAllAccounts: () => Promise<void>;
      setViewportBounds: (bounds: ViewportBounds | null) => Promise<void>;
      setCockpitDrawer: (drawer: CockpitDrawerBounds | null) => Promise<void>;
      checkUpdates: () => Promise<UpdaterStatus>;
      installUpdateNow: () => Promise<boolean>;
      openExternal: (url: string) => Promise<void>;
      testDiscordWebhook: (config?: Partial<DiscordConfig>) => Promise<{ ok: boolean; message: string }>;
      setMiniMode: (enabled: boolean) => Promise<boolean>;
      importExtensionConfig: (accountId: string, rawJson: string) => Promise<{ ok: boolean; message: string }>;
      buildMobileTransferQr: (opts?: { includeDiscord?: boolean }) => Promise<MobileTransferQrPayload>;
      onStateChanged: (cb: (payload: DesktopStatePayload) => void) => () => void;
      onUpdaterChanged: (cb: (status: UpdaterStatus) => void) => () => void;
      onWindowVisibilityChanged: (cb: (visible: boolean) => void) => () => void;
      onOpenGame?: (cb: () => void) => () => void;
    };
  }
}

export const App: React.FC = () => {
  const { t, locale } = useDesktopLocale();
  const [data, setData] = useState<DesktopStatePayload | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [renamingAcc, setRenamingAcc] = useState<{ id: string; name: string } | null>(null);
  const [deletingAcc, setDeletingAcc] = useState<{ id: string; name: string } | null>(null);
  const [showPrefsModal, setShowPrefsModal] = useState(false);
  const [showDiscordModal, setShowDiscordModal] = useState(false);
  const [showMobileTransferModal, setShowMobileTransferModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [settingsDrawerAccountId, setSettingsDrawerAccountId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SilentTab>('accounts');
  // On launch follow the saved play mode. Navigation itself must never change the pilot.
  const [surface, setSurface] = useState<'dashboard' | 'cockpit' | null>(null);
  const [accountScope, setAccountScope] = useState<'all' | 'single'>('all');
  const [theme, setTheme] = useState<DesktopTheme>(() => {
    try {
      return localStorage.getItem('km-desktop-theme') === 'alabaster' ? 'alabaster' : 'kyara';
    } catch {
      return 'kyara';
    }
  });
  const [inspectedCard, setInspectedCard] = useState<InspectableCard | null>(null);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('km-desktop-theme', theme);
    } catch {}
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'kyara' ? 'alabaster' : 'kyara'));
  }, []);

  useEffect(() => {
    const api = window.kyaraDesktop;
    if (!api) return;
    void api.getState().then(setData);
    const unsubState = api.onStateChanged(setData);
    const unsubGame = api.onOpenGame?.(() => {
      setSettingsDrawerAccountId(null);
      setAccountScope('single');
      setSurface(null);
    });
    const unsubUpd = api.onUpdaterChanged((updater) => {
      setData((prev) => (prev ? { ...prev, updater } : prev));
    });
    return () => {
      unsubState();
      unsubGame?.();
      unsubUpd();
    };
  }, []);

  const setBounds = useCallback((b: ViewportBounds | null) => {
    void window.kyaraDesktop?.setViewportBounds(b);
  }, []);

  const setDrawerBounds = useCallback((drawer: CockpitDrawerBounds | null) => {
    void window.kyaraDesktop?.setCockpitDrawer(drawer);
  }, []);

  const selected =
    data?.accounts.find((a) => a.account.id === data.config.selectedAccountId) || data?.accounts[0];

  const rareGallery = useMemo<InspectableCard[]>(() => {
    const accountsList = accountScope === 'single' && selected ? [selected] : data?.accounts || [];
    const seen = new Set<string>();
    const list: Array<InspectableCard & { pulledAt: number }> = [];
    for (const snap of accountsList) {
      const pulls = snap.bestPulls.length ? snap.bestPulls : snap.dashboard?.bestPulls || [];
      for (const p of pulls) {
        if (p?.rarity !== 'M' && p?.rarity !== 'L' && p?.rarity !== 'E' && p?.rarity !== 'R') continue;
        const name = String(p.name || 'Carte rare');
        const key = `${p.rarity}:${name}:${accountsList.length >= 2 ? snap.account.name : ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          name,
          rarity: p.rarity,
          image: normalizeKyaraAssetUrl(p.image),
          medianPrice: typeof p.medianPrice === 'number' ? p.medianPrice : null,
          packName: p.packName || null,
          series: p.series || null,
          accountName: accountsList.length >= 2 ? snap.account.name : null,
          pulledAt: Number(p.pulledAt || 0)
        });
      }
    }
    const rarityOrder = { M: 0, L: 1, E: 2, R: 3 };
    return list
      .sort((a, b) => rarityOrder[a.rarity] - rarityOrder[b.rarity] || b.pulledAt - a.pulledAt)
      .slice(0, 40)
      .map(({ pulledAt: _ts, ...card }) => card);
  }, [data?.accounts, accountScope, selected]);

  const toggleSound = useCallback(() => {
    setSoundEnabledState((cur) => {
      const next = !cur;
      setSoundEnabled(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!data) return;
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'k' && !data.miniMode) {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      } else if (key === 'm') {
        e.preventDefault();
        void window.kyaraDesktop?.setMiniMode(!data.miniMode);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [data]);

  const showDashboard = useCallback((tab: SilentTab) => {
    setSurface('dashboard');
    setSettingsDrawerAccountId(null);
    setActiveTab(tab);
  }, []);

  const openAccountLogin = useCallback(async (id: string) => {
    const account = data?.accounts.find((snap) => snap.account.id === id)?.account;
    if (!account) return;
    setSettingsDrawerAccountId(null);
    setAccountScope('single');
    await window.kyaraDesktop.selectAccount(id);
    if (account.mode === 'silent') await window.kyaraDesktop.updateAccount(id, { mode: 'hybrid' });
    setSurface(null);
  }, [data?.accounts]);

  const commandItems = useMemo(() => {
    if (!data) return [];
    const active = data.accounts.filter((a) => !a.needsLogin && !a.isGuest && a.settings?.masterEnabled && a.account.mode !== 'manual').length;
    return buildCommandItems({
      accounts: data.accounts,
      rareGallery,
      activeCount: active,
      soundEnabled,
      onNavigateTab: showDashboard,
      onToggleMiniMode: () => void window.kyaraDesktop.setMiniMode(!data.miniMode),
      onToggleAllActive: () => {
        if (active > 0) void window.kyaraDesktop.pauseAllAccounts();
        else void window.kyaraDesktop.resumeAllAccounts();
      },
      onRunAutoTrades: () => void window.kyaraDesktop.runAutoTrades(),
      onOpenPreferences: () => setShowPrefsModal(true),
      onOpenDiscord: () => setShowDiscordModal(true),
      onAddAccount: () => setShowAddModal(true),
      onCheckUpdates: () => {
        setUpdateModalOpen(true);
        void window.kyaraDesktop.checkUpdates();
      },
      onToggleSound: toggleSound,
      onConnectAccount: openAccountLogin,
      onOpenAccountSettings: (id) => {
        showDashboard('accounts');
        void window.kyaraDesktop.selectAccount(id);
        setSettingsDrawerAccountId(id);
      },
      onRefreshAccount: (id) => void window.kyaraDesktop.sendAccountCommand(id, { type: 'km:cmd:refresh' }),
      onInspectCard: (card) => setInspectedCard(card),
      onOpenAdvent: selected
        ? () => {
            openAccountLogin(selected.account.id);
            void window.kyaraDesktop.navigateAccount(selected.account.id, 'https://kyara.games/avent');
          }
        : undefined
    }, t, locale);
  }, [data, rareGallery, soundEnabled, selected, toggleSound, openAccountLogin, showDashboard, t, locale]);

  useEffect(() => {
    if (!data || !settingsDrawerAccountId) return;
    const exists = data.accounts.some((a) => a.account.id === settingsDrawerAccountId);
    if (!exists) setSettingsDrawerAccountId(null);
  }, [data, settingsDrawerAccountId]);

  if (!data) {
    return <div className="desktop-shell" style={{ padding: 24 }}>{t('app.loading')}</div>;
  }

  const updater = data.updater;
  const activeCount = data.accounts.filter((a) => !a.needsLogin && !a.isGuest && a.settings?.masterEnabled && a.account.mode !== 'manual').length;
  const showGame = surface === null && selected && selected.account.mode !== 'silent';
  const isFirstTimeOnboarding =
    data.accounts.length === 0 ||
    (surface !== 'cockpit' && data.accounts.every((a) => a.isGuest || (a.needsLogin && !extractAccountMetrics(a).synced)));
  const anyModalOpen =
    showAddModal ||
    Boolean(renamingAcc) ||
    Boolean(deletingAcc) ||
    showPrefsModal ||
    showDiscordModal ||
    showMobileTransferModal ||
    showGuideModal ||
    releaseNotesOpen ||
    showCommandPalette ||
    Boolean(inspectedCard) ||
    updateModalOpen ||
    updater.status === 'installing';

  const handleConnectFirstAccount = async () => {
    if (data.accounts.length > 0) {
      openAccountLogin(data.accounts[0].account.id);
      return;
    }
    await window.kyaraDesktop.createAccount(t('common.accountDefault'), 'hybrid');
    setSurface(null);
  };

  const handleCreateAccount = async () => {
    const label = newAccName.trim() || t('app.accountNumber', { number: data.accounts.length + 1 });
    setSettingsDrawerAccountId(null);
    await window.kyaraDesktop.createAccount(label, 'hybrid');
    setSurface(null);
    setNewAccName('');
    setShowAddModal(false);
  };

  if (data.miniMode) {
    return (
      <MiniCompanionView
        onConnectAccount={(id) => { openAccountLogin(id); void window.kyaraDesktop.setMiniMode(false); }}
        onInspectCard={(card) => { setInspectedCard(card); void window.kyaraDesktop.setMiniMode(false); }}
        accounts={data.accounts}
        activeCount={activeCount}
        onExpand={() => void window.kyaraDesktop.setMiniMode(false)}
        onPauseAll={() => void window.kyaraDesktop.pauseAllAccounts()}
        onResumeAll={() => void window.kyaraDesktop.resumeAllAccounts()}
        onToggleAccountMaster={(id, next) => void window.kyaraDesktop.patchAccountSettings(id, { masterEnabled: next })}
      />
    );
  }

  const sendScopeCommand = async (type: 'km:cmd:open-recommended' | 'km:cmd:refresh') => {
    const targets = accountScope === 'single' && selected ? [selected] : data.accounts;
    const results = await Promise.allSettled(targets.flatMap(snap => {
      if (snap.needsLogin || snap.isGuest || snap.busy) return [];
      const command = type === 'km:cmd:refresh' ? { type } : accountBoosterCommand(snap);
      return command ? [window.kyaraDesktop.sendAccountCommand(snap.account.id, command)] : [];
    }));
    if (!results.some(result => result.status === 'fulfilled' && result.value?.ok)) {
      throw new Error(t('content.dashboard.error'));
    }
  };

  const showSilentTabs = !isFirstTimeOnboarding && !showGame && surface !== 'cockpit';

  const openCockpit = async (id: string) => {
    setSettingsDrawerAccountId(null);
    setAccountScope('single');
    if (id !== selected?.account.id) await window.kyaraDesktop.selectAccount(id);
    setSurface('cockpit');
  };

  return (
    <div className="desktop-shell">
      <Topbar
        appVersion={data.appVersion}
        accountsCount={data.accounts.length}
        activeCount={activeCount}
        isOnboarding={isFirstTimeOnboarding}
        showTabs={showSilentTabs}
        activeTab={activeTab}
        theme={theme}
        discordEnabled={Boolean(data.config.discord?.enabled)}
        soundEnabled={soundEnabled}
        updater={updater}
        onTabChange={showDashboard}
        onToggleTheme={toggleTheme}
        onAddAccount={() => setShowAddModal(true)}
        onToggleMiniMode={() => void window.kyaraDesktop.setMiniMode(true)}
        onToggleSound={toggleSound}
        onOpenCommandPalette={() => setShowCommandPalette(true)}
        onOpenGuide={() => setShowGuideModal(true)}
        onOpenPreferences={() => setShowPrefsModal(true)}
        onClickUpdater={() => setUpdateModalOpen(true)}
        onReleaseNotesOpenChange={setReleaseNotesOpen}
      />

      <div className="workspace">
        {!isFirstTimeOnboarding && (
          <AccountsSidebar
            accounts={data.accounts}
            selectedAccountId={selected?.account.id || null}
            accountScope={accountScope}
            canShowOverview={showSilentTabs}
            activeCount={activeCount}
            onAddAccount={() => setShowAddModal(true)}
            onToggleAll={() => void (activeCount > 0 ? window.kyaraDesktop.pauseAllAccounts() : window.kyaraDesktop.resumeAllAccounts())}
            onSelectAllAccounts={() => {
              showDashboard(showSilentTabs ? activeTab : 'accounts');
              setAccountScope('all');
            }}
            onSelectAccount={(id) => {
              if (showSilentTabs) setSurface('dashboard');
              setSettingsDrawerAccountId((openId) => openId ? id : null);
              setAccountScope('single');
              void window.kyaraDesktop.selectAccount(id);
            }}
            onRenameAccount={setRenamingAcc}
            onRequestDeleteAccount={setDeletingAcc}
            onToggleMiniMode={() => void window.kyaraDesktop.setMiniMode(true)}
          />
        )}

        <main className="main-area">
          {selected && surface === 'cockpit' ? (
            <AccountCockpit
              snapshot={selected}
              modalOpen={anyModalOpen}
              onBackToDashboard={() => showDashboard('accounts')}
              onOpenGame={openAccountLogin}
              onManageTrades={data.accounts.length > 1 ? () => {
                setAccountScope('all');
                showDashboard('collections');
              } : undefined}
              onDrawerBounds={setDrawerBounds}
            />
          ) : selected && showGame ? (
            <HybridViewport
              snapshot={selected}
              modalOpen={anyModalOpen}
              onBackToDashboard={() => showDashboard('accounts')}
              onOpenCockpit={() => void openCockpit(selected.account.id)}
              onChangeMode={(id, mode) => void window.kyaraDesktop.updateAccount(id, { mode })}
              onPatchSettings={(id, patch) => void window.kyaraDesktop.patchAccountSettings(id, patch)}
              onReload={(id) => void window.kyaraDesktop.reloadAccount(id)}
              onRefresh={(id) => void window.kyaraDesktop.sendAccountCommand(id, { type: 'km:cmd:refresh' })}
              onBounds={setBounds}
            />
          ) : isFirstTimeOnboarding ? (
            <OnboardingHero onConnectFirstAccount={() => void handleConnectFirstAccount()} />
          ) : (
            <SilentDashboard
              accounts={data.accounts}
              activeTab={activeTab}
              selectedAccountId={selected?.account.id || null}
              accountScope={accountScope}
              settingsDrawerAccountId={settingsDrawerAccountId}
              modalOpen={anyModalOpen}
              sharedHub={data.sharedHub}
              autoTradeConfig={data.config.autoTrade}
              autoTradeStatus={data.autoTradeStatus}
              onTabChange={showDashboard}
              onInspectCard={setInspectedCard}
              onSelectAccount={(id) => {
                setSurface('dashboard');
                setAccountScope('single');
                void window.kyaraDesktop.selectAccount(id);
              }}
              onOpenCockpit={openCockpit}
              onPatchSettings={(id, patch) => void window.kyaraDesktop.patchAccountSettings(id, patch)}
              onSendCommand={(id, cmd) => void window.kyaraDesktop.sendAccountCommand(id, cmd)}
              onOpenSettings={(id) => setSettingsDrawerAccountId((cur) => (cur === id ? null : id))}
              onCloseSettings={() => setSettingsDrawerAccountId(null)}
              onConnectAccount={openAccountLogin}
              onDrawerBounds={setDrawerBounds}
              onLoadCatalog={() => window.kyaraDesktop.getCatalog()}
              onUpdateAutoTrade={(patch) =>
                void window.kyaraDesktop.updateConfig({
                  autoTrade: { ...(data.config.autoTrade || {}), ...patch }
                })
              }
              onRunAutoTrades={() => void window.kyaraDesktop.runAutoTrades()}
              onOpenReadyBoosters={() => sendScopeCommand('km:cmd:open-recommended')}
              onSyncScope={() => sendScopeCommand('km:cmd:refresh')}
            />
          )}
        </main>
      </div>

      {showAddModal && (
        <AddAccountModal
          defaultPlaceholder={t('app.accountExample', { number: data.accounts.length + 1 })}
          value={newAccName}
          onChange={setNewAccName}
          onConfirm={() => void handleCreateAccount()}
          onClose={() => setShowAddModal(false)}
        />
      )}
      {renamingAcc && (
        <RenameAccountModal
          name={renamingAcc.name}
          onChange={(name) => setRenamingAcc({ ...renamingAcc, name })}
          onSave={() => {
            if (renamingAcc.name.trim()) {
              void window.kyaraDesktop.updateAccount(renamingAcc.id, { name: renamingAcc.name.trim() });
            }
            setRenamingAcc(null);
          }}
          onClose={() => setRenamingAcc(null)}
        />
      )}
      {deletingAcc && (
        <DeleteAccountModal
          accountName={deletingAcc.name}
          onConfirm={() => {
            void window.kyaraDesktop.deleteAccount(deletingAcc.id);
            setDeletingAcc(null);
          }}
          onClose={() => setDeletingAcc(null)}
        />
      )}
      {showPrefsModal && (
        <PreferencesModal
          appVersion={data.appVersion}
          config={data.config}
          accounts={data.accounts}
          updater={updater}
          onTogglePreventSleep={(preventSleep) => void window.kyaraDesktop.updateConfig({ preventSleep })}
          onToggleLaunchAtLogin={(launchAtLogin) => void window.kyaraDesktop.updateConfig({ launchAtLogin })}
          onToggleMinimizeToTray={(minimizeToTray) => void window.kyaraDesktop.updateConfig({ minimizeToTray })}
          onImportExtensionConfig={(accountId, rawJson) => window.kyaraDesktop.importExtensionConfig(accountId, rawJson)}
          onOpenDiscord={() => {
            setShowPrefsModal(false);
            setShowDiscordModal(true);
          }}
          onOpenMobileTransfer={() => {
            setShowPrefsModal(false);
            setShowMobileTransferModal(true);
          }}
          onCheckUpdates={() => {
            setShowPrefsModal(false);
            setUpdateModalOpen(true);
            void window.kyaraDesktop.checkUpdates();
          }}
          onClose={() => setShowPrefsModal(false)}
        />
      )}
      {showGuideModal && <QuickGuideModal onClose={() => setShowGuideModal(false)} />}
      {showDiscordModal && (
        <DiscordModal
          initial={data.config.discord}
          onSave={(discord) => void window.kyaraDesktop.updateConfig({ discord })}
          onTest={(discord) => window.kyaraDesktop.testDiscordWebhook(discord)}
          onClose={() => setShowDiscordModal(false)}
        />
      )}
      {showMobileTransferModal && (
        <MobileTransferModal
          onBuildQr={(opts) => window.kyaraDesktop.buildMobileTransferQr(opts)}
          onClose={() => setShowMobileTransferModal(false)}
        />
      )}
      {(updateModalOpen || updater.status === 'installing') && (
        <UpdateOverlay
          updater={updater}
          onInstallNow={() => void window.kyaraDesktop.installUpdateNow()}
          onCheckAgain={() => void window.kyaraDesktop.checkUpdates()}
          onOpenRelease={() => void window.kyaraDesktop.openExternal(updater.releaseUrl || RELEASES_FALLBACK_URL)}
          onDismiss={() => setUpdateModalOpen(false)}
        />
      )}
      <CardFoilModal
        card={inspectedCard}
        gallery={rareGallery}
        onSelectCard={setInspectedCard}
        onClose={() => setInspectedCard(null)}
      />
      <CommandPalette
        open={showCommandPalette}
        items={commandItems}
        onClose={() => setShowCommandPalette(false)}
      />
      <DropToastHost
        accounts={data.accounts}
        soundEnabled={soundEnabled}
        onInspectCard={setInspectedCard}
      />
    </div>
  );
};
