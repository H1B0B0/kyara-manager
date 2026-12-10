import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DesktopReleaseNotes } from '../src/renderer/DesktopReleaseNotes';
import { DesktopLocaleProvider } from '../src/renderer/locale';

describe('Desktop release notes', () => {
  beforeEach(() => vi.stubGlobal('navigator', { language: 'fr-FR' }));
  afterEach(() => vi.unstubAllGlobals());

  it('follows the system locale and falls back to French when unsupported', () => {
    vi.stubGlobal('localStorage', { getItem: () => '1.3.7' });
    vi.stubGlobal('navigator', { language: 'en-GB' });
    const english = renderToStaticMarkup(createElement(DesktopReleaseNotes, { installedVersion: '1.3.8' }));
    expect(english).toContain('aria-label="Unread release notes — v1.3.8"');
    expect(english).toContain('lang="en"');
    expect(english).not.toContain('role="dialog"');

    vi.stubGlobal('navigator', { language: 'de-DE' });
    const french = renderToStaticMarkup(createElement(DesktopReleaseNotes, { installedVersion: '1.3.8' }));
    expect(french).toContain('aria-label="Notes de mise à jour non lues — v1.3.8"');
  });

  it('renders notes in the persisted Desktop language even on a different system locale', () => {
    vi.stubGlobal('navigator', { language: 'en-GB' });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'km-desktop-language' ? 'es' : '1.3.7'
    });
    const markup = renderToStaticMarkup(createElement(DesktopLocaleProvider, null,
      createElement(DesktopReleaseNotes, { installedVersion: '1.3.8' })
    ));
    expect(markup).toContain('lang="es"');
    expect(markup).toContain('Notas de actualización sin leer');
    expect(markup).not.toContain('Unread release notes');
  });

  it('leaves the history closed on startup after installing a version with unread notes', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => '1.3.6', setItem });
    const markup = renderToStaticMarkup(createElement(DesktopReleaseNotes, { installedVersion: '1.3.7' }));
    expect(markup).toContain('aria-label="Notes de mise à jour non lues — v1.3.7"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain('role="dialog"');
    expect(setItem).not.toHaveBeenCalled();
  });

  it('keeps a visible entry point after all notes have been read', () => {
    vi.stubGlobal('localStorage', { getItem: () => '1.3.7' });
    const markup = renderToStaticMarkup(createElement(DesktopReleaseNotes, { installedVersion: '1.3.7' }));
    expect(markup).toContain('aria-label="Notes de mise à jour — v1.3.7"');
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).not.toContain('desktop-release-notes-trigger__dot');
  });
});
