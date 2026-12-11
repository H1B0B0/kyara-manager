import React from 'react';
import { t } from '../../lib/i18n';

export type TabId = 'autopilot' | 'duplicates' | 'market' | 'wishlist' | 'boosters' | 'settings';

export interface NavigationProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  duplicatesCount: number;
  dealsCount: number;
  wishlistCount: number;
}

const TabIcon: React.FC<{ id: TabId }> = ({ id }) => {
  switch (id) {
    case 'autopilot':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
      );
    case 'duplicates':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="7" y="7" width="13" height="14" rx="2" />
          <path d="M4 17V5a2 2 0 0 1 2-2h10" />
        </svg>
      );
    case 'market':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 9l2-5h14l2 5" />
          <path d="M5 9v11h14V9" />
        </svg>
      );
    case 'boosters':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M9 8h6" />
          <path d="M9 12h6" />
        </svg>
      );
    case 'wishlist':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      );
    case 'settings':
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
  }
};

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onTabChange,
  duplicatesCount,
  dealsCount,
  wishlistCount
}) => {
  const dockTabs: Array<{ id: TabId; labelKey: string; badge?: number }> = [
    { id: 'autopilot', labelKey: 'tabAutopilot' },
    { id: 'duplicates', labelKey: 'tabDuplicates', badge: duplicatesCount },
    { id: 'market', labelKey: 'tabMarket', badge: dealsCount },
    { id: 'boosters', labelKey: 'tabBoosters' },
    { id: 'settings', labelKey: 'tabSettings' }
  ];

  const orderedTabs: TabId[] = ['autopilot', 'duplicates', 'market', 'boosters', 'settings', 'wishlist'];

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const index = orderedTabs.indexOf(activeTab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? orderedTabs.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % orderedTabs.length
      : event.key === 'ArrowLeft' ? (index - 1 + orderedTabs.length) % orderedTabs.length : null;
    if (next === null) return;
    event.preventDefault();
    const targetId = orderedTabs[next];
    onTabChange(targetId);
    document.getElementById(`km-tab-${targetId}`)?.focus();
  };

  const isWishlistActive = activeTab === 'wishlist';

  return (
    <nav onKeyDown={handleKeyDown} className="dock-wrap" role="tablist" aria-label={t('shellNavigation')}>
      <div className="dock-pill">
        {dockTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`km-tab-${tab.id}`}
              aria-controls={`km-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              aria-selected={isActive}
              className={`dock-item ${isActive ? 'is-active' : ''}`}
              onClick={() => onTabChange(tab.id)}
            >
              <TabIcon id={tab.id} />
              <span className="dock-item__label">{t(tab.labelKey)}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="dock-badge">{tab.badge > 99 ? '99+' : tab.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        role="tab"
        id="km-tab-wishlist"
        aria-controls="km-panel-wishlist"
        tabIndex={isWishlistActive ? 0 : -1}
        aria-selected={isWishlistActive}
        aria-label={`${t('tabWishlist')}${wishlistCount > 0 ? ` (${wishlistCount})` : ''}`}
        className={`dock-envies ${isWishlistActive ? 'is-active' : ''}`}
        onClick={() => onTabChange('wishlist')}
      >
        <TabIcon id="wishlist" />
        <span className="dock-envies__lbl">{t('tabWishlist')}</span>
        {wishlistCount > 0 && (
          <span className="dock-envies__badge">{wishlistCount > 99 ? '99+' : wishlistCount}</span>
        )}
      </button>
    </nav>
  );
};
