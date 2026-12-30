import { planBoosterOpening } from '../../../src/lib/booster-selection';
import type { DashboardState } from '../../../src/types/kyara';
import { normalizeSettings } from '../../../src/types/settings';
import type { AccountSnapshot } from '../shared/types';
import { extractAccountMetrics } from './dashboard-metrics';

export function accountBoosterState(snap: AccountSnapshot) {
  return {
    dashboard: snap.needsLogin || snap.isGuest ? null : snap.dashboard as DashboardState | null,
    settings: normalizeSettings({
      ...snap.settings,
      masterEnabled: snap.account.mode !== 'manual' && snap.settings.masterEnabled === true
    })
  };
}

/** Bind the click to the Kyara player and pack before the IPC message can queue. */
export function accountBoosterCommand(snap: AccountSnapshot) {
  if (snap.busy || snap.needsLogin || snap.isGuest || !snap.dashboard?.authenticated) return null;
  const { dashboard, settings } = accountBoosterState(snap);
  const playerId = dashboard?.me?.id;
  if (playerId == null || !String(playerId).trim()) return null;

  const plan = planBoosterOpening(dashboard, settings);
  if (plan.reason) return null;
  if (plan.strict) {
    if (!plan.target || plan.count <= 0) return null;
  } else {
    // Auto keeps the existing manual "open recommended" action, including during a pause.
    const metrics = extractAccountMetrics(snap);
    const free = metrics.freePacks > (Number(settings.autoBoosterReserveFree) || 0);
    const bonus = settings.autoOpenUseBonusPacks && (
      metrics.bonusPacks > 0 || dashboard?.boosters?.all?.some(p => (p.autoOpenableFreeCount ?? 0) > 0)
    );
    if (!free && !bonus) return null;
  }

  return {
    type: 'km:cmd:open-recommended' as const,
    expectedPackId: plan.strict ? plan.target.packId : null,
    expectedPlayerId: String(playerId)
  };
}

export function canOpenAccountBoosters(snap: AccountSnapshot) {
  return accountBoosterCommand(snap) !== null;
}
