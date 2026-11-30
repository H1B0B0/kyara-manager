import type { AccountSnapshot } from '../shared/types';
import { extractAccountMetrics } from './dashboard-metrics';

export interface ConnectionProgress {
  total: number;
  connectedCount: number;
  syncingCount: number;
  pendingLogin: AccountSnapshot[];
  step: 1 | 2 | 3;
}

/** Summarizes onboarding & Kyara session status across all configured desktop accounts. */
export function computeConnectionProgress(accounts: AccountSnapshot[]): ConnectionProgress {
  const total = accounts.length;
  const pendingLogin = accounts.filter((a) => a.needsLogin);
  const connected = accounts.filter((a) => !a.needsLogin);
  const synced = connected.filter((a) => extractAccountMetrics(a).synced);
  const syncingCount = Math.max(0, connected.length - synced.length);

  let step: 1 | 2 | 3 = 1;
  if (connected.length > 0 && pendingLogin.length === 0 && syncingCount === 0) {
    step = 3;
  } else if (connected.length > 0) {
    step = 2;
  }

  return {
    total,
    connectedCount: connected.length,
    syncingCount,
    pendingLogin,
    step
  };
}
