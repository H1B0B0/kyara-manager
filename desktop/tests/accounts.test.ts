import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountStore } from '../src/main/accounts';

const tmpDirs: string[] = [];

function makeTempStore(): AccountStore {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-desktop-acc-'));
  tmpDirs.push(dir);
  return new AccountStore(dir);
}

afterEach(() => {
  while (tmpDirs.length) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('AccountStore', () => {
  it('switches A → B → A without changing either profile’s login, mode, pilot or saved manual state', () => {
    const store = makeTempStore();
    const first = store.getAccounts()[0];
    store.updateAccount(first.id, { mode: 'hybrid' });
    const second = store.createAccount('B', 'manual');
    store.storageSet(first.id, 'local', { settings: { masterEnabled: true }, kmDashboard: { authenticated: true, me: { id: 'alice' } } });
    store.storageSet(second.id, 'local', { settings: { masterEnabled: false }, kmDashboard: { authenticated: false } });
    store.storageSet(second.id, 'session', { kmPrevMasterEnabled: true });

    for (const id of [first.id, second.id, first.id]) {
      store.updateConfig({ selectedAccountId: id });
      expect(store.getConfig().selectedAccountId).toBe(id);
      expect(store.getAccount(first.id)?.mode).toBe('hybrid');
      expect(store.getAccount(second.id)?.mode).toBe('manual');
      expect(store.storageGet(first.id, 'local', ['settings', 'kmDashboard'])).toEqual({
        settings: { masterEnabled: true }, kmDashboard: { authenticated: true, me: { id: 'alice' } }
      });
      expect(store.storageGet(second.id, 'local', ['settings', 'kmDashboard'])).toEqual({
        settings: { masterEnabled: false }, kmDashboard: { authenticated: false }
      });
      expect(store.storageGet(second.id, 'session', 'kmPrevMasterEnabled')).toEqual({ kmPrevMasterEnabled: true });
    }
  });

  it('initializes one default silent account and isolates per-account local storage across reloads', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-desktop-persist-'));
    tmpDirs.push(dir);

    const store1 = new AccountStore(dir);
    const acc1 = store1.getAccounts()[0];
    expect(acc1.mode).toBe('silent');

    const acc2 = store1.createAccount('Compte Alt');
    store1.storageSet(acc1.id, 'local', { settings: { masterEnabled: true, autoBoosterEnabled: true }, secret: 'A' });
    store1.storageSet(acc2.id, 'local', { settings: { masterEnabled: false, autoBoosterEnabled: false }, secret: 'B' });

    const reloaded = new AccountStore(dir);
    expect(reloaded.getAccounts()).toHaveLength(2);
    expect(reloaded.storageGet(acc1.id, 'local', ['secret', 'settings'])).toEqual({
      secret: 'A',
      settings: { masterEnabled: true, autoBoosterEnabled: true }
    });
    expect(reloaded.storageGet(acc2.id, 'local', ['secret', 'settings'])).toEqual({
      secret: 'B',
      settings: { masterEnabled: false, autoBoosterEnabled: false }
    });
  });

  it('scopes onStorageChanged notifications and session storage strictly per account', () => {
    const store = makeTempStore();
    const acc1 = store.getAccounts()[0];
    const acc2 = store.createAccount('Compte 2');
    const events: Array<{ acc: string; area: string; keys: string[] }> = [];
    store.onStorageChanged((acc, area, changes) => {
      events.push({ acc, area, keys: Object.keys(changes) });
    });

    store.storageSet(acc1.id, 'session', { token: 't1' });
    store.storageSet(acc2.id, 'local', { kmDashboard: { me: { chakra: 500 } } });
    store.storageRemove(acc2.id, 'local', 'kmDashboard');

    expect(store.storageGet(acc1.id, 'session', 'token')).toEqual({ token: 't1' });
    expect(store.storageGet(acc2.id, 'session', 'token')).toEqual({});
    expect(events).toEqual([
      { acc: acc1.id, area: 'session', keys: ['token'] },
      { acc: acc2.id, area: 'local', keys: ['kmDashboard'] },
      { acc: acc2.id, area: 'local', keys: ['kmDashboard'] }
    ]);
  });

  it('prevents deleting the last account and updates selectedAccountId safely when deleting another', () => {
    const store = makeTempStore();
    const acc1 = store.getAccounts()[0];
    expect(store.deleteAccount(acc1.id)).toBe(false);

    const acc2 = store.createAccount('Compte 2');
    expect(store.getConfig().selectedAccountId).toBe(acc2.id);
    expect(store.deleteAccount(acc2.id)).toBe(true);
    expect(store.getAccounts()).toHaveLength(1);
    expect(store.getConfig().selectedAccountId).toBe(acc1.id);
    const spy = vi.fn();
    store.onStorageChanged(spy);
    store.storageSet(acc1.id, 'local', { a: 1 });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('supports creating an account directly in hybrid mode for immediate login and defaults to silent', () => {
    const store = makeTempStore();
    const accHybrid = store.createAccount('Smurf', 'hybrid');
    const accSilent = store.createAccount('Alt Silent');

    expect(accHybrid.mode).toBe('hybrid');
    expect(accSilent.mode).toBe('silent');
    expect(store.getAccount(accHybrid.id)?.mode).toBe('hybrid');
    expect(store.getAccount(accSilent.id)?.mode).toBe('silent');
  });

  it('seeds newly created accounts with masterEnabled paused until login is finished', () => {
    const store = makeTempStore();
    const initial = store.getAccounts()[0];
    const created = store.createAccount('Nouveau Smurf', 'hybrid');

    expect(store.storageGet(initial.id, 'local', 'settings')).toEqual({ settings: { masterEnabled: false } });
    expect(store.storageGet(created.id, 'local', 'settings')).toEqual({ settings: { masterEnabled: false } });
  });

  it('coalesces rapid async local writes, stores compact JSON, and flushes synchronously on demand', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-desktop-async-'));
    tmpDirs.push(dir);
    const store = new AccountStore(dir, { asyncLocalPersist: true, persistDebounceMs: 35 });
    const acc = store.getAccounts()[0];
    const storageFile = path.join(dir, 'accounts', acc.id, 'storage.json');

    store.storageSet(acc.id, 'local', { step: 1 });
    store.storageSet(acc.id, 'local', { step: 2, payload: { nested: [1, 2, 3] } });
    // Debounce should not have written the final key yet before flush/timer
    store.flushPendingWrites();

    const rawAfterFlush = fs.readFileSync(storageFile, 'utf8');
    expect(rawAfterFlush).not.toContain('\n  ');
    expect(JSON.parse(rawAfterFlush)).toMatchObject({ step: 2, payload: { nested: [1, 2, 3] } });

    store.storageSet(acc.id, 'local', { step: 3 });
    // The timer only starts the async write. Wait for the atomic rename too,
    // including on hosts busy packaging the other review targets.
    await vi.waitFor(() => {
      const rawAfterDebounce = fs.readFileSync(storageFile, 'utf8');
      expect(JSON.parse(rawAfterDebounce)).toMatchObject({ step: 3 });
    }, { timeout: 2000, interval: 20 });
  });
});
