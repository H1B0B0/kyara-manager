import { KyaraSettings, DEFAULT_SETTINGS, normalizeSettings } from '../types/settings';
import { ActiveListingInfo, PullEventDetail } from './types';
import { setLanguage } from '../lib/i18n';

export const state = {
  currentSettings: { ...DEFAULT_SETTINGS } as KyaraSettings,
  settingsRevision: 0,
  // Invalidate queued pulls when the session, snapshot or counters change.
  boosterRevision: 0,
  boosterObservedAt: 0,
  isCycleRunning: false,
  isMarketWatchRunning: false,
  isOperationRunning: false,
  updatePending: false,
  disposed: false,
  isLiveOpening: false,
  isGamesRunning: false,
  spaPilotOwner: null as string | null,
  /** Set by scheduled cycles only: lets long loops stop as soon as the user turns the autopilot off. */
  abortWhenMasterOff: false,
  loopTimer: null as any,
  previousActiveListings: new Map<string, ActiveListingInfo>(),
  lastPullEvents: [] as PullEventDetail[],
  lastManualPullAt: 0,
  apiCooldownUntil: 0,
  apiRateLimitStreak: 0
};

export async function loadSettings(): Promise<KyaraSettings> {
  const revision = state.settingsRevision;
  try {
    const { settings } = (await chrome.storage.local.get('settings')) as { settings?: Partial<KyaraSettings> };
    // A pause or revoked permission delivered by storage.onChanged takes
    // precedence over a stale read started before that notification.
    if (revision !== state.settingsRevision) return state.currentSettings;
    state.currentSettings = normalizeSettings(settings);
    setLanguage(state.currentSettings.language || 'auto');
    if (!settings) {
      await chrome.storage.local.set({ settings: state.currentSettings });
    }
  } catch {
    state.currentSettings = { ...DEFAULT_SETTINGS, masterEnabled: false, dryRun: true };
  }
  return state.currentSettings;
}

export function restartLoopTimer(onTick: () => void): void {
  if (state.loopTimer) clearInterval(state.loopTimer);
  const intervalMs = Math.max(20, Number(state.currentSettings.loopIntervalSec || 45)) * 1000;
  state.loopTimer = setInterval(() => {
    if (!chrome.runtime?.id) {
      clearInterval(state.loopTimer);
      return;
    }
    if (state.currentSettings.masterEnabled && !state.updatePending) {
      onTick();
    }
  }, intervalMs);
}
