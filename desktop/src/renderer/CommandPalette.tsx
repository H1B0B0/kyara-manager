import { desktopText, useDesktopLocale, type DesktopTranslation } from './locale';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  ExternalLink,
  Layers,
  LayoutDashboard,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX
} from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import type { InspectableCard } from './CardFoilModal';

export type PaletteGroup = 'Navigation' | 'Actions rapides' | 'Comptes' | 'Trophées rares';

const GROUP_LABELS: Record<PaletteGroup, string> = {
  Navigation: 'palette.navigation',
  'Actions rapides': 'palette.actions',
  Comptes: 'palette.accounts',
  'Trophées rares': 'palette.trophies'
};

export interface CommandItem {
  id: string;
  group: PaletteGroup;
  title: string;
  subtitle?: string;
  shortcut?: string;
  rarity?: 'M' | 'L' | 'E' | 'R';
  keywords?: string;
  icon:
    | 'accounts'
    | 'collections'
    | 'activity'
    | 'economy'
    | 'mini'
    | 'play'
    | 'pause'
    | 'trade'
    | 'prefs'
    | 'discord'
    | 'add'
    | 'update'
    | 'sound'
    | 'open'
    | 'settings'
    | 'refresh'
    | 'card';
  run: () => void;
}

function normalizeQuery(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Filters command palette items smoothly across title, subtitle, group, and keywords without accent sensitivity. */
export function filterCommandItems(items: CommandItem[], query: string): CommandItem[] {
  const q = normalizeQuery(query);
  if (!q) return items.slice(0, 14);
  const terms = q.split(/\s+/).filter(Boolean);
  return items
    .filter((item) => {
      const hay = normalizeQuery(`${item.group} ${item.title} ${item.subtitle || ''} ${item.keywords || ''}`);
      return terms.every((t) => hay.includes(t));
    })
    .slice(0, 16);
}

export interface BuildCommandItemsParams {
  accounts: AccountSnapshot[];
  rareGallery: InspectableCard[];
  activeCount: number;
  soundEnabled: boolean;
  onNavigateTab: (tab: 'accounts' | 'collections' | 'activity' | 'economy') => void;
  onToggleMiniMode: () => void;
  onToggleAllActive: () => void;
  onRunAutoTrades: () => void;
  onOpenPreferences: () => void;
  onOpenDiscord: () => void;
  onAddAccount: () => void;
  onCheckUpdates: () => void;
  onToggleSound: () => void;
  onConnectAccount: (id: string) => void;
  onOpenAccountGame: (id: string) => void;
  onOpenAccountSettings: (id: string) => void;
  onRefreshAccount: (id: string) => void;
  onInspectCard: (card: InspectableCard) => void;
  onOpenAdvent?: () => void;
}

/** Builds the contextual Desktop command list across tabs, accounts, quick actions, and rare drops. */
export function buildCommandItems(
  params: BuildCommandItemsParams,
  t: DesktopTranslation = (key, values) => desktopText('fr', key, values),
  locale = 'fr-FR'
): CommandItem[] {
  const isMulti = params.accounts.length >= 2;
  const items: CommandItem[] = [
    {
      id: 'nav-accounts',
      group: 'Navigation',
      title: isMulti ? t('palette.accountCount', { count: params.accounts.length }) : t('top.account'),
      subtitle: t('palette.mainView'),
      icon: 'accounts',
      keywords: t('palette.mainKeywords'),
      run: () => params.onNavigateTab('accounts')
    },
    {
      id: 'nav-collections',
      group: 'Navigation',
      title: isMulti ? t('top.collections') : t('top.collection'),
      subtitle: t('palette.album'),
      icon: 'collections',
      keywords: t('palette.albumKeywords'),
      run: () => params.onNavigateTab('collections')
    },
    {
      id: 'nav-activity',
      group: 'Navigation',
      title: t('palette.drops'),
      subtitle: t('palette.dropsHint'),
      icon: 'activity',
      keywords: t('palette.dropsKeywords'),
      run: () => params.onNavigateTab('activity')
    },
    {
      id: 'nav-economy',
      group: 'Navigation',
      title: t('palette.economy'),
      subtitle: t('palette.economyHint'),
      icon: 'economy',
      keywords: t('palette.economyKeywords'),
      run: () => params.onNavigateTab('economy')
    },
    {
      id: 'act-mini',
      group: 'Actions rapides',
      title: t('palette.mini'),
      subtitle: t('palette.miniHint'),
      shortcut: typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent) ? '⌘M' : 'Ctrl M',
      icon: 'mini',
      keywords: t('palette.miniKeywords'),
      run: params.onToggleMiniMode
    },
    {
      id: 'act-sound',
      group: 'Actions rapides',
      title: params.soundEnabled ? t('top.mute') : t('top.unmute'),
      subtitle: t('palette.soundHint'),
      icon: 'sound',
      keywords: t('palette.soundKeywords'),
      run: params.onToggleSound
    },
    {
      id: 'act-prefs',
      group: 'Actions rapides',
      title: t('palette.prefs'),
      subtitle: t('palette.prefsHint'),
      icon: 'prefs',
      keywords: t('palette.prefsKeywords'),
      run: params.onOpenPreferences
    },
    {
      id: 'act-discord',
      group: 'Actions rapides',
      title: t('palette.discord'),
      subtitle: t('palette.discordHint'),
      icon: 'discord',
      keywords: t('palette.discordKeywords'),
      run: params.onOpenDiscord
    },
    {
      id: 'act-add',
      group: 'Actions rapides',
      title: t('palette.add'),
      subtitle: t('palette.addHint'),
      icon: 'add',
      keywords: t('palette.addKeywords'),
      run: params.onAddAccount
    },
    ...(params.onOpenAdvent && Date.now() < Date.UTC(2026, 11, 31, 23, 0, 0) && new Date().getUTCMonth() === 11
      ? [{
          id: 'act-advent',
          group: 'Actions rapides' as PaletteGroup,
          title: t('palette.advent'),
          subtitle: t('palette.adventHint'),
          icon: 'card' as CommandItem['icon'],
          rarity: 'L' as const,
          keywords: t('palette.adventKeywords'),
          run: params.onOpenAdvent
        }]
      : []),
    {
      id: 'act-update',
      group: 'Actions rapides',
      title: t('palette.update'),
      icon: 'update',
      keywords: t('palette.updateKeywords'),
      run: params.onCheckUpdates
    }
  ];

  if (isMulti) {
    items.splice(5, 0, {
      id: 'act-toggle-all',
      group: 'Actions rapides',
      title: params.activeCount > 0 ? t('top.pauseAll') : t('top.resumeAll'),
      icon: params.activeCount > 0 ? 'pause' : 'play',
      keywords: t('palette.pauseKeywords'),
      run: params.onToggleAllActive
    });
    items.splice(6, 0, {
      id: 'act-trades',
      group: 'Actions rapides',
      title: t('palette.trades'),
      subtitle: t('palette.tradesHint'),
      icon: 'trade',
      keywords: t('palette.tradesKeywords'),
      run: params.onRunAutoTrades
    });
  }

  for (const acc of params.accounts) {
    const label = acc.account.name;
    items.push({
      id: `acc-open-${acc.account.id}`,
      group: 'Comptes',
      title: t('palette.open', { name: label }),
      subtitle: acc.dashboard?.me?.pseudo ? `@${acc.dashboard.me.pseudo}` : t('palette.hybrid'),
      icon: 'open',
      keywords: `${label} ${acc.dashboard?.me?.pseudo || ''} ${t('palette.hybrid')}`,
      run: () => (acc.needsLogin ? params.onConnectAccount : params.onOpenAccountGame)(acc.account.id)
    });
    items.push({
      id: `acc-cfg-${acc.account.id}`,
      group: 'Comptes',
      title: t('palette.settings', { name: label }),
      icon: 'settings',
      keywords: `${label} cockpit ${t('common.settings')}`,
      run: () => params.onOpenAccountSettings(acc.account.id)
    });
    items.push({
      id: `acc-sync-${acc.account.id}`,
      group: 'Comptes',
      title: t('palette.refresh', { name: label }),
      icon: 'refresh',
      keywords: `${label} sync ${t('common.refresh')}`,
      run: () => params.onRefreshAccount(acc.account.id)
    });
  }

  for (const card of params.rareGallery.slice(0, 30)) {
    items.push({
      id: `card-${card.rarity}-${card.name}-${card.accountName || ''}`,
      group: 'Trophées rares',
      title: card.name,
      subtitle: [
        card.rarity === 'M' ? t('palette.mythic') : card.rarity === 'L' ? t('palette.legendary') : card.rarity === 'E' ? t('palette.epic') : t('palette.rare'),
        card.medianPrice ? `${card.medianPrice.toLocaleString(locale)} ◆` : null,
        card.accountName
      ]
        .filter(Boolean)
        .join(' · '),
      rarity: card.rarity,
      icon: 'card',
      keywords: `${card.series || ''} ${card.packName || ''} ${t(card.rarity === 'M' ? 'palette.mythic' : 'palette.legendary')}`,
      run: () => params.onInspectCard(card)
    });
  }

  return items.map((item) => ({ ...item, keywords: [t(GROUP_LABELS[item.group]), item.keywords].filter(Boolean).join(' ') }));
}

