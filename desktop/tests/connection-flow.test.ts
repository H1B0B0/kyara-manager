import { describe, expect, it } from 'vitest';
import type { AccountSnapshot } from '../src/shared/types';
import { computeConnectionProgress } from '../src/renderer/connection-helpers';

function makeSnapshot(id: string, opts: { needsLogin?: boolean; synced?: boolean } = {}): AccountSnapshot {
  return {
    account: { id, name: `Compte ${id}`, mode: 'silent', createdAt: 1 },
    settings: {},
    dashboard: opts.synced ? { authenticated: true, updatedAt: Date.now(), me: { pseudo: `User_${id}`, chakra: 100 } } : null,
    bestPulls: [],
    journal: [],
    cumulativeStats: null,
    pinnedCards: [],
    wishlist: [],
    ownedIds: [],
    url: 'https://kyara.games/',
    loading: false,
    busy: false,
    gamesTabOpen: false,
    needsLogin: Boolean(opts.needsLogin),
    lastError: null
  };
}

describe('computeConnectionProgress', () => {
  it('stays at step 1 when no accounts are connected yet', () => {
    const res = computeConnectionProgress([makeSnapshot('1', { needsLogin: true })]);
    expect(res.step).toBe(1);
    expect(res.connectedCount).toBe(0);
    expect(res.pendingLogin).toHaveLength(1);
  });

  it('moves to step 2 when at least one account is connected but others wait or are still syncing', () => {
    const partial = computeConnectionProgress([
      makeSnapshot('1', { needsLogin: false, synced: true }),
      makeSnapshot('2', { needsLogin: true })
    ]);
    expect(partial.step).toBe(2);
    expect(partial.connectedCount).toBe(1);
    expect(partial.pendingLogin).toHaveLength(1);

    const syncing = computeConnectionProgress([makeSnapshot('1', { needsLogin: false, synced: false })]);
    expect(syncing.step).toBe(2);
    expect(syncing.syncingCount).toBe(1);
    expect(syncing.pendingLogin).toHaveLength(0);
  });

  it('reaches step 3 when all accounts are connected and synced', () => {
    const res = computeConnectionProgress([
      makeSnapshot('1', { needsLogin: false, synced: true }),
      makeSnapshot('2', { needsLogin: false, synced: true })
    ]);
    expect(res.step).toBe(3);
    expect(res.connectedCount).toBe(2);
    expect(res.syncingCount).toBe(0);
    expect(res.pendingLogin).toHaveLength(0);
  });
});
