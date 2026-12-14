import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountViewsManager } from '../src/main/account-views';

const electron = vi.hoisted(() => ({ views: [] as any[] }));

vi.mock('electron', () => ({
  WebContentsView: class {
    setBounds = vi.fn();
    setVisible = vi.fn();
    webContents = {
      id: electron.views.length + 1,
      isDestroyed: vi.fn(() => false),
      loadURL: vi.fn(async () => {}),
      on: vi.fn(),
      setAudioMuted: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      executeJavaScript: vi.fn(async () => {})
    };

    constructor() {
      electron.views.push(this);
    }
  }
}));

function setup() {
  const views = new AccountViewsManager('/extension', '/kyara-preload', '/cockpit-preload', vi.fn(), vi.fn());
  const children: any[] = [];
  views.attachWindow({
    isDestroyed: () => false,
    contentView: { children, addChildView: (view: any) => children.push(view) }
  } as any);
  const bundle = views.ensureAccountView('main');
  return { views, main: bundle.mainView };
}

describe('GitHub issue #16 — native cockpit layout', () => {
  beforeEach(() => electron.views.splice(0));

  it('expands, follows window resizing, and restores split view without reloading either account view', () => {
    const { views, main } = setup();
    const bounds = { x: 180, y: 120, width: 1440, height: 900 };
    views.layoutViewport('main', 'hybrid', bounds);
    const cockpit = electron.views[1];
    expect(main.setVisible).toHaveBeenLastCalledWith(true);
    expect(cockpit.setBounds).toHaveBeenLastCalledWith({ x: 1230, y: 120, width: 390, height: 900 });
    expect(cockpit.webContents.loadURL).toHaveBeenCalledWith(expect.stringContaining('?mode=full&acc=main'));

    views.layoutViewport('main', 'hybrid', { ...bounds, cockpitExpanded: true });
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    expect(cockpit.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(cockpit.setVisible).toHaveBeenLastCalledWith(true);

    views.layoutViewport('main', 'hybrid', { ...bounds, width: 1700, cockpitExpanded: true });
    expect(cockpit.setBounds).toHaveBeenLastCalledWith({ ...bounds, width: 1700 });

    views.layoutViewport('main', 'hybrid', bounds);
    expect(main.setVisible).toHaveBeenLastCalledWith(true);
    expect(main.setBounds).toHaveBeenLastCalledWith({ ...bounds, width: 1050 });
    expect(cockpit.setBounds).toHaveBeenLastCalledWith({ x: 1230, y: 120, width: 390, height: 900 });
    expect(electron.views).toHaveLength(2);
    expect(main.webContents.loadURL).toHaveBeenCalledTimes(1);
    expect(cockpit.webContents.loadURL).toHaveBeenCalledTimes(1);
  });

  it('allows the cockpit to be opened at narrow window widths and restores the game when reduced', () => {
    const { views, main } = setup();
    const bounds = { x: 180, y: 160, width: 760, height: 640 };
    views.layoutViewport('main', 'hybrid', { ...bounds, cockpitExpanded: true });
    const cockpit = electron.views[1];
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    expect(cockpit.setBounds).toHaveBeenLastCalledWith(bounds);

    views.layoutViewport('main', 'hybrid', bounds);
    expect(main.setVisible).toHaveBeenLastCalledWith(true);
    expect(main.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(cockpit.setVisible).toHaveBeenLastCalledWith(false);
  });

  it('hides both native views for a modal and keeps manual play visible even with stale expanded bounds', () => {
    const { views, main } = setup();
    const bounds = { x: 180, y: 120, width: 1440, height: 900, cockpitExpanded: true };
    views.layoutViewport('main', 'hybrid', bounds);
    const cockpit = electron.views[1];

    views.layoutViewport('main', 'hybrid', null);
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    expect(cockpit.setVisible).toHaveBeenLastCalledWith(false);

    views.layoutViewport('main', 'manual', bounds);
    expect(main.setVisible).toHaveBeenLastCalledWith(true);
    expect(main.setBounds).toHaveBeenLastCalledWith({ x: 180, y: 120, width: 1440, height: 900 });
    expect(cockpit.setVisible).toHaveBeenLastCalledWith(false);
  });

  it('honors an enlarged settings drawer and retains the responsive page when switching accounts', () => {
    const { views, main } = setup();
    const bounds = { x: 180, y: 160, width: 1440, height: 860 };
    views.layoutViewport('main', 'silent', null, { accountId: 'main', tab: 'settings', bounds });
    const cockpit = electron.views[1];
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    expect(cockpit.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(cockpit.webContents.loadURL).toHaveBeenLastCalledWith(expect.stringContaining('?mode=full&acc=main&uiLang=fr&tab=settings'));

    views.ensureAccountView('second');
    views.layoutViewport('second', 'silent', null, { accountId: 'second', tab: 'settings', bounds });
    expect(cockpit.webContents.loadURL).toHaveBeenLastCalledWith(expect.stringContaining('?mode=full&acc=second&uiLang=fr&tab=settings'));
    expect(cockpit.setBounds).toHaveBeenLastCalledWith(bounds);
  });
});
