import { t } from '../lib/i18n';

const OVERLAY_ID = 'km-cockpit-overlay';
const DRAWER_PUSH_CLASS = 'km-drawer-pushed';
const DRAWER_MODE_KEY = 'km:drawerMode';
type DrawerMode = 'push' | 'float';

function readDrawerMode(): DrawerMode {
  try {
    return window.localStorage?.getItem(DRAWER_MODE_KEY) === 'float' ? 'float' : 'push';
  } catch {
    return 'push';
  }
}

function saveDrawerMode(mode: DrawerMode): void {
  try {
    window.localStorage?.setItem(DRAWER_MODE_KEY, mode);
  } catch {
    // Ignore storage quota / sandbox restriction
  }
}

function syncDrawerLayout(overlay: HTMLElement | null, open: boolean): void {
  const mode = readDrawerMode();
  const rootClassList = document.documentElement?.classList;
  if (overlay?.dataset) {
    overlay.dataset.drawerMode = mode;
  }
  const toggleBtn = overlay?.querySelector?.('.km-drawer-mode-btn') as HTMLElement | null;
  if (toggleBtn) {
    toggleBtn.title = mode === 'push' ? t('shellOverlayFloatTitle') : t('shellOverlayPushTitle');
    toggleBtn.setAttribute('aria-label', toggleBtn.title);
    toggleBtn.textContent = mode === 'push' ? '◧' : '❐';
  }
  if (open && mode === 'push') {
    rootClassList?.add?.(DRAWER_PUSH_CLASS);
  } else {
    rootClassList?.remove?.(DRAWER_PUSH_CLASS);
  }
}

/** Checks whether the in-page Cockpit Overlay is currently visible. */
export function isCockpitOverlayOpen(): boolean {
  const overlay = document.getElementById(OVERLAY_ID);
  return Boolean(overlay && !overlay.classList.contains('is-hidden'));
}

/** Opens the in-page Cockpit right drawer / overlay, creating it lazily on first open. */
export function openCockpitOverlay(): void {
  const existing = document.getElementById(OVERLAY_ID);
  if (existing) {
    existing.classList.remove('is-hidden');
    syncDrawerLayout(existing, true);
    existing.focus();
    return;
  }

  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.className = 'km-overlay-backdrop';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'false');
  overlay.setAttribute('aria-label', 'Kyara Manager Cockpit');
  overlay.tabIndex = -1;

  const shell = document.createElement('div');
  shell.className = 'km-overlay-shell';

  const iframe = document.createElement('iframe');
  iframe.className = 'km-overlay-iframe';
  const defaultPath = chrome.runtime.getManifest?.()?.side_panel?.default_path || 'sidepanel/index.html';
  iframe.src = chrome.runtime.getURL(`${defaultPath}?mode=overlay`);
  iframe.title = 'Kyara Manager Cockpit';

  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'km-drawer-mode-btn';
  modeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const next: DrawerMode = readDrawerMode() === 'push' ? 'float' : 'push';
    saveDrawerMode(next);
    syncDrawerLayout(overlay, true);
  });

  // Keep iframe as shell.children[0] before attaching secondary handle controls.
  shell.appendChild(iframe);
  shell.appendChild(modeBtn);
  overlay.appendChild(shell);

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay && readDrawerMode() === 'float') {
      closeCockpitOverlay();
    }
  });

  document.body.appendChild(overlay);
  syncDrawerLayout(overlay, true);
  overlay.focus();
}

/** Hides the in-page Cockpit Overlay without tearing down its iframe state. */
export function closeCockpitOverlay(): void {
  const overlay = document.getElementById(OVERLAY_ID);
  if (overlay) {
    overlay.classList.add('is-hidden');
  }
  syncDrawerLayout(overlay, false);
}

/** Toggles the visibility of the in-page Cockpit Overlay. */
export function toggleCockpitOverlay(): void {
  if (isCockpitOverlayOpen()) {
    closeCockpitOverlay();
  } else {
    openCockpitOverlay();
  }
}

/** Registers global keyboard (Alt+K / Escape) and iframe close-message listeners. */
export function setupOverlayListeners(): () => void {
  const extensionOrigin = new URL(chrome.runtime.getURL('')).origin;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && (event.code === 'KeyK' || event.key.toLowerCase() === 'k')) {
      event.preventDefault();
      toggleCockpitOverlay();
      return;
    }
    if (event.key === 'Escape' && isCockpitOverlayOpen()) {
      event.preventDefault();
      closeCockpitOverlay();
    }
  };

  const onMessage = (event: MessageEvent) => {
    if (event.origin === extensionOrigin && event.data?.type === 'km:close-overlay') {
      closeCockpitOverlay();
    }
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('message', onMessage);

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('message', onMessage);
    document.documentElement?.classList?.remove?.(DRAWER_PUSH_CLASS);
    document.getElementById(OVERLAY_ID)?.remove();
  };
}
