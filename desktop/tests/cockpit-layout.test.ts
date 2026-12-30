import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountViewsManager } from '../src/main/account-views';

const electron = vi.hoisted(() => ({ views: [] as any[] }));

vi.mock('electron', () => ({
  WebContentsView: class {
    muted = false;
    setBounds = vi.fn();
    setVisible = vi.fn();
    webContents = {
      id: electron.views.length + 1,
      isDestroyed: vi.fn(() => false),
      close: vi.fn(),
      loadURL: vi.fn(async () => {}),
      on: vi.fn(),
      setAudioMuted: vi.fn((muted: boolean) => { this.muted = muted; }),
      isAudioMuted: () => this.muted,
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
    contentView: {
      children,
      addChildView: (view: any) => children.push(view),
      removeChildView: (view: any) => children.splice(children.indexOf(view), 1)
    }
  } as any);
  const bundle = views.ensureAccountView('main');
  return { views, main: bundle.mainView, children };
}

describe('GitHub issue #16 — native cockpit layout', () => {
  beforeEach(() => electron.views.splice(0));

  it('only plays game audio in the visible account and respects the game mute preference', () => {
    const { views, main } = setup();
    const other = views.ensureAccountView('other').mainView;
    const bounds = { x: 0, y: 0, width: 900, height: 640, accountId: 'main' };
    const audio = () => [main.webContents.isAudioMuted(), other.webContents.isAudioMuted()];
    expect(audio()).toEqual([true, true]);
    views.layoutViewport('main', 'hybrid', bounds);
    expect(audio()).toEqual([false, true]);
    views.layoutViewport('main', 'hybrid', { ...bounds, cockpitExpanded: true });
    expect(audio()).toEqual([true, true]);
    views.layoutViewport('other', 'manual', bounds);
    expect(audio()).toEqual([true, true]);
    views.layoutViewport('other', 'manual', { ...bounds, accountId: 'other' });
    expect(audio()).toEqual([true, false]);
    views.setWindowVisible(false);
    expect(audio()).toEqual([true, true]);
    views.setWindowVisible(true);
    expect(audio()).toEqual([true, false]);
    views.layoutViewport('other', 'manual', { ...bounds, accountId: 'other', gameMuted: true });
    views.setWindowVisible(false);
    views.setWindowVisible(true);
    expect(audio()).toEqual([true, true]);
    views.layoutViewport('main', 'silent', null);
    expect(audio()).toEqual([true, true]);
  });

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
    const second = electron.views[3];
    expect(cockpit.webContents.close).toHaveBeenCalledOnce();
    expect(second.webContents.loadURL).toHaveBeenLastCalledWith(expect.stringContaining('?mode=full&acc=second&uiLang=fr&tab=settings'));
    expect(second.setBounds).toHaveBeenLastCalledWith(bounds);
  });

  it.each([760, 1440])('keeps the full cockpit across A → B → A at %i px and discards stale account content', (width) => {
    const { views, main, children } = setup();
    const other = views.ensureAccountView('other').mainView;
    const bounds = { x: 180, y: 120, width, height: 640 };
    const first = { accountId: 'main', bounds };
    const second = { accountId: 'other', bounds };

    views.layoutViewport('main', 'hybrid', null, first);
    const cockpitA = electron.views[2];
    expect(cockpitA.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(cockpitA.webContents.loadURL).toHaveBeenCalledWith(expect.stringMatching(/acc=main&uiLang=fr$/));
    views.layoutViewport('other', 'manual', null, first);
    expect(cockpitA.setVisible).toHaveBeenLastCalledWith(false);
    expect(cockpitA.webContents.close).toHaveBeenCalledOnce();
    expect(views.getContextByWebContentsId(cockpitA.webContents.id)).toBeUndefined();
    expect(children).toHaveLength(2);
    views.layoutViewport('other', 'manual', null, second);
    const cockpitB = electron.views[3];
    expect(views.getContextByWebContentsId(cockpitB.webContents.id)).toEqual({ accountId: 'other', role: 'cockpit' });
    expect(cockpitB.setVisible).toHaveBeenLastCalledWith(true);
    expect(cockpitB.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(views.getAllAccountWebContents('main')).toEqual([main.webContents]);
    views.layoutViewport('other', 'manual', null, null);
    expect(cockpitB.setVisible).toHaveBeenLastCalledWith(false);
    views.layoutViewport('other', 'manual', null, second);
    expect(cockpitB.setVisible).toHaveBeenLastCalledWith(true);
    expect(cockpitB.webContents.loadURL).toHaveBeenCalledOnce();

    views.layoutViewport('main', 'hybrid', null, second);
    expect(cockpitB.webContents.close).toHaveBeenCalledOnce();
    views.layoutViewport('main', 'hybrid', null, first);
    const returnedA = electron.views[4];
    expect(returnedA.setVisible).toHaveBeenLastCalledWith(true);
    expect(returnedA.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(views.getAllAccountWebContents('main')).toEqual([main.webContents, returnedA.webContents]);
    expect(children).toHaveLength(3);
    for (const game of [main, other]) {
      expect(game.setVisible).toHaveBeenLastCalledWith(false);
      expect(game.webContents.isAudioMuted()).toBe(true);
      expect(game.webContents.loadURL).toHaveBeenCalledOnce();
      expect(game.webContents.close).not.toHaveBeenCalled();
    }
    views.layoutViewport('main', 'hybrid', { ...bounds, accountId: 'main' }, first);
    expect(main.setVisible).toHaveBeenLastCalledWith(true);
    expect(returnedA.setVisible).toHaveBeenLastCalledWith(width >= 820);
    views.removeAccountViews('main');
    expect(returnedA.webContents.close).toHaveBeenCalledOnce();
    expect(children).toHaveLength(1);
  });

  it('opens the full dashboard cockpit independently of Settings in silent mode', () => {
    const { views, main } = setup();
    const drawer = { accountId: 'main', bounds: { x: 0, y: 0, width: 860, height: 500 } };
    views.layoutViewport('main', 'silent', null, { ...drawer, tab: 'settings' });
    views.layoutViewport('main', 'silent', null, drawer);
    expect(electron.views[1].webContents.close).toHaveBeenCalledOnce();
    expect(electron.views[2].webContents.loadURL).toHaveBeenCalledWith(expect.stringMatching(/acc=main&uiLang=fr$/));
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    views.layoutViewport('main', 'silent', null, { ...drawer, bounds: { ...drawer.bounds, accountId: 'other' } });
    expect(electron.views[2].setVisible).toHaveBeenLastCalledWith(false);
  });
});
