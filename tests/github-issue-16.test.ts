import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLanguage, t } from '../src/lib/i18n';
import { Header, type HeaderProps } from '../src/sidepanel/components/Header';
import { mockChrome } from './chrome';

function findButton(node: ReactNode, label: string): ReactElement<any> | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children?: ReactNode; 'aria-label'?: string }>(child)) continue;
    if (child.type === 'button' && child.props['aria-label'] === label) return child;
    const match = findButton(child.props.children, label);
    if (match) return match;
  }
  return undefined;
}

function header(props: Partial<HeaderProps> = {}) {
  return Header({
    dashboard: null,
    loading: false,
    autopilotEnabled: false,
    drawer: false,
    onRefresh: vi.fn(),
    ...props
  }) as ReactNode;
}

describe('GitHub issue #16 — fullscreen cockpit access', () => {
  beforeEach(() => {
    mockChrome();
    setLanguage('fr');
    vi.stubGlobal('window', {
      location: { search: '?mode=overlay' },
      parent: { postMessage: vi.fn() }
    });
  });

  afterEach(() => {
    setLanguage('fr');
    vi.unstubAllGlobals();
  });

  it('keeps fullscreen and close actions available together in the overlay', () => {
    const tree = header({ drawer: true, activeTab: 'market' });
    const fullscreen = findButton(tree, t('shellFullscreen'));
    const close = findButton(tree, t('shellCloseCockpit'));

    expect(fullscreen).toBeDefined();
    expect(close).toBeDefined();
    fullscreen!.props.onClick();
    expect(chrome.tabs.create).toHaveBeenCalledWith({
      url: 'chrome-extension://test-extension/sidepanel/index.html?mode=full&tab=market'
    });
    close!.props.onClick();
    expect(window.parent.postMessage).toHaveBeenCalledWith({ type: 'km:close-overlay' }, '*');
  });

  it('offers fullscreen in the side panel but not in an already-fullscreen tab', () => {
    window.location.search = '';
    expect(findButton(header(), t('shellFullscreen'))).toBeDefined();

    // This must work on the first render, before App adds CSS classes in an effect.
    window.location.search = '?mode=full';
    expect(findButton(header(), t('shellFullscreen'))).toBeUndefined();
  });

  it.each(['kyara-manager-desktop', 'kyara-manager-mobile'])('keeps embedded cockpit URLs inside the native app (%s)', (runtimeId) => {
    const { chrome: shim } = mockChrome();
    shim.runtime.id = runtimeId;
    window.location.search = '?uiLang=fr';
    expect(findButton(header(), t('shellFullscreen'))).toBeUndefined();

    window.location.search = '?mode=overlay';
    expect(findButton(header({ drawer: true }), t('shellFullscreen'))).toBeUndefined();
    expect(shim.tabs.create).not.toHaveBeenCalled();
  });
});
