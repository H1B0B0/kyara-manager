import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getReleaseNotes } from '../src/lib/release-notes';
import { ReleaseNotesHistory } from '../src/sidepanel/components/ReleaseNotesHistory';
import { UpdateNotice, getUpdateNoticePresentation } from '../src/sidepanel/components/UpdateNotice';
import { mockChrome } from './chrome';

describe('Chrome release notes', () => {
  it('keeps installed feedback passive with or without matching notes', () => {
    expect(getUpdateNoticePresentation('idle', false, false, false)).toBe('hidden');
    expect(getUpdateNoticePresentation('idle', false, false, true)).toBe('passive');
    expect(getUpdateNoticePresentation('updated', false, false, false)).toBe('passive');
    expect(getUpdateNoticePresentation('updated', false, false, true)).toBe('passive');
  });

  it('preserves modal progress and update actions before installation', () => {
    expect(getUpdateNoticePresentation('available', false, false, false)).toBe('modal');
    expect(getUpdateNoticePresentation('waiting', false, false, true)).toBe('modal');
    expect(getUpdateNoticePresentation('installing', false, false, true)).toBe('modal');
    expect(getUpdateNoticePresentation('available', false, true, true)).toBe('passive');
    expect(getUpdateNoticePresentation('installing', true, false, true)).toBe('settings');
  });

  it('renders the unread control as a button rather than an automatically opened dialogue', () => {
    mockChrome();
    const html = renderToStaticMarkup(createElement(UpdateNotice, {
      unreadReleaseNotesVersion: '2.8.25',
      onOpenReleaseNotes: () => {}
    }));
    expect(html).toContain('Nouveautés de la v2.8.25');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain('role="dialog"');
  });

  it('uses the selected language for the passive alert and the history dialog', () => {
    mockChrome();
    const installedVersion = '2.9.0';
    const language = 'es';
    const alert = renderToStaticMarkup(createElement(UpdateNotice, {
      unreadReleaseNotesVersion: installedVersion,
      releaseNotesLanguage: language,
      onOpenReleaseNotes: () => {}
    }));
    expect(alert).toContain('Novedades de la v2.9.0');
    expect(alert).not.toContain('role="dialog"');

    const history = renderToStaticMarkup(createElement(ReleaseNotesHistory, {
      installedVersion,
      language,
      notes: getReleaseNotes('extension', installedVersion, language),
      dialogRef: createRef<HTMLDialogElement>(),
      onClose: () => {}
    }));
    expect(history).toContain('Notas de actualización');
    expect(history).toContain('Versión instalada · v2.9.0');
    expect(history).toContain('En Sobres, consulta tu colección de sonidos');
    expect(history).toContain('El panel de Chrome recupera sus fondos');
    expect(history).toContain('Cerrar');
  });

  it('keeps the history entry and Chrome update check available after the notes have been read', () => {
    mockChrome();
    const html = renderToStaticMarkup(createElement(UpdateNotice, {
      alwaysShow: true,
      onOpenReleaseNotes: () => {}
    }));
    expect(html).toContain('Notes de mise à jour');
    expect(html).toContain('Vérifier les mises à jour');
  });

  it('renders history with versions no newer than the running extension and leaves the dialog closed', () => {
    const installedVersion = '2.8.24';
    const html = renderToStaticMarkup(createElement(ReleaseNotesHistory, {
      installedVersion,
      notes: getReleaseNotes('extension', installedVersion),
      dialogRef: createRef<HTMLDialogElement>(),
      onClose: () => {}
    }));
    expect(html).toContain('<dialog ');
    expect(html).toContain('aria-labelledby');
    expect(html).not.toMatch(/<dialog[^>]+\bopen(?:=|\s|>)/);
    expect(html).toContain('Version installée · v2.8.24');
    expect(html).not.toContain('2.8.25');
  });
});
