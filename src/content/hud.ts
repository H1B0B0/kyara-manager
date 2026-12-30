import { state, loadSettings } from './state';
import { appendJournal } from './journal';
import { runAutomationCycle } from './automation/cycle';
import { toggleCockpitOverlay } from './overlay';
import { formatNumber, t } from '../lib/i18n';
import { resolveListingLimit } from '../lib/analytics/limits';
import type { UpdateState } from '../types/updates';

function renderUpdateToast(update: UpdateState | null | undefined): void {
  const toast = document.getElementById('km-update-toast');
  const dot = document.getElementById('km-hud-dot');
  const status = update?.status || 'idle';
  const hasPendingDot =
    status === 'waiting' ||
    status === 'installing' ||
    (status === 'available' && Boolean(update?.availableVersion) && update?.dismissedVersion !== update.availableVersion);
  const showNonBlockingPill = status === 'waiting' || status === 'installing';

  dot?.classList.toggle('has-update', Boolean(hasPendingDot));
  if (!toast) return;

  if (!showNonBlockingPill) {
    toast.hidden = true;
    toast.classList.remove('km-update-toast--modal');
    delete toast.dataset.status;
    return;
  }

  const versionEl = document.getElementById('km-update-toast-version');
  const titleEl = document.getElementById('km-update-toast-title');
  const descEl = document.getElementById('km-update-toast-desc');
  const progressEl = document.getElementById('km-update-toast-progress') as HTMLProgressElement | null;
  if (!titleEl || !descEl || !progressEl) return;

  const badgeVer = update?.availableVersion || update?.currentVersion || '';
  if (versionEl) {
    versionEl.textContent = badgeVer ? `v${badgeVer}` : '';
    versionEl.hidden = !badgeVer;
  }
  toast.dataset.status = status;
  toast.classList.remove('km-update-toast--modal');

  titleEl.textContent = t('shellHudUpdateUpdating', { version: badgeVer });
  descEl.textContent = status === 'waiting' ? t('shellHudUpdateWaitingDesc') : t('shellHudUpdateInstallingDesc');
  progressEl.hidden = false;
  toast.hidden = false;
}

