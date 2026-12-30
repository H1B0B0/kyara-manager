import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SilentDashboard } from '../src/renderer/SilentDashboard';
import { AccountCockpit } from '../src/renderer/AccountCockpit';
import { AccountCard } from '../src/renderer/AccountCard';
import { MultiAccountSummary } from '../src/renderer/MultiAccountSummary';
import type { AccountSnapshot } from '../src/shared/types';

function player(name: string, freePacks: number): AccountSnapshot {
  return {
    account: { id: name, name, mode: 'silent', createdAt: 1 },
    settings: { masterEnabled: true },
    dashboard: {
      authenticated: true, me: { pseudo: name, freePacks, chakra: 100 },
      collectionStats: { uniqueOwned: 3, catalogSize: 12 }, arcade: { balance: 37 }
    },
    bestPulls: [{ characterId: 1, name: name + '-rare', rarity: 'L', pulledAt: freePacks }],
    journal: [], cumulativeStats: null, pinnedCards: [], wishlist: [],
    url: 'https://kyara.games/', loading: false, busy: false, gamesTabOpen: false, needsLogin: false
  };
}

function render(accountScope: 'single' | 'all', activeTab: 'accounts' | 'activity' = 'accounts') {
  const props: ComponentProps<typeof SilentDashboard> = {
    accounts: [player('Aki', 5), player('Hana', 8)], accountScope, selectedAccountId: 'Hana',
    activeTab, settingsDrawerAccountId: null, modalOpen: false, onTabChange: vi.fn(),
    onInspectCard: vi.fn(), onSelectAccount: vi.fn(), onOpenCockpit: vi.fn(),
    onPatchSettings: vi.fn(), onSendCommand: vi.fn(), onOpenSettings: vi.fn(),
    onCloseSettings: vi.fn(), onConnectAccount: vi.fn(), onDrawerBounds: vi.fn(),
    onLoadCatalog: vi.fn(), onUpdateAutoTrade: vi.fn(), onRunAutoTrades: vi.fn(),
    onOpenReadyBoosters: vi.fn(), onSyncScope: vi.fn()
  };
  return renderToStaticMarkup(createElement(SilentDashboard, props));
}

describe('Desktop dashboard scope', () => {
  beforeEach(() => { vi.stubGlobal('navigator', { language: 'fr-FR' }); });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the pilot switch inactive on a manual profile even if the saved preference was on', () => {
    const snap = player('Hana', 5);
    snap.account.mode = 'manual';
    const props = {
      snap, isSelected: true, isSettingsOpen: false, onSelect: vi.fn(), onPatchSettings: vi.fn(),
      onSendCommand: vi.fn(), onOpenSettings: vi.fn(), onOpenCockpit: vi.fn(), onConnect: vi.fn()
    };
    const html = renderToStaticMarkup(createElement(AccountCard, props));
    expect(html).toContain('Jeu libre · pilote en pause');
    expect(html).toMatch(/role="switch"[^>]+disabled=""[^>]+aria-checked="false"/);
    expect(snap.settings.masterEnabled).toBe(true);
    expect(props.onPatchSettings).not.toHaveBeenCalled();
    snap.account.mode = 'hybrid';
    const active = renderToStaticMarkup(createElement(AccountCard, props));
    expect(active).toMatch(/role="switch"[^>]+aria-checked="true"/);
    expect(active).not.toMatch(/role="switch"[^>]+disabled/);
  });

  it('keeps the cockpit header for a disconnected account and offers an explicit login', () => {
    const props = {
      modalOpen: false, onBackToDashboard: vi.fn(), onOpenGame: vi.fn(), onManageTrades: vi.fn(), onDrawerBounds: vi.fn()
    };
    const disconnected = { ...player('Hana', 0), needsLogin: true };
    const html = renderToStaticMarkup(createElement(AccountCockpit, { ...props, snapshot: disconnected }));
    expect(html).toContain('Cockpit · Hana');
    expect(html).toContain('Retour au tableau de bord');
    expect(html).toContain('Se connecter');
    expect(html).toContain('Échanges auto');
    expect(html).not.toContain('Ouvrir Kyara');
    expect(props.onOpenGame).not.toHaveBeenCalled();
    const connected = renderToStaticMarkup(createElement(AccountCockpit, { ...props, snapshot: player('Aki', 5) }));
    expect(connected).toContain('Ouvrir Kyara');
    expect(connected).not.toContain('Se connecter');
  });

  it('shows controls before recent pulls and orders those by date', () => {
    const html = render('all');
    expect(html).toContain('Vue d’ensemble');
    expect(html).toContain('Échanges entre comptes');
    expect(html.match(/>Cockpit<\/button>/g)).toHaveLength(2);
    expect(html).toContain('Aki-rare');
    expect(html).toContain('Hana-rare');
    expect(html.indexOf('accounts-grid')).toBeLessThan(html.indexOf('Hana-rare'));
    expect(html.indexOf('Hana-rare')).toBeLessThan(html.indexOf('Aki-rare'));
  });

  it('filters both account controls and activity when the sidebar selects one account', () => {
    const html = render('single');
    expect(html).toContain('<h1>Hana</h1>');
    expect(html).toContain('Hana-rare');
    expect(html).toContain('dashboard-progress');
    expect(html).not.toContain('Aki');
    expect(html).not.toContain('dashboard-trades');
    const activity = render('single', 'activity');
    expect(activity).toContain('Hana-rare');
    expect(activity).not.toContain('Aki-rare');
  });

  it('omits stale balances and disables opening when no available packs exceed the reserve', () => {
    const selected = player('Rin', 2);
    selected.settings.autoBoosterReserveFree = 2;
    const expired = { ...player('Hana', 5), needsLogin: true };
    const html = renderToStaticMarkup(createElement(MultiAccountSummary, {
      accounts: [selected, expired], onSyncScope: vi.fn(), onOpenReadyBoosters: vi.fn()
    }));
    expect(html).toContain('1/2 comptes synchronisés');
    expect(html).toContain('<dd>100<small>');
    expect(html).toMatch(/btn--primary"[^>]+disabled/);
  });
});
