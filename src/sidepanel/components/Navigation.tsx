import { Copy, Layers, Settings, ShoppingBag, Star, PackageOpen } from 'lucide-react';
import { t } from '../../lib/i18n';

export const TABS = [
  { id: 'autopilot', label: 'tabAutopilot', icon: Layers },
  { id: 'duplicates', label: 'tabDuplicates', icon: Copy },
  { id: 'market', label: 'tabMarket', icon: ShoppingBag },
  { id: 'boosters', label: 'tabBoosters', icon: PackageOpen },
  { id: 'wishlist', label: 'tabWishlist', icon: Star },
  { id: 'settings', label: 'tabSettings', icon: Settings }
] as const;
export type TabId = typeof TABS[number]['id'];

export interface NavigationProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  duplicatesCount: number;
  dealsCount: number;
  wishlistCount: number;
}

export function Navigation({ activeTab, onTabChange, duplicatesCount, dealsCount, wishlistCount }: NavigationProps) {
  const badges: Partial<Record<TabId, number>> = {
    duplicates: duplicatesCount, market: dealsCount, wishlist: wishlistCount
  };

  function handleKeyDown(event: React.KeyboardEvent) {
    const index = TABS.findIndex(tab => tab.id === activeTab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1
      : ['ArrowRight', 'ArrowDown'].includes(event.key) ? (index + 1) % TABS.length
      : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? (index + TABS.length - 1) % TABS.length : null;
    if (next === null) return;
    event.preventDefault();
    const target = TABS[next].id;
    onTabChange(target);
    document.getElementById(`km-tab-${target}`)?.focus();
  }

  return (
    <nav onKeyDown={handleKeyDown} className="dock-wrap" role="tablist" aria-label={t('shellNavigation')}>
      <div className="dock-pill">
        {TABS.map(({ id, label, icon: Icon }) => {
          const selected = id === activeTab;
          const count = badges[id] ?? 0;
          return (
            <button key={id} type="button" role="tab" id={`km-tab-${id}`}
              aria-controls={`km-panel-${id}`} aria-selected={selected}
              aria-label={count ? `${t(label)} (${count})` : t(label)}
              tabIndex={selected ? 0 : -1} className={`dock-item${selected ? ' is-active' : ''}`}
              onClick={() => onTabChange(id)}>
              <Icon size={19} strokeWidth={selected ? 2.3 : 1.8} aria-hidden="true" />
              <span className="dock-item__label">{t(label)}</span>
              {count > 0 && <span className="dock-badge" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
