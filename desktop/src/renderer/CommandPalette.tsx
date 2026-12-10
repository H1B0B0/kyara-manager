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
  onOpenAccountSettings: (id: string) => void;
  onRefreshAccount: (id: string) => void;
  onInspectCard: (card: InspectableCard) => void;
  onOpenAdvent?: () => void;
}

/** Builds the contextual Desktop command list across tabs, accounts, quick actions, and rare drops. */
export function buildCommandItems(params: BuildCommandItemsParams): CommandItem[] {
  const isMulti = params.accounts.length >= 2;
  const items: CommandItem[] = [
    {
      id: 'nav-accounts',
      group: 'Navigation',
      title: isMulti ? `Mes comptes (${params.accounts.length})` : 'Mon compte',
      subtitle: 'Vue principale et contrôle du pilote auto',
      icon: 'accounts',
      keywords: 'accueil dashboard pilotes',
      run: () => params.onNavigateTab('accounts')
    },
    {
      id: 'nav-collections',
      group: 'Navigation',
      title: isMulti ? 'Collections' : 'Ma collection',
      subtitle: 'Album global, doublons et échanges multi-comptes',
      icon: 'collections',
      keywords: 'cartes album doublons echanges',
      run: () => params.onNavigateTab('collections')
    },
    {
      id: 'nav-activity',
      group: 'Navigation',
      title: 'Drops & Activité',
      subtitle: 'Meilleurs tirages et journal en direct',
      icon: 'activity',
      keywords: 'journal logs tirages drops',
      run: () => params.onNavigateTab('activity')
    },
    {
      id: 'nav-economy',
      group: 'Navigation',
      title: 'Économie 24h',
      subtitle: 'Gains Chakra par heure et Hall of Fame',
      icon: 'economy',
      keywords: 'stats rentabilite ventes recyclage chakra',
      run: () => params.onNavigateTab('economy')
    },
    {
      id: 'act-mini',
      group: 'Actions rapides',
      title: 'Passer en mode Mini (Always-on-Top)',
      subtitle: 'Widget compact flottant pendant que tu joues',
      shortcut: '⌘M',
      icon: 'mini',
      keywords: 'widget compact fenetre mini pip',
      run: params.onToggleMiniMode
    },
    {
      id: 'act-sound',
      group: 'Actions rapides',
      title: params.soundEnabled ? 'Couper le carillon des drops rares' : 'Activer le carillon des drops rares',
      subtitle: 'Son discret lors d’une nouvelle Mythique ou Légendaire',
      icon: 'sound',
      keywords: 'audio son notif mute',
      run: params.onToggleSound
    },
    {
      id: 'act-prefs',
      group: 'Actions rapides',
      title: 'Préférences Desktop',
      subtitle: 'Anti-veille, lancement au démarrage, import Chrome',
      icon: 'prefs',
      keywords: 'reglages config veille import',
      run: params.onOpenPreferences
    },
    {
      id: 'act-discord',
      group: 'Actions rapides',
      title: 'Configurer Discord #drop',
      subtitle: 'Webhook personnel ou relais communautaire',
      icon: 'discord',
      keywords: 'webhook partage salon notif',
      run: params.onOpenDiscord
    },
    {
      id: 'act-add',
      group: 'Actions rapides',
      title: 'Ajouter un compte Kyara',
      subtitle: 'Ouvre une session navigateur isolée',
      icon: 'add',
      keywords: 'nouveau smurf compte',
      run: params.onAddAccount
    },
    ...(params.onOpenAdvent && Date.now() < Date.UTC(2026, 11, 31, 23, 0, 0) && new Date().getUTCMonth() === 11
      ? [{
          id: 'act-advent',
          group: 'Actions rapides' as PaletteGroup,
          title: 'Ouvrir le Calendrier de l’Avent',
          subtitle: 'Bonus et cadeaux quotidiens de Noël sur Kyara',
          icon: 'card' as CommandItem['icon'],
          rarity: 'L' as const,
          keywords: 'noel avent calendrier cadeau',
          run: params.onOpenAdvent
        }]
      : []),
    {
      id: 'act-update',
      group: 'Actions rapides',
      title: 'Vérifier les mises à jour Desktop',
      icon: 'update',
      keywords: 'version release maj',
      run: params.onCheckUpdates
    }
  ];

  if (isMulti) {
    items.splice(5, 0, {
      id: 'act-toggle-all',
      group: 'Actions rapides',
      title: params.activeCount > 0 ? 'Mettre tous les comptes en pause' : 'Activer tous les comptes',
      icon: params.activeCount > 0 ? 'pause' : 'play',
      keywords: 'pause start resume tout',
      run: params.onToggleAllActive
    });
    items.splice(6, 0, {
      id: 'act-trades',
      group: 'Actions rapides',
      title: 'Lancer un cycle d’échanges inter-comptes',
      subtitle: 'Transfère les cartes manquantes entre tes comptes',
      icon: 'trade',
      keywords: 'trade transfert synchro',
      run: params.onRunAutoTrades
    });
  }

  for (const acc of params.accounts) {
    const label = acc.account.name;
    items.push({
      id: `acc-open-${acc.account.id}`,
      group: 'Comptes',
      title: `Ouvrir Kyara — ${label}`,
      subtitle: acc.dashboard?.me?.pseudo ? `@${acc.dashboard.me.pseudo}` : 'Vue Hybride',
      icon: 'open',
      keywords: `${label} ${acc.dashboard?.me?.pseudo || ''} hybride`,
      run: () => params.onConnectAccount(acc.account.id)
    });
    items.push({
      id: `acc-cfg-${acc.account.id}`,
      group: 'Comptes',
      title: `Réglages — ${label}`,
      icon: 'settings',
      keywords: `${label} cockpit parametres`,
      run: () => params.onOpenAccountSettings(acc.account.id)
    });
    items.push({
      id: `acc-sync-${acc.account.id}`,
      group: 'Comptes',
      title: `Actualiser — ${label}`,
      icon: 'refresh',
      keywords: `${label} sync refresh`,
      run: () => params.onRefreshAccount(acc.account.id)
    });
  }

  for (const card of params.rareGallery.slice(0, 30)) {
    items.push({
      id: `card-${card.rarity}-${card.name}-${card.accountName || ''}`,
      group: 'Trophées rares',
      title: card.name,
      subtitle: [
        card.rarity === 'M' ? 'Mythique' : card.rarity === 'L' ? 'Légendaire' : card.rarity === 'E' ? 'Épique' : 'Rare',
        card.medianPrice ? `${card.medianPrice.toLocaleString('fr-FR')} ◆` : null,
        card.accountName
      ]
        .filter(Boolean)
        .join(' · '),
      rarity: card.rarity,
      icon: 'card',
      keywords: `${card.series || ''} ${card.packName || ''} ${card.rarity === 'M' ? 'mythique' : 'legendaire'}`,
      run: () => params.onInspectCard(card)
    });
  }

  return items;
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
        aria-label="Palette de commandes"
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
            placeholder="Aller à un onglet, un compte, une action ou une Mythique…"
            aria-label="Rechercher une commande ou une carte rare"
          />
          <kbd className="cmd-kbd">Échap</kbd>
        </div>

        <div className="cmd-list" role="listbox" aria-label="Résultats">
          {visible.length === 0 ? (
            <div className="cmd-empty">Aucune commande ou carte correspondante.</div>
          ) : (
            visible.map((item, idx) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              return (
                <React.Fragment key={item.id}>
                  {showGroup && <div className="cmd-group-label">{item.group}</div>}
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
