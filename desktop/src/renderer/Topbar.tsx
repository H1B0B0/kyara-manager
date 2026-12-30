import { useDesktopLocale } from './locale';
import React from 'react';
import brandIcon from '../../../icons/icon-48.png';
import {
  Activity,
  BarChart3,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Moon,
  PictureInPicture2,
  Plus,
  Search,
  Settings,
  Sun,
  Bell,
  BellOff
} from 'lucide-react';
import type { UpdaterStatus } from '../shared/types';
import type { SilentTab } from './SilentDashboard';
import { UpdateTopbarPill } from './UpdateOverlay';
import { DesktopReleaseNotes } from './DesktopReleaseNotes';
import { useSlidingTabIndicator } from './useUiPolish';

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
  onToggleMiniMode: () => void;
  onToggleSound: () => void;
  onOpenCommandPalette: () => void;
  onOpenGuide: () => void;
  onOpenPreferences: () => void;
  onClickUpdater: () => void;
  onReleaseNotesOpenChange?: (open: boolean) => void;
}

const TAB_ORDER: SilentTab[] = ['accounts', 'collections', 'activity', 'economy'];

/** Main navigation and app-wide controls. */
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
  onToggleMiniMode,
  onToggleSound,
  onOpenCommandPalette,
  onOpenGuide,
  onOpenPreferences,
  onClickUpdater,
  onReleaseNotesOpenChange
}) => {
  const { t } = useDesktopLocale();
  const isMulti = accountsCount >= 2;
  const tabsRef = useSlidingTabIndicator(showTabs ? activeTab : null);
  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent);

  const tabs: Array<{ id: SilentTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'accounts',
      label: isMulti ? t('top.accountsMany') : t('top.account'),
      icon: <LayoutDashboard size={16} aria-hidden="true" />
    },
    {
      id: 'collections',
      label: isMulti ? t('top.collections') : t('top.collection'),
      icon: <Layers size={16} aria-hidden="true" />
    },
    {
      id: 'activity',
      label: t('top.activity'),
      icon: <Activity size={16} aria-hidden="true" />
    },
    {
      id: 'economy',
      label: t('top.economy'),
      icon: <BarChart3 size={16} aria-hidden="true" />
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
        <span className="topbar__title">Kyara Manager</span>
        <DesktopReleaseNotes installedVersion={appVersion} onOpenChange={onReleaseNotesOpenChange} />
      </div>

      {showTabs && (
        <nav
          ref={tabsRef}
          className="topbar-tabs"
          role="tablist"
          aria-label={t('top.tabs')}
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
        {!isOnboarding && !isMulti && (
          <span
            className={`topbar-active-pill ${activeCount === 0 ? 'is-paused' : ''}`}
            title={isMulti ? t('top.autoActive') : t('top.autoStatus')}
          >
            <span className="topbar-active-pill__dot" aria-hidden="true" />
            {isMulti ? t('sidebar.activeCount', { active: activeCount, total: accountsCount }) : activeCount > 0 ? t('common.active') : t('top.paused')}
          </span>
        )}

        {accountsCount === 1 && !isOnboarding && (
          <button type="button" className="btn btn--sm btn--subtle" onClick={onAddAccount}>
            <Plus size={12} aria-hidden="true" /> {t('common.add')}
          </button>
        )}

        {!isOnboarding && (
          <button
            type="button"
            className="topbar-cmd-btn"
            onClick={onOpenCommandPalette}
            title={t('top.palette')}
            aria-label={t('top.search', { shortcut: isMac ? '⌘K' : 'Ctrl+K' })}
          >
            <Search size={15} aria-hidden="true" />
            <kbd className="cmd-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
        )}

        {accountsCount === 1 && !isOnboarding && (
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={onToggleMiniMode}
            aria-label={t('top.mini')}
            title={t('top.miniHint', { shortcut: isMac ? '⌘M' : 'Ctrl+M' })}
          >
            <PictureInPicture2 size={16} aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={onToggleTheme}
          aria-label={theme === 'kyara' ? t('top.toLight') : t('top.toDark')}
          title={theme === 'kyara' ? t('top.themeDark') : t('top.themeLight')}
        >
          {theme === 'kyara' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
        </button>

        {!isOnboarding && (
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={onToggleSound}
            aria-label={soundEnabled ? t('top.mute') : t('top.unmute')}
            title={soundEnabled ? t('top.soundOn') : t('top.soundOff')}
          >
            {soundEnabled ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}
          </button>
        )}

        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={onOpenGuide}
          title={t('top.quickGuide')}
          aria-label={t('common.help')}
        >
          <HelpCircle size={16} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="btn btn--sm btn--subtle topbar-action"
          onClick={onOpenPreferences}
          aria-label={t('common.preferences')}
          title={t('top.preferencesHint')}
        >
          <Settings size={16} aria-hidden="true" />
          <span>{t('common.preferences')}</span>
          {discordEnabled && <span className="dot-badge" title={t('top.discordOn')} />}
        </button>

        {updater.status !== 'idle' && <UpdateTopbarPill updater={updater} onClick={onClickUpdater} />}
      </div>
    </header>
  );
};
