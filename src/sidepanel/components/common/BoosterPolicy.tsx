import {
  BOOSTER_FRESHNESS_MS, isStrictBoosterMode, planBoosterOpening, selectedBoosterId
} from '../../../lib/booster-selection';
import type { DashboardState } from '../../../types/kyara';
import type { KyaraSettings } from '../../../types/settings';
import '../../styles/booster-policy.css';

interface BoosterPolicyProps {
  dashboard: DashboardState | null;
  settings: Partial<KyaraSettings>;
  onUpdateSettings: (patch: Partial<KyaraSettings>) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

// Never display another account's packs while a profile is being refreshed.
export function currentBoosterDashboard(dashboard: DashboardState | null): DashboardState | null {
  const accountId = dashboard?.boosters?.accountId;
  return accountId != null && accountId !== String(dashboard?.me?.id) ? null : dashboard;
}

// A snapshot can expire even if no storage event arrives. Wake the view only at the
// next boundary. A fresh render then schedules the next boundary across all profiles.
export function nextBoosterBoundary(dashboard: DashboardState | null, settings: Partial<KyaraSettings>) {
  if (!isStrictBoosterMode(settings)) return Infinity;
  const now = Date.now();
  const { target } = planBoosterOpening(dashboard, settings, now);
  const expiry = dashboard?.boosters?.observedAt + BOOSTER_FRESHNESS_MS + 1;
  if (!Number.isFinite(expiry) || expiry <= now || expiry > now + BOOSTER_FRESHNESS_MS + 1) return Infinity;
  const schedule = target?.schedule;
  if (!schedule) return expiry;
  return Math.min(expiry, ...[Date.parse(schedule.start), Date.parse(schedule.end)].filter(time => time > now));
}

export function watchBoosterBoundary(deadline: number, render: () => void) {
  if (!Number.isFinite(deadline)) return;
  const timer = window.setTimeout(render, Math.max(0, deadline - Date.now()));
  return () => window.clearTimeout(timer);
}

export function automaticBoosterPatch(strategy: 'new' | 'ev'): Partial<KyaraSettings> {
  return {
    autoBoosterStrategy: strategy,
    autoOpenMode: strategy === 'ev' ? 'recommended_ev' : 'recommended_new',
    autoOpenCustomPackId: ''
  };
}

/** The saved profile is the single source of truth, including when a pack disappears. */
export function BoosterPolicy({ dashboard, settings, onUpdateSettings, t }: BoosterPolicyProps) {
  const current = currentBoosterDashboard(dashboard);
  const { strict, target, reason, priority } = planBoosterOpening(current, settings);
  const selected = selectedBoosterId(settings);
  const strategy = settings.autoBoosterStrategy === 'ev' || settings.autoOpenMode === 'recommended_ev' ? 'ev' : 'new';
  const all = strict && Array.isArray(current?.boosters?.all) ? current.boosters.all : [];
  const occurrences = new Map<string, number>();
  for (const p of all) occurrences.set(p?.packId, (occurrences.get(p?.packId) ?? 0) + 1);
  const packs = all.filter(p => {
    const id = selectedBoosterId({ autoOpenMode: 'custom', autoOpenCustomPackId: p?.packId });
    if (!id || occurrences.get(id) !== 1) return false;
    // Keep temporarily unavailable targets selectable. A paid-only pack with no
    // grant is never a candidate for free auto-opening.
    return id === selected || p.usesFreePacks || p.grantOnly || p.chakraPrice === 0 || p.openableFreeCount > 0;
  });
  const wait = reason ?? (!settings.masterEnabled || !settings.autoBoosterEnabled ? 'paused' : null);

  return (
    <div className="booster-policy" role="group" aria-label={t('packPilot')}>
      <div className="booster-policy__fields">
        <label>
          {t('packPilot')}
          <select name="boosterMode" value={strict ? 'custom' : 'auto'}
            onChange={event => onUpdateSettings(event.currentTarget.value === 'custom'
              ? { autoOpenMode: 'custom', autoOpenCustomPackId: '' }
              : automaticBoosterPatch(strategy))}>
            <option value="auto">{t('packAuto')}</option>
            <option value="custom">{t('packSpecific')}</option>
          </select>
        </label>
        {strict ? (
          <label>
            {t('packTarget')}
            <select name="boosterTarget" value={selected}
              onChange={event => onUpdateSettings({ autoOpenMode: 'custom', autoOpenCustomPackId: event.currentTarget.value })}>
              <option value="">{t('packChoose')}</option>
              {selected && !target && (
                <option value={selected} disabled>{reason === 'stale' ? selected : t('packMissingTarget', { id: selected })}</option>
              )}
              {packs.map(pack => <option key={pack.packId} value={pack.packId}>{pack.name || pack.packId}</option>)}
            </select>
          </label>
        ) : (
          <label>
            {t('packStrategy')}
            <select name="boosterStrategy" value={strategy}
              onChange={event => onUpdateSettings(automaticBoosterPatch(event.currentTarget.value === 'ev' ? 'ev' : 'new'))}>
              <option value="new">{t('packGoalNew')}</option>
              <option value="ev">{t('packGoalValue')}</option>
            </select>
          </label>
        )}
      </div>
      <div className="booster-policy__status" role="status" data-reason={wait || undefined}>
        {!strict && target && (
          <span>{t(priority ? `packPriority_${priority}` : 'packPilotTarget')} · <strong>{target.name}</strong></span>
        )}
        {wait ? <span>{t(`packWait_${wait}`)}</span>
          : strict ? <span>{t('packExclusive')}</span>
          : !target && <span>{t('packNoTarget')}</span>}
      </div>
    </div>
  );
}
