import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountViewsManager } from '../src/main/account-views';

const electron = vi.hoisted(() => ({ views: [] as any[] }));

vi.mock('electron', () => ({
  WebContentsView: class {
    private destroyed = false;
    setBounds = vi.fn();
    setVisible = vi.fn();
    webContents = {
      id: electron.views.length + 1,
      isDestroyed: vi.fn(() => this.destroyed),
      close: vi.fn(() => { this.destroyed = true; }),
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
    contentView: {
      children,
      addChildView: (view: any) => children.push(view),
      removeChildView: (view: any) => children.splice(children.indexOf(view), 1)
    }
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

    views.layoutViewport('main', 'hybrid', { ...bounds, cockpitAccountId: 'main' });
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    expect(cockpit.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(cockpit.setVisible).toHaveBeenLastCalledWith(true);

    views.layoutViewport('main', 'hybrid', { ...bounds, width: 1700, cockpitAccountId: 'main' });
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
    views.layoutViewport('main', 'hybrid', { ...bounds, cockpitAccountId: 'main' });
    const cockpit = electron.views[1];
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    expect(cockpit.setBounds).toHaveBeenLastCalledWith(bounds);

    views.layoutViewport('main', 'hybrid', bounds);
    expect(main.setVisible).toHaveBeenLastCalledWith(true);
    expect(main.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(cockpit.setVisible).toHaveBeenLastCalledWith(false);
  });

  it('hides both native views for a modal and returns to explicit manual play', () => {
    const { views, main } = setup();
    const bounds = { x: 180, y: 120, width: 1440, height: 900, cockpitAccountId: 'main' };
    views.layoutViewport('main', 'hybrid', bounds);
    const cockpit = electron.views[1];

    views.layoutViewport('main', 'hybrid', null);
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    expect(cockpit.setVisible).toHaveBeenLastCalledWith(false);

    views.layoutViewport('main', 'manual', { x: 180, y: 120, width: 1440, height: 900 });
    expect(main.setVisible).toHaveBeenLastCalledWith(true);
    expect(main.setBounds).toHaveBeenLastCalledWith({ x: 180, y: 120, width: 1440, height: 900 });
    expect(cockpit.setVisible).toHaveBeenLastCalledWith(false);
  });

  it.each([760, 960])('keeps the expanded surface across A → B → A at %i px, with the correct account', (width) => {
    const { views, main } = setup();
    const second = views.ensureAccountView('second').mainView;
    const bounds = { x: 180, y: 160, width, height: 640 };
    const show = (accountId: string, mode: 'hybrid' | 'silent', target: string) => {
      views.layoutViewport(accountId, mode, { ...bounds, cockpitAccountId: target });
    };

    show('main', 'hybrid', 'main');
    const firstCockpit = electron.views.at(-1);
    expect(firstCockpit.webContents.loadURL).toHaveBeenLastCalledWith(expect.stringContaining('acc=main&'));
    show('second', 'hybrid', 'main'); // old renderer bounds must not show A or fall back to the game
    expect(firstCockpit.setVisible).toHaveBeenLastCalledWith(false);
    expect(second.setVisible).toHaveBeenLastCalledWith(false);

    show('second', 'hybrid', 'second');
    const secondCockpit = electron.views.at(-1);
    expect(secondCockpit).not.toBe(firstCockpit);
    expect(firstCockpit.webContents.close).toHaveBeenCalledOnce();
    expect(secondCockpit.webContents.loadURL).toHaveBeenLastCalledWith(expect.stringContaining('acc=second&'));
    expect(secondCockpit.setBounds).toHaveBeenLastCalledWith(bounds);
    expect(secondCockpit.setVisible).toHaveBeenLastCalledWith(true);
    expect(second.setVisible).toHaveBeenLastCalledWith(false);

    show('main', 'hybrid', 'main');
    expect(secondCockpit.webContents.close).toHaveBeenCalledOnce();
    expect(electron.views.at(-1).webContents.loadURL).toHaveBeenLastCalledWith(expect.stringContaining('acc=main&'));
    expect(main.setVisible).toHaveBeenLastCalledWith(false);

    show('main', 'silent', 'main'); // full cockpit from the dashboard, same account and no mode change
    expect(electron.views.at(-1).setVisible).toHaveBeenLastCalledWith(true);
    expect(main.setVisible).toHaveBeenLastCalledWith(false);
    views.layoutViewport('main', 'silent', null); // dashboard with no native overlay
    expect(electron.views.at(-1).setVisible).toHaveBeenLastCalledWith(false);
  });

  it('shows the game on explicit navigation in Background or Manual without restoring the cockpit', () => {
    const { views, main } = setup();
    const second = views.ensureAccountView('second').mainView;
    const bounds = { x: 180, y: 120, width: 900, height: 640 };
    for (const mode of ['manual', 'silent'] as const) {
      views.layoutViewport('main', mode, { ...bounds, cockpitAccountId: 'main' });
      const cockpit = electron.views.at(-1);
      expect(cockpit.setVisible).toHaveBeenLastCalledWith(true);
      views.layoutViewport('main', mode, null);
      expect(main.setVisible).toHaveBeenLastCalledWith(false);
      views.layoutViewport('main', mode, { ...bounds, gameAccountId: 'main' });
      expect(main.setVisible).toHaveBeenLastCalledWith(true);
      expect(main.setBounds).toHaveBeenLastCalledWith(bounds);
      expect(cockpit.setVisible).toHaveBeenLastCalledWith(false);
      views.layoutViewport('second', mode, { ...bounds, gameAccountId: 'main' });
      expect(main.setVisible).toHaveBeenLastCalledWith(false);
      expect(second.setVisible).toHaveBeenLastCalledWith(false);
    }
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
    const secondCockpit = electron.views.at(-1);
    expect(secondCockpit).not.toBe(cockpit);
    expect(cockpit.webContents.close).toHaveBeenCalledOnce();
    expect(secondCockpit.webContents.loadURL).toHaveBeenLastCalledWith(expect.stringContaining('?mode=full&acc=second&uiLang=fr&tab=settings'));
    expect(secondCockpit.setBounds).toHaveBeenLastCalledWith(bounds);
  });
});