const ItemIcon: React.FC<{ icon: CommandItem['icon']; rarity?: 'M' | 'L' | 'E' | 'R' }> = ({ icon, rarity }) => {
  switch (icon) {
    case 'accounts': return <LayoutDashboard size={14} aria-hidden="true" />;
    case 'collections': return <Layers size={14} aria-hidden="true" />;
    case 'activity': return <Activity size={14} aria-hidden="true" />;
    case 'economy': return <BarChart3 size={14} aria-hidden="true" />;
    case 'mini': return <PictureInPicture2 size={14} aria-hidden="true" />;
    case 'play': return <Play size={14} aria-hidden="true" />;
    case 'pause': return <Pause size={14} aria-hidden="true" />;
    case 'trade': return <Repeat size={14} aria-hidden="true" />;
    case 'prefs': return <Settings size={14} aria-hidden="true" />;
    case 'discord':
    case 'card':
      return (
        <Sparkles
          size={14}
          color={rarity === 'M' ? 'var(--acc2)' : rarity === 'L' ? 'var(--gold)' : rarity === 'E' ? '#b072ff' : '#4d9bff'}
          aria-hidden="true"
        />
      );
    case 'add': return <Plus size={14} aria-hidden="true" />;
    case 'open': return <ExternalLink size={14} aria-hidden="true" />;
    case 'settings': return <SlidersHorizontal size={14} aria-hidden="true" />;
    case 'refresh':
    case 'update': return <RefreshCw size={14} aria-hidden="true" />;
    case 'sound': return <Volume2 size={14} aria-hidden="true" />;
    default: return <VolumeX size={14} aria-hidden="true" />;
  }
};

