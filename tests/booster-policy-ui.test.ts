import { afterEach, describe, expect, it, vi } from 'vitest';
import { Children, createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BOOSTER_FRESHNESS_MS, type BoosterWaitReason } from '../src/lib/booster-selection';
import { boosterWaitText } from '../src/lib/booster-wait';
import { setLanguage, t } from '../src/lib/i18n';
import { boosterTranslations } from '../src/lib/i18n/booster';
import { DEFAULT_SETTINGS, mergeSettings, type KyaraSettings } from '../src/types/settings';
import type { DashboardState } from '../src/types/kyara';
import { BoosterPolicy, nextBoosterBoundary, watchBoosterBoundary } from '../src/sidepanel/components/common/BoosterPolicy';
import { PresetsBar } from '../src/sidepanel/components/common/PresetsBar';
import { AutopilotTab } from '../src/sidepanel/components/tabs/AutopilotTab';
import { BoostersTab } from '../src/sidepanel/components/tabs/BoostersTab';
import { DEFAULT_CUMULATIVE_STATS } from '../src/sidepanel/hooks/useJournal';
import { previewBoosters } from '../src/sidepanel/preview-boosters';

function dashboard(pity = 112, goldenIn = 4): DashboardState {
  return {
    authenticated: true,
    me: { id: 8, freePacks: 4, freePacksMax: 10, chakra: 850, pity, goldenIn },
    boosters: previewBoosters('8', 4, pity, goldenIn)
  };
}

const custom: KyaraSettings = { ...DEFAULT_SETTINGS, autoOpenMode: 'custom', autoOpenCustomPackId: 'p-shonen' };

function renderPolicy(state = dashboard(), settings = custom) {
  return renderToStaticMarkup(createElement(BoosterPolicy, { dashboard: state, settings, t, onUpdateSettings: vi.fn() }));
}

// Exercise the handlers of the stateless controls without a browser or a Chrome session.
function controls(node: ReactNode, tag: string): Array<Record<string, any>> {
  return Children.toArray(node).flatMap(child => {
    if (!isValidElement(child)) return [];
    const props = child.props as Record<string, any>;
    return child.type === tag ? [props] : controls(props.children, tag);
  });
}

function choose(settings: KyaraSettings, name: string, value: string) {
  const update = vi.fn();
  const view = BoosterPolicy({ dashboard: dashboard(), settings, t, onUpdateSettings: update });
  const control = controls(view, 'select').find(select => select.name === name);
  control.onChange({ currentTarget: { value } });
  expect(update).toHaveBeenCalledTimes(1);
  return mergeSettings(settings, update.mock.calls[0][0]);
}

function farm(settings: KyaraSettings) {
  const update = vi.fn();
  const presets = PresetsBar({ settings, onUpdateSettings: update, onToast: vi.fn() }) as ReactNode;
  controls(presets, 'button').find(button => button.title === t('panelPresetFarmName')).onClick();
  return mergeSettings(settings, update.mock.calls[0][0]);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setLanguage('fr');
});

