import React from 'react';
import brandIcon from '../../../icons/icon-48.png';
import type { DashboardState } from '../../types/kyara';
import { formatNumber, t } from '../../lib/i18n';

export interface HeaderProps {
  dashboard: DashboardState | null;
  loading: boolean;
  autopilotEnabled: boolean;
  drawer: boolean;
  activeTab?: string;
  onRefresh: () => void;
}

export const Header: React.FC<HeaderProps> = ({ dashboard, loading, autopilotEnabled, drawer, activeTab, onRefresh }) => {
  const me = dashboard?.me;
  const stats = dashboard?.collectionStats;

  const statusText =
    dashboard?.authenticated && me
      ? t('accountStatusConnected', {
          pseudo: me.pseudo || t('shellPlayer'),
          owned: formatNumber(stats?.uniqueOwned ?? 0),
          total: formatNumber(stats?.catalogSize ?? 0),
          pct: formatNumber(stats?.completionPct ?? 0, { maximumFractionDigits: 2 })
        })
      : t('accountStatusDefault');

  // Overlay mode also carries the full-layout CSS class, but still needs a way
  // out of its narrow frame. Read the actual page mode before the first render.
  const isFullMode = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mode') === 'full';
  const isNativeApp = ['kyara-manager-desktop', 'kyara-manager-mobile'].includes(chrome.runtime?.id);
  const canOpenFullscreen = !isFullMode && !isNativeApp;

  const openFullscreen = () => {
    const manifest = chrome.runtime?.getManifest?.();
    const defaultPath = manifest?.side_panel?.default_path || 'sidepanel/index.html';
    const params = new URLSearchParams({ mode: 'full' });
    if (activeTab) params.set('tab', activeTab);
    void chrome.tabs.create({ url: chrome.runtime.getURL(`${defaultPath}?${params}`) });
  };

  const closeOverlay = () => {
    window.parent.postMessage({ type: 'km:close-overlay' }, '*');
    if (window.parent === window) {
      document.documentElement.classList.remove('km-mode-overlay', 'km-mode-full');
    }
  };

  return (
    <div className="app-header__inner">
      <div className="brand-row">
        <div className="brand">
          <img className="brand__seal" src={brandIcon} alt="" />
          <div className="brand__text">
            <div className="brand__title-row">
              <h1 className="brand__title">Kyara Manager</h1>
              <span className="brand__version">v{chrome.runtime.getManifest().version}</span>
            </div>
            <p className="brand__subtitle" title={statusText}>{statusText}</p>
          </div>
        </div>

        <div className="header-actions">
          <span className={`status-live-pill${autopilotEnabled && dashboard?.authenticated ? '' : ' is-paused'}`}>
            <span className="status-live-pill__dot" aria-hidden="true" />
            {dashboard?.authenticated ? (autopilotEnabled ? t('shellStatusActive') : t('shellStatusPaused')) : t('shellStatusOffline')}
          </span>
          {drawer && (
            <button
              type="button"
              onClick={closeOverlay}
              className="icon-btn icon-btn--close"
              aria-label={t('shellCloseCockpit')}
              title={t('shellCloseCockpitHint')}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
              <span className="icon-btn__text">{t('shellCloseCockpit')}</span>
            </button>
          )}
          {canOpenFullscreen && (
            <button
              type="button"
              onClick={openFullscreen}
              className="icon-btn icon-btn--square"
              aria-label={t('shellFullscreen')}
              title={t('shellFullscreenHint')}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className={`icon-btn${drawer ? ' icon-btn--drawer-sync' : ''}`}
            aria-label={t('shellSyncData')}
            title={t('shellSyncData')}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={loading ? 'spin' : ''}
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
            <span className="icon-btn__text">{loading ? '…' : t('shellSyncLabel')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