export function mountFloatingHud(): () => void {
  document.getElementById('km-floating-hud')?.remove();
  document.getElementById('km-update-toast')?.remove();
  let disposed = false;

  const hud = document.createElement('aside');
  hud.id = 'km-floating-hud';
  hud.className = 'km-hud';
  hud.setAttribute('aria-label', 'Kyara Manager Autopilot');

  let isCollapsed = false;
  try {
    isCollapsed = localStorage.getItem('km_hud_collapsed') === '1';
  } catch {}
  if (isCollapsed) hud.classList.add('is-collapsed');

  const seal = document.createElement('button');
  seal.type = 'button';
  seal.className = 'km-hud__seal';
  seal.id = 'km-hud-dot';
  seal.textContent = '操';
  seal.title = t('shellHudToggleTooltip');
  seal.addEventListener('click', () => {
    hud.classList.toggle('is-collapsed');
    try {
      localStorage.setItem('km_hud_collapsed', hud.classList.contains('is-collapsed') ? '1' : '0');
    } catch {}
  });

  const info = document.createElement('div');
  info.className = 'km-hud__info';

  const titleRow = document.createElement('div');
  titleRow.className = 'km-hud__title-row';

  const title = document.createElement('strong');
  title.className = 'km-hud__title';
  title.textContent = 'KYARA MANAGER';

  const pill = document.createElement('span');
  pill.className = 'km-hud__status-pill';
  pill.id = 'km-hud-pill';
  pill.textContent = t('shellHudPauseBadge');

  titleRow.append(title, pill);

  const meta = document.createElement('span');
  meta.className = 'km-hud__meta';
  meta.id = 'km-hud-meta';
  meta.textContent = t('shellHudSyncing');

  info.append(titleRow, meta);

  const sep = document.createElement('span');
  sep.className = 'km-hud__sep';
  sep.setAttribute('aria-hidden', 'true');

  const actions = document.createElement('div');
  actions.className = 'km-hud__actions';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'km-hud__btn km-hud__btn--toggle';
  toggleBtn.id = 'km-hud-toggle';
  toggleBtn.textContent = t('shellHudAutoOff');
  toggleBtn.addEventListener('click', async () => {
    await loadSettings();
    const next = !state.currentSettings.masterEnabled;
    state.currentSettings.masterEnabled = next;
    const saved = await chrome.runtime.sendMessage({ type: 'km:save-settings', settings: { masterEnabled: next } });
    if (!saved?.ok) {
      await loadSettings();
      updateFloatingHud();
      setHudStatusText(saved?.error || t('shellSaveError'));
      return;
    }
    updateFloatingHud();
    if (next) {
      await appendJournal('info', t('shellHudPilotEnabled'));
      void runAutomationCycle({ manual: true });
    } else {
      await appendJournal('info', t('shellHudPilotPaused'));
    }
  });

  const cycleBtn = document.createElement('button');
  cycleBtn.type = 'button';
  cycleBtn.className = 'km-hud__btn km-hud__btn--cycle';
  cycleBtn.id = 'km-hud-cycle';
  cycleBtn.textContent = t('shellHudCycle');
  cycleBtn.title = t('shellHudCycleTitle');
  cycleBtn.addEventListener('click', async () => {
    if (cycleBtn.disabled) return;
    cycleBtn.disabled = true;
    cycleBtn.textContent = '…';
    try {
      const res = await runAutomationCycle({ manual: true });
      if (res?.dashboard) updateFloatingHud(res.dashboard);
    } finally {
      cycleBtn.disabled = false;
      cycleBtn.textContent = t('shellHudCycle');
    }
  });

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'km-hud__btn km-hud__btn--primary';
  openBtn.textContent = t('shellHudCockpit');
  openBtn.title = t('shellHudCockpitTitle');
  openBtn.addEventListener('click', () => {
    toggleCockpitOverlay();
  });

  const sidepanelBtn = document.createElement('button');
  sidepanelBtn.type = 'button';
  sidepanelBtn.className = 'km-hud__btn km-hud__btn--icon';
  sidepanelBtn.title = t('shellHudSidepanelTitle');
  sidepanelBtn.textContent = '◫';
  sidepanelBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'km:open-sidepanel' }).catch(() => {});
  });

  const collapseBtn = document.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'km-hud__btn km-hud__btn--icon';
  collapseBtn.title = t('shellHudCollapseTitle');
  collapseBtn.textContent = '−';
  collapseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    hud.classList.add('is-collapsed');
    try {
      localStorage.setItem('km_hud_collapsed', '1');
    } catch {}
  });

  actions.append(toggleBtn, cycleBtn, openBtn, sidepanelBtn, collapseBtn);
  hud.append(seal, info, sep, actions);
  document.body.appendChild(hud);

  const toast = document.createElement('div');
  toast.id = 'km-update-toast';
  toast.className = 'km-update-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.hidden = true;

  const toastCard = document.createElement('div');
  toastCard.className = 'km-update-toast__card';

  const toastSealWrap = document.createElement('div');
  toastSealWrap.className = 'km-update-toast__seal-wrap';
  const toastSeal = document.createElement('span');
  toastSeal.className = 'km-update-toast__seal';
  toastSeal.setAttribute('aria-hidden', 'true');
  toastSeal.textContent = '新';
  const toastVersion = document.createElement('span');
  toastVersion.id = 'km-update-toast-version';
  toastVersion.className = 'km-update-toast__version';
  toastSealWrap.append(toastSeal, toastVersion);

  const toastCopy = document.createElement('div');
  toastCopy.className = 'km-update-toast__copy';
  const toastTitle = document.createElement('strong');
  toastTitle.id = 'km-update-toast-title';
  toastTitle.className = 'km-update-toast__title';
  const toastDesc = document.createElement('span');
  toastDesc.id = 'km-update-toast-desc';
  toastDesc.className = 'km-update-toast__desc';
  toastCopy.append(toastTitle, toastDesc);

  const toastProgress = document.createElement('progress');
  toastProgress.id = 'km-update-toast-progress';
  toastProgress.className = 'km-update-toast__progress';
  toastProgress.setAttribute('aria-label', t('shellUpdateStoreProgress'));
  toastProgress.hidden = true;

  toastCard.append(toastSealWrap, toastCopy, toastProgress);
  toast.append(toastCard);
  document.body.appendChild(toast);

  void chrome.storage?.local?.get('kmUpdate').then(({ kmUpdate }) => {
    if (disposed) return;
    renderUpdateToast(kmUpdate as UpdateState | undefined);
  }).catch(() => {});
  const onStorageChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (disposed) return;
    if (area === 'local' && changes.kmUpdate) {
      renderUpdateToast(changes.kmUpdate.newValue as UpdateState | undefined);
    }
  };
  chrome.storage?.onChanged?.addListener?.(onStorageChanged);

  return () => {
    disposed = true;
    chrome.storage?.onChanged?.removeListener?.(onStorageChanged);
    hud.remove();
    toast.remove();
    document.getElementById('km-floating-hud')?.remove();
    document.getElementById('km-update-toast')?.remove();
  };
}

export function setHudStatusText(text: string): void {
  const meta = document.getElementById('km-hud-meta');
  if (meta) meta.textContent = text;
}

export function updateFloatingHud(dashboard: any = null): void {
  const dot = document.getElementById('km-hud-dot');
  const meta = document.getElementById('km-hud-meta');
  const pill = document.getElementById('km-hud-pill');
  const toggleBtn = document.getElementById('km-hud-toggle');
  if (!dot || !meta || !toggleBtn) return;

  const on = Boolean(state.currentSettings.masterEnabled);
  dot.classList.toggle('is-on', on);
  if (pill) {
    pill.textContent = on ? t('shellHudActiveBadge') : t('shellHudPauseBadge');
    pill.classList.toggle('is-on', on);
  }
  toggleBtn.textContent = on ? t('shellHudAutoOn') : t('shellHudAutoOff');
  toggleBtn.classList.toggle('is-on', on);

  if (dashboard && dashboard.authenticated && dashboard.me) {
    const listingsCount = dashboard.activeListings?.length ?? 0;
    const maxSlots = resolveListingLimit(state.currentSettings, dashboard.me);
    const freePacks = dashboard.me.freePacks ?? 0;
    const chakra = formatNumber(dashboard.me.chakra ?? 0);
    let telemetry = '';
    if (dashboard.me.goldenIn !== undefined && dashboard.me.goldenIn !== null && dashboard.me.goldenIn <= 1) {
      telemetry = t('shellHudGolden');
    } else if (state.currentSettings.renaissanceFocusEnabled && dashboard.renaissance) {
      telemetry = ` · 転 ${Math.round(dashboard.renaissance.overallPct)}%`;
    }
    meta.textContent = `${dashboard.me.pseudo} · ${chakra} ◆ · ${freePacks}/${dashboard.me.freePacksMax ?? 10} 札 · ${listingsCount}/${maxSlots} 市${telemetry}`;
  } else if (dashboard && !dashboard.authenticated) {
    meta.textContent = t('shellStatusOffline');
  }
}