describe('Chrome booster controls', () => {
  it('switches modes explicitly, never preselects a pack and keeps the selected ID through a preset', () => {
    const strict = choose(DEFAULT_SETTINGS, 'boosterMode', 'custom');
    expect(strict).toMatchObject({ autoOpenMode: 'custom', autoOpenCustomPackId: '' });
    expect(renderPolicy(dashboard(), strict)).toContain('data-reason="select"');
    const chosen = choose(strict, 'boosterTarget', 'p-shonen');
    expect(farm(chosen)).toMatchObject({ autoOpenMode: 'custom', autoOpenCustomPackId: 'p-shonen', autoBoosterStrategy: 'ev' });
    const auto = choose(farm(chosen), 'boosterMode', 'auto');
    expect(auto).toMatchObject({ autoOpenMode: 'recommended_ev', autoOpenCustomPackId: '', autoBoosterStrategy: 'ev' });
    const cards = choose(auto, 'boosterStrategy', 'new');
    expect(cards).toMatchObject({ autoOpenMode: 'recommended_new', autoBoosterStrategy: 'new' });
    expect(renderPolicy(dashboard(), cards)).toContain('<strong>Shōnen Mix</strong>');
    expect(choose(cards, 'boosterStrategy', 'ev')).toMatchObject({ autoOpenMode: 'recommended_ev', autoBoosterStrategy: 'ev' });
  });

  it.each([
    [112, 4, 'Cyberpunk'],
    [249, 4, 'Pack Dark Fantasy'],
    [112, 1, 'Cyberpunk']
  ] as const)('shows the same Farm Chakra recommendation in both panels at pity %i and golden in %i', (pity, goldenIn, pack) => {
    const props = { dashboard: dashboard(pity, goldenIn), settings: farm(DEFAULT_SETTINGS), onUpdateSettings: vi.fn(), onToast: vi.fn() };
    const boosters = renderToStaticMarkup(createElement(BoostersTab, { ...props, onRefresh: vi.fn() }));
    const home = renderToStaticMarkup(createElement(AutopilotTab, {
      ...props, stats: DEFAULT_CUMULATIVE_STATS, journal: [], bestPulls: [],
      onResetRoi: vi.fn(), onClearJournal: vi.fn(), onClearBestPulls: vi.fn()
    }));
    expect(boosters).toContain('<strong>' + pack + '</strong>');
    expect(boosters).toContain('<h3>' + pack + '</h3>');
    expect(home).toContain('class="v3-mod-metric">' + pack + '</div>');
    expect(home).toContain('class="v3-bento-note">' + pack);
  });

  it('explains why an automatic priority wins over the base goal', () => {
    const settings = farm(DEFAULT_SETTINGS);
    expect(renderPolicy(dashboard(249), settings)).toContain('Priorité mythique · <strong>Pack Dark Fantasy</strong>');
    expect(renderPolicy(dashboard(100, 1), settings)).toContain('Priorité au booster doré · <strong>Cyberpunk</strong>');
    expect(renderPolicy(dashboard(), { ...settings, renaissanceFocusEnabled: true }))
      .toContain('Priorité Renaissance · <strong>Shōnen Mix</strong>');
  });

  it('shows missing IDs, excludes ambiguous and paid-only targets, and keeps explicit manual actions separate', () => {
    const state = dashboard();
    const settings = { ...custom, autoOpenCustomPackId: 'old-event' };
    const all = state.boosters.all;
    all.push({ ...all[0], packId: 'paid', name: 'Paid pack', usesFreePacks: false, openableFreeCount: 0 });
    all.push({ ...all[0], packId: 'repeat' }, { ...all[0], packId: 'repeat' });
    const policy = renderPolicy(state, settings);
    expect(policy).toContain('value="old-event" disabled="" selected=""');
    expect(policy).toContain('data-reason="missing"');
    expect(policy).toContain('value="daily"');
    expect(policy).not.toContain('value="paid"');
    expect(policy).not.toContain('value="repeat"');
    const html = renderToStaticMarkup(createElement(BoostersTab, {
      dashboard: state, settings, onUpdateSettings: vi.fn(), onRefresh: vi.fn(), onToast: vi.fn()
    }));
    expect(html).toContain('Ouverture manuelle');
    expect(html).not.toContain('<h3>Shōnen Mix</h3>');
    expect(html).toContain('<h4>Shōnen Mix</h4>');
    expect(html).toContain('Ouvrir ×1');
    state.me.id = 9;
    expect(renderPolicy(state)).not.toContain('Cyberpunk');
    expect(renderPolicy(state)).toContain('data-reason="stale"');
  });

  it('refreshes the wait status at event and freshness boundaries without a new snapshot', () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    const state = dashboard();
    const now = Date.now();
    state.boosters.all[0].schedule = { start: new Date(now - 1000).toISOString(), end: new Date(now + 1000).toISOString() };
    const render = vi.fn();
    expect(renderPolicy(state)).not.toContain('data-reason');
    const deadline = nextBoosterBoundary(state, custom);
    watchBoosterBoundary(deadline, render);
    vi.advanceTimersByTime(1000);
    expect(render).toHaveBeenCalledOnce();
    expect(renderPolicy(state)).toContain('data-reason="unavailable"');
    expect(nextBoosterBoundary(state, custom)).toBe(now + BOOSTER_FRESHNESS_MS + 1);
    vi.advanceTimersByTime(BOOSTER_FRESHNESS_MS);
    expect(renderPolicy(state)).toContain('data-reason="stale"');
    expect(nextBoosterBoundary(state, custom)).toBe(Infinity);
  });

  it.each(['fr', 'en', 'es'] as const)('uses the localized engine reason for every blocked state in %s', language => {
    setLanguage(language);
    expect(Object.keys(boosterTranslations[language]).sort()).toEqual(Object.keys(boosterTranslations.fr).sort());
    const check = (reason: BoosterWaitReason, state = dashboard(), patch: Partial<KyaraSettings> = {}) => {
      const html = renderPolicy(state, { ...custom, ...patch });
      expect(html).toContain('data-reason="' + reason + '"');
      expect(html).toContain(boosterWaitText(reason));
      expect(html).not.toContain('packWait_');
    };
    check('select', dashboard(), { autoOpenCustomPackId: '' });
    check('missing', dashboard(), { autoOpenCustomPackId: 'gone' });
    check('paused', dashboard(), { masterEnabled: false });
    check('paused', dashboard(), { autoBoosterEnabled: false });
    check('daily', dashboard(), { autoOpenCustomPackId: 'daily' });
    check('reserve', dashboard(), { autoBoosterReserveFree: 4 });
    check('batch', dashboard(), { autoOpenMinBatch: 8 });
    check('pity', dashboard(249));
    check('golden', dashboard(112, 1));
    const state = dashboard();
    state.boosters.pityKnown = false;
    check('counters', state);
    const pack = state.boosters.all[0];
    pack.grantOnly = true;
    check('bonus', state);
    pack.canOpenNow = false;
    check('unavailable', state);
    pack.quotaKnown = false;
    check('quota', state);
    pack.costKnown = false;
    check('cost', state);
    state.boosters.observedAt = 0;
    check('stale', state);
  });
});
