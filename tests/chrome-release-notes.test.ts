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

  it('keeps the history entry and Chrome update check available after the notes have been read', () => {
    mockChrome();
    const html = renderToStaticMarkup(createElement(UpdateNotice, {
      alwaysShow: true,
      onOpenReleaseNotes: () => {}
    }));
    expect(html).toContain('Notes de mise à jour');
    expect(html).toContain('Vérifier CWS');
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