interface CommandPaletteProps {
  open: boolean;
  items: CommandItem[];
  onClose: () => void;
}

/** Raycast-style keyboard command palette (`⌘K` / `Ctrl+K`) for tabs, accounts, and 3D card inspection. */
export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, items, onClose }) => {
  const { t } = useDesktopLocale();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const visible = useMemo(() => filterCommandItems(items, query), [items, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedIdx(0);
      return;
    }
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    setSelectedIdx((cur) => (visible.length === 0 ? 0 : Math.min(cur, visible.length - 1)));
  }, [visible.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (visible.length ? (i + 1) % visible.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (visible.length ? (i - 1 + visible.length) % visible.length : 0));
      } else if (e.key === 'Enter' && visible[selectedIdx]) {
        e.preventDefault();
        const chosen = visible[selectedIdx];
        onClose();
        chosen.run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, visible, selectedIdx, onClose]);

  if (!open) return null;

  let lastGroup: string | null = null;

  return (
    <div className="cmd-backdrop modal-backdrop" onClick={onClose}>
      <div
        className="cmd-palette modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={t('palette.title')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cmd-input-row">
          <Search size={15} className="cmd-input-row__icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="cmd-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            placeholder={t('palette.placeholder')}
            aria-label={t('palette.search')}
          />
          <kbd className="cmd-kbd">{t('palette.escape')}</kbd>
        </div>

        <div className="cmd-list" role="listbox" aria-label={t('palette.results')}>
          {visible.length === 0 ? (
            <div className="cmd-empty">{t('palette.noMatches')}</div>
          ) : (
            visible.map((item, idx) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              return (
                <React.Fragment key={item.id}>
                  {showGroup && <div className="cmd-group-label">{t(GROUP_LABELS[item.group])}</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === selectedIdx}
                    className={`cmd-item ${idx === selectedIdx ? 'is-selected' : ''}`}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={() => {
                      onClose();
                      item.run();
                    }}
                  >
                    <span className="cmd-item__icon">
                      <ItemIcon icon={item.icon} rarity={item.rarity} />
                    </span>
                    <span className="cmd-item__text">
                      <span className="cmd-item__title">{item.title}</span>
                      {item.subtitle && <span className="cmd-item__sub">{item.subtitle}</span>}
                    </span>
                    {item.shortcut && <kbd className="cmd-kbd">{item.shortcut}</kbd>}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
