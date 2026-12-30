import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BOOSTER_FRESHNESS_MS } from '../../src/lib/booster-selection';
import { previewBoosters } from '../../src/sidepanel/preview-boosters';
import * as policy from '../../src/sidepanel/components/common/BoosterPolicy';
import { AccountCard } from '../src/renderer/AccountCard';
import { accountBoosterCommand, canOpenAccountBoosters } from '../src/renderer/account-boosters';
import { MultiAccountSummary } from '../src/renderer/MultiAccountSummary';
import type { AccountSnapshot } from '../src/shared/types';

function player(id: string, packId: string): AccountSnapshot {
  const userId = 'player-' + id;
  return {
    account: { id, name: id, mode: 'silent', createdAt: 1 },
    settings: { masterEnabled: true, autoBoosterEnabled: true, autoOpenMode: 'custom', autoOpenCustomPackId: packId },
    dashboard: {
      authenticated: true,
      me: { id: userId, freePacks: 4, freePacksMax: 10, chakra: 200, pity: 4, goldenIn: 5 },
      boosters: previewBoosters(userId, 4, 4, 5)
    },
    bestPulls: [], journal: [], cumulativeStats: null, pinnedCards: [], wishlist: [],
    url: '', loading: false, busy: false, gamesTabOpen: false, needsLogin: false
  };
}

function card(snap: AccountSnapshot, onPatchSettings = vi.fn()) {
  return renderToStaticMarkup(createElement(AccountCard, {
    snap, isSelected: true, isSettingsOpen: false, onSelect: vi.fn(), onPatchSettings, onSendCommand: vi.fn(),
    onOpenSettings: vi.fn(), onOpenCockpit: vi.fn(), onConnect: vi.fn()
  }));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Desktop per-account booster controls', () => {
  it('pins the Kyara player and strict target at click time, with an explicit null target for Auto', () => {
    const strict = player('A', 'p-shonen');
    const auto = player('B', 'event-cyberpunk');
    auto.settings.autoOpenMode = 'recommended_ev';
    auto.dashboard.me.id = 41;
    auto.dashboard.boosters.accountId = '41';
    const queued = [strict, auto].map(accountBoosterCommand);
    strict.settings.autoOpenCustomPackId = 'p-dark';
    strict.dashboard.me.id = 'another-player';
    auto.settings.autoOpenMode = 'custom';
    expect(queued).toEqual([
      { type: 'km:cmd:open-recommended', expectedPlayerId: 'player-A', expectedPackId: 'p-shonen' },
      { type: 'km:cmd:open-recommended', expectedPlayerId: '41', expectedPackId: null }
    ]);
    expect(accountBoosterCommand(strict)).toBeNull();
    auto.settings.autoOpenMode = 'recommended_new';
    delete auto.dashboard.me.id;
    expect(accountBoosterCommand(auto)).toBeNull();
  });

  it('switches the picker with the account and routes each patch to the originating profile only', () => {
    const view = vi.spyOn(policy, 'BoosterPolicy');
    const first = player('A', 'p-shonen');
    const second = player('B', 'event-cyberpunk');
    const update = vi.fn();
    expect(card(first, update)).toContain('value="p-shonen" selected=""');
    expect(card(second, update)).toContain('value="event-cyberpunk" selected=""');
    expect(update).not.toHaveBeenCalled();
    const patch = { autoOpenMode: 'custom', autoOpenCustomPackId: 'p-dark' };
    view.mock.calls[0][0].onUpdateSettings(patch);
    expect(update).toHaveBeenCalledWith('A', patch);
    expect(update).toHaveBeenCalledTimes(1);
    expect(second.settings.autoOpenCustomPackId).toBe('event-cyberpunk');
    expect(card(second)).toContain('value="event-cyberpunk" selected=""');
  });

  it.each([
    ['fr', 'Booster précis', 'en pause'],
    ['en', 'Specific pack', 'is paused'],
    ['es', 'Sobre específico', 'en pausa']
  ] as const)('respects manual mode and the desktop locale in %s', (language, label, wait) => {
    vi.stubGlobal('navigator', { language });
    const first = player('A', 'p-shonen');
    first.account.mode = 'manual';
    const html = card(first);
    expect(html).toContain(label);
    expect(html).toContain(wait);
    expect(html).toContain('data-reason="paused"');
    expect(canOpenAccountBoosters(first)).toBe(false);
    expect(first.settings.masterEnabled).toBe(true);
    first.settings.autoOpenMode = 'recommended_new';
    expect(canOpenAccountBoosters(first)).toBe(true);
  });

  it('excludes unavailable strict profiles from a group action and disables the button when none can open', () => {
    const ready = player('A', 'event-cyberpunk');
    const expired = player('B', 'p-shonen');
    expired.dashboard.boosters.observedAt -= BOOSTER_FRESHNESS_MS + 1;
    const unlinked = player('C', 'p-shonen');
    unlinked.needsLogin = true;
    const mismatch = player('D', 'p-shonen');
    mismatch.dashboard.boosters.accountId = ready.dashboard.me.id;
    const manual = player('E', 'p-shonen');
    manual.account.mode = 'manual';
    const profiles = [ready, expired, unlinked, mismatch, manual, player('F', 'daily'), player('G', 'removed')];
    const summary = () => renderToStaticMarkup(createElement(MultiAccountSummary, {
      accounts: profiles, onOpenReadyBoosters: vi.fn(), onSyncScope: vi.fn()
    }));
    expect(profiles.filter(canOpenAccountBoosters)).toEqual([ready]);
    expect(summary()).not.toMatch(/btn--primary"[^>]+disabled/);
    ready.settings.masterEnabled = false;
    expect(profiles.filter(canOpenAccountBoosters)).toEqual([]);
    expect(summary()).toMatch(/btn--primary"[^>]+disabled/);
    expect(card(mismatch)).not.toContain('Cyberpunk');
  });
});
