import type { UpdateState } from '../types/updates';

const GITHUB_RELEASE_API = 'https://api.github.com/repos/H1B0B0/kyara-manager/releases/latest';
const REMOTE_POLL_INTERVAL_MS = 15 * 60 * 1000;
const CWS_AUTO_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const RELOAD_MODAL_DELAY_MS = 2000;

let applying: Promise<void> | null = null;
let checking: Promise<void> | null = null;
let remotePolling: Promise<void> | null = null;
let crxReadyVersion: string | null = null;

export function isCwsManaged(): boolean {
  return Boolean((chrome.runtime?.getManifest?.() as any)?.update_url);
}

export function getCwsStoreUrl(): string | undefined {
  return chrome.runtime?.id ? `https://chromewebstore.google.com/detail/${chrome.runtime.id}` : undefined;
}

async function readUpdate(): Promise<{ kmUpdate?: UpdateState }> {
  return await chrome.storage.local.get('kmUpdate') as { kmUpdate?: UpdateState };
}

async function storeUpdate(patch: Partial<UpdateState>): Promise<void> {
  const { kmUpdate } = await readUpdate();
  // Late polling results must never hide a staged CRX. Busy tabs have already
  // suspended new actions and rely on the waiting state to finish the update.
  if (crxReadyVersion && isNewerVersion(crxReadyVersion, chrome.runtime.getManifest().version)) {
    if (patch.status === 'available' && (patch.source !== 'cws' || patch.availableVersion !== crxReadyVersion)) return;
    if (patch.status && !['available', 'waiting', 'installing'].includes(patch.status)) return;
    if (patch.cwsReady === false) return;
  }
  const cwsManaged = isCwsManaged();
  const next: UpdateState = {
    cwsInstall: cwsManaged,
    cwsUrl: getCwsStoreUrl(),
    ...kmUpdate,
    currentVersion: chrome.runtime.getManifest().version,
    ...patch
  };
  if (cwsManaged && patch.cwsInstall === undefined) {
    next.cwsInstall = true;
  }
  if (!next.cwsUrl && patch.cwsUrl === undefined) {
    next.cwsUrl = getCwsStoreUrl();
  }
  await chrome.storage.local.set({ kmUpdate: next });
}

export function isNewerVersion(remote: string, current: string): boolean {
  const valid = /^v?\d+(?:\.\d+){0,3}$/i;
  if (!valid.test(remote) || !valid.test(current)) return false;
  const parse = (v: string) =>
    v.replace(/^v/i, '').split('.').map(Number);
  const a = parse(remote);
  const b = parse(current);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i += 1) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

