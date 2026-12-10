import React from 'react';
import brandIcon from '../../../icons/icon-48.png';
import {
  Activity,
  BarChart3,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Search,
  Settings,
  Sun,
  Volume2,
  VolumeX
} from 'lucide-react';
import type { UpdaterStatus } from '../shared/types';
import type { SilentTab } from './SilentDashboard';
import { UpdateTopbarPill } from './UpdateOverlay';
import { DesktopReleaseNotes } from './DesktopReleaseNotes';

export type DesktopTheme = 'kyara' | 'alabaster';

interface TopbarProps {
  appVersion: string;
  accountsCount: number;
  activeCount: number;
  isOnboarding: boolean;
  showTabs: boolean;
  activeTab: SilentTab;
  theme: DesktopTheme;
  discordEnabled: boolean;
  soundEnabled: boolean;
  updater: UpdaterStatus;
  onTabChange: (tab: SilentTab) => void;
  onToggleTheme: () => void;
  onAddAccount: () => void;
  onResumeAll: () => void;
  onPauseAll: () => void;
  onToggleMiniMode: () => void;
  onToggleSound: () => void;
  onOpenCommandPalette: () => void;
  onOpenGuide: () => void;
  onOpenPreferences: () => void;
  onClickUpdater: () => void;
}

const TAB_ORDER: SilentTab[] = ['accounts', 'collections', 'activity', 'economy'];

/** 10/10 Frosted glass top command bar with centered pill navigation and theme toggle. */
export const Topbar: React.FC<TopbarProps> = ({
  appVersion,
  accountsCount,
  activeCount,
  isOnboarding,
  showTabs,
  activeTab,
  theme,
  discordEnabled,
  soundEnabled,
  updater,
  onTabChange,
  onToggleTheme,
  onAddAccount,
  onResumeAll,
  onPauseAll,
  onToggleMiniMode,
  onToggleSound,
  onOpenCommandPalette,
  onOpenGuide,
  onOpenPreferences,
  onClickUpdater
}) => {
  const isMulti = accountsCount >= 2;
  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent);

  const tabs: Array<{ id: SilentTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'accounts',
      label: isMulti ? 'Mes comptes' : 'Mon compte',
      icon: <LayoutDashboard size={13.5} aria-hidden="true" />
    },
    {
      id: 'collections',
      label: isMulti ? 'Collections' : 'Ma collection',
      icon: <Layers size={13.5} aria-hidden="true" />
    },
    {
      id: 'activity',
      label: 'Activité & Échanges',
      icon: <Activity size={13.5} aria-hidden="true" />
    },
    {
      id: 'economy',
      label: 'Économie',
      icon: <BarChart3 size={13.5} aria-hidden="true" />
    }
  ];

  const handleTabsKeyDown = (e: React.KeyboardEvent) => {
    const idx = TAB_ORDER.indexOf(activeTab);
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TAB_ORDER.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TAB_ORDER.length - 1;
    if (nextIdx < 0) return;
    e.preventDefault();
    const target = TAB_ORDER[nextIdx];
    onTabChange(target);
    document.getElementById(`tab-${target}`)?.focus();
  };

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <img className="brand-badge" src={brandIcon} alt="" />
        <span className="topbar__title">Kyara Desktop</span>
        <DesktopReleaseNotes installedVersion={appVersion} />
      </div>

      {showTabs && (
        <nav
          className="topbar-tabs"
          role="tablist"
          aria-label="Vues Desktop"
          onKeyDown={handleTabsKeyDown}
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-label={tab.label}
                title={tab.label}
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                className={`topbar-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => onTabChange(tab.id)}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <div className="topbar__controls">
        {!isOnboarding && (
          <span
            className={`topbar-active-pill ${activeCount === 0 ? 'is-paused' : ''}`}
            title={isMulti ? 'Comptes actifs en pilote automatique' : 'État du pilote automatique'}
          >
            <span className="topbar-active-pill__dot" aria-hidden="true" />
            {isMulti ? `${activeCount}/${accountsCount} actifs` : activeCount > 0 ? 'Actif' : 'En pause'}
          </span>
        )}

        {isMulti && (
          <button
            type="button"
            className="btn btn--sm btn--subtle topbar-action"
            onClick={activeCount > 0 ? onPauseAll : onResumeAll}
            title={activeCount > 0 ? 'Mettre tous les comptes en pause' : 'Activer tous les comptes'}
            aria-label={activeCount > 0 ? 'Mettre tous les comptes en pause' : 'Activer tous les comptes'}
          >
            {activeCount > 0 ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
            <span>{activeCount > 0 ? 'Pauser' : 'Activer'}</span>
          </button>
        )}

        {accountsCount === 1 && !isOnboarding && (
          <button type="button" className="btn btn--sm btn--subtle" onClick={onAddAccount}>
            <Plus size={12} aria-hidden="true" /> Ajouter
          </button>
        )}

        {!isOnboarding && (
          <button
            type="button"
            className="topbar-cmd-btn"
            onClick={onOpenCommandPalette}
            title="Ouvrir la palette de commandes (⌘K / Ctrl+K)"
            aria-label="Rechercher (⌘K)"
          >
            <Search size={12} aria-hidden="true" />
            <kbd className="cmd-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
        )}

        {accountsCount === 1 && !isOnboarding && (
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={onToggleMiniMode}
            aria-label="Mode Mini"
            title={`Basculer en widget compact toujours visible (${isMac ? '⌘M' : 'Ctrl+M'})`}
          >
            <PictureInPicture2 size={13} aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={onToggleTheme}
          aria-label={theme === 'kyara' ? 'Passer au thème Albâtre Clair' : 'Passer au thème Kyara Nocturne'}
          title={theme === 'kyara' ? 'Thème : Kyara Nocturne (cliquer pour Albâtre Clair)' : 'Thème : Albâtre Clair (cliquer pour Kyara Nocturne)'}
        >
          {theme === 'kyara' ? <Sun size={13.5} aria-hidden="true" /> : <Moon size={13.5} aria-hidden="true" />}
        </button>

        {!isOnboarding && (
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Couper le carillon des drops rares' : 'Activer le carillon des drops rares'}
            title={soundEnabled ? 'Son des drops rares activé' : 'Son des drops rares coupé'}
          >
            {soundEnabled ? <Volume2 size={13.5} aria-hidden="true" /> : <VolumeX size={13.5} aria-hidden="true" />}
          </button>
        )}

        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={onOpenGuide}
          title="Comprendre le fonctionnement en 30 secondes"
          aria-label="Aide"
        >
          <HelpCircle size={13.5} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="btn btn--sm btn--subtle topbar-action"
          onClick={onOpenPreferences}
          aria-label="Préférences"
          title="Anti-veille, partage Discord et mises à jour"
        >
          <Settings size={13} aria-hidden="true" />
          <span>Préférences</span>
          {discordEnabled && <span className="dot-badge" title="Discord actif" />}
        </button>

        {updater.status !== 'idle' && <UpdateTopbarPill updater={updater} onClick={onClickUpdater} />}
      </div>
    </header>
  );
};