async function checkGithubLatestRelease(): Promise<{ version: string; releaseUrl?: string; notes?: string } | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
      const res = await fetch(GITHUB_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        ...(controller ? { signal: controller.signal } : {})
      });
      if (!res.ok) return null;
      const data: any = await res.json();
      if (data?.draft || data?.prerelease) return null;
      const rawTag = String(data?.tag_name || '').trim();
      const cleanVersion = rawTag.replace(/^v/i, '');
      if (!/^\d+\.\d+\.\d+$/.test(cleanVersion)) return null;
      const rawNotes = typeof data?.body === 'string' ? data.body.trim().slice(0, 180) : undefined;
      return {
        version: cleanVersion,
        releaseUrl: typeof data?.html_url === 'string' ? data.html_url : undefined,
        notes: rawNotes
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

async function storeGithubRelease(
  remote: { version: string; releaseUrl?: string; notes?: string },
  remoteCheckedAt?: number,
  lastCheckStatus?: UpdateState['lastCheckStatus']
): Promise<void> {
  const cwsManaged = isCwsManaged();
  await storeUpdate({
    status: 'available',
    availableVersion: remote.version,
    source: 'github',
    cwsPending: cwsManaged,
    cwsReady: false,
    cwsInstall: cwsManaged,
    cwsUrl: getCwsStoreUrl(),
    releaseUrl: remote.releaseUrl,
    notes: remote.notes,
    ...(remoteCheckedAt !== undefined ? { remoteCheckedAt } : {}),
    ...(lastCheckStatus !== undefined ? { lastCheckStatus } : {}),
    error: undefined
  });
}

export function applyPendingUpdate(): Promise<void> {
  if (applying) return applying;
  applying = (async () => {
    const { kmUpdate } = await readUpdate();
    if (!kmUpdate?.availableVersion || !['available', 'waiting', 'installing'].includes(kmUpdate.status)) return;
    if (kmUpdate.source === 'github') {
      if (isCwsManaged()) {
        await storeUpdate({
          status: 'idle',
          availableVersion: undefined,
          source: undefined,
          cwsPending: false,
          cwsReady: false,
          releaseUrl: undefined,
          notes: undefined,
          error: undefined
        });
      }
      return;
    }
    if (kmUpdate.source !== 'cws') return;
    if (!isNewerVersion(kmUpdate.availableVersion, chrome.runtime.getManifest().version)) {
      await storeUpdate({ status: 'idle', source: undefined, availableVersion: undefined, cwsReady: false, cwsPending: false });
      return;
    }
    if (!kmUpdate.cwsReady && crxReadyVersion !== kmUpdate.availableVersion) return;

    const tabs = await chrome.tabs.query({ url: ['https://kyara.games/*', 'https://*.kyara.games/*'] });
    const results = await Promise.all(tabs.filter((tab) => tab.id !== undefined).map(async (tab) => {
      try { return await chrome.tabs.sendMessage(tab.id!, { type: 'km:prepare-update' }); }
      catch { return null; } // A closed or uninjected tab has no extension operation to finish.
    }));
    if (results.some((result) => result?.busy)) {
      await storeUpdate({ status: 'waiting' });
      return;
    }
    await storeUpdate({ status: 'installing', cwsPending: false, cwsReady: true });
    // Keep the "Kyara Manager se met à jour" indicator visible before reloading extension contexts.
    await new Promise((resolve) => setTimeout(resolve, RELOAD_MODAL_DELAY_MS));
    chrome.runtime.reload();
  })().finally(() => { applying = null; });
  return applying;
}

// A check only discovers a candidate. Chrome signals a staged CRX separately,
// possibly after the current service worker has stopped.
async function recordCandidate(version?: string): Promise<void> {
  if (crxReadyVersion) return applyPendingUpdate();
  if (!version || !isNewerVersion(version, chrome.runtime.getManifest().version)) {
    await storeUpdate({ status: 'no_update', source: undefined, availableVersion: undefined, cwsReady: false });
    return;
  }
  await storeUpdate({
    status: 'waiting', availableVersion: version, source: 'cws', cwsPending: false,
    cwsReady: false, lastCheckStatus: 'update_available', dismissedVersion: undefined, error: undefined
  });
  // onUpdateAvailable can arrive while storage.local.set is pending.
  if (crxReadyVersion) await updateAvailable(crxReadyVersion);
}

export async function updateAvailable(version: string): Promise<void> {
  if (!isNewerVersion(version, chrome.runtime.getManifest().version)) return;
  if (crxReadyVersion && isNewerVersion(crxReadyVersion, version)) return;
  crxReadyVersion = version;
  const { kmUpdate } = await readUpdate();
  const alreadyApplying = Boolean(
    applying &&
    kmUpdate?.availableVersion === version &&
    kmUpdate?.cwsReady === true &&
    (kmUpdate.status === 'waiting' || kmUpdate.status === 'installing')
  );
  if (!alreadyApplying) {
    await storeUpdate({
      status: 'available',
      availableVersion: version,
      source: 'cws',
      cwsPending: false,
      cwsReady: true,
      lastCheckStatus: 'update_available',
      dismissedVersion: undefined,
      error: undefined
    });
  }
  await applyPendingUpdate();
}

export async function dismissUpdateNotification(): Promise<void> {
  const { kmUpdate } = await readUpdate();
  if (!kmUpdate) return;
  if (kmUpdate.status === 'updated' || kmUpdate.status === 'error') {
    await storeUpdate({ status: 'idle', error: undefined });
    return;
  }
  if (kmUpdate.availableVersion) {
    await storeUpdate({ dismissedVersion: kmUpdate.availableVersion });
  }
}

export async function pollForUpdateSilently(force = false): Promise<void> {
  if (remotePolling) return remotePolling;
  remotePolling = (async () => {
    const cwsManaged = isCwsManaged();
    let { kmUpdate } = await readUpdate();

    if (cwsManaged && (kmUpdate?.source === 'github' || kmUpdate?.cwsPending)) {
      await storeUpdate({
        status: 'idle',
        availableVersion: undefined,
        source: undefined,
        cwsPending: false,
        cwsReady: false,
        releaseUrl: undefined,
        notes: undefined,
        error: undefined
      });
      ({ kmUpdate } = await readUpdate());
    }

    if (kmUpdate?.availableVersion && kmUpdate.cwsReady && ['available', 'waiting', 'installing'].includes(kmUpdate.status)) {
      if (kmUpdate.source === 'cws') await applyPendingUpdate();
      return;
    }

    const now = Date.now();
    const cwsInterval = CWS_AUTO_CHECK_INTERVAL_MS;
    const throttledRecently =
      kmUpdate?.lastCheckStatus === 'throttled' &&
      now - (kmUpdate?.checkedAt || 0) < CWS_AUTO_CHECK_INTERVAL_MS;
    const shouldCheckCws =
      (force || now - (kmUpdate?.checkedAt || 0) >= cwsInterval) &&
      !(throttledRecently && !force);
    const shouldCheckGithub =
      !cwsManaged &&
      (force || now - (kmUpdate?.remoteCheckedAt || 0) >= REMOTE_POLL_INTERVAL_MS);

    if (!shouldCheckCws && !shouldCheckGithub) {
      return;
    }
    const currentVersion = chrome.runtime.getManifest().version;

    try {
      if (shouldCheckCws) {
        const cws = await chrome.runtime.requestUpdateCheck().catch(() => null);
        const checkStatus: UpdateState['lastCheckStatus'] =
          cws?.status === 'update_available' || cws?.status === 'no_update' || cws?.status === 'throttled'
            ? cws.status
            : 'error';
        await storeUpdate({ checkedAt: Date.now(), lastCheckStatus: checkStatus, cwsPending: false });
        if (cws?.status === 'update_available') {
          await recordCandidate(cws.version);
          return;
        }
      }

      if (shouldCheckGithub) {
        await storeUpdate({ remoteCheckedAt: Date.now() });
        const remote = await checkGithubLatestRelease();
        if (remote && isNewerVersion(remote.version, currentVersion)) {
          await storeGithubRelease(remote);
        }
      }
    } catch {}
  })().finally(() => { remotePolling = null; });
  return remotePolling;
}

export function checkForUpdate(options: { includeRemote?: boolean; bypassThrottle?: boolean } = {}): Promise<void> {
  if (checking) return checking;
  checking = (async () => {
    const cwsManaged = isCwsManaged();
    let { kmUpdate } = await readUpdate();

    if (cwsManaged && (kmUpdate?.source === 'github' || kmUpdate?.cwsPending)) {
      await storeUpdate({
        status: 'idle',
        availableVersion: undefined,
        source: undefined,
        cwsPending: false,
        cwsReady: false,
        releaseUrl: undefined,
        notes: undefined,
        error: undefined
      });
      ({ kmUpdate } = await readUpdate());
    }

    if (kmUpdate?.availableVersion && kmUpdate.cwsReady && ['available', 'waiting', 'installing'].includes(kmUpdate.status) && kmUpdate.source === 'cws') {
      await applyPendingUpdate();
      return;
    }

    if (!options.bypassThrottle && Date.now() - (kmUpdate?.checkedAt || 0) < 60000) {
      await storeUpdate({ status: 'throttled', lastCheckStatus: 'throttled', cwsPending: false });
      return;
    }
    await storeUpdate({ status: 'checking', checkedAt: Date.now(), cwsPending: false, error: undefined });
    try {
      const result = await chrome.runtime.requestUpdateCheck();
      if (result.status === 'update_available') {
        await recordCandidate(result.version);
        return;
      }

      if (!cwsManaged && options.includeRemote && (result.status === 'no_update' || result.status === 'throttled')) {
        const remote = await checkGithubLatestRelease();
        const currentVersion = chrome.runtime.getManifest().version;
        if (remote && isNewerVersion(remote.version, currentVersion)) {
          await storeGithubRelease(remote, Date.now(), result.status);
          return;
        }
      }

      const latest = await readUpdate();
      const currentVersion = chrome.runtime.getManifest().version;
      if (
        !cwsManaged &&
        latest.kmUpdate?.availableVersion &&
        latest.kmUpdate.source === 'github' &&
        isNewerVersion(latest.kmUpdate.availableVersion, currentVersion)
      ) {
        await storeUpdate({
          status: 'available',
          cwsPending: false,
          cwsReady: false,
          lastCheckStatus: result.status
        });
      } else {
        await storeUpdate({
          status: result.status,
          lastCheckStatus: result.status,
          cwsPending: false
        });
      }
    } catch (err: any) {
      await storeUpdate({ status: 'error', lastCheckStatus: 'error', cwsPending: false, error: String(err?.message || err) });
    }
  })().finally(() => { checking = null; });
  return checking;
}
