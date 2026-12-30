import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getReleaseNotes, getReleaseNotesLabels, hasUnreadReleaseNotes } from '../src/lib/release-notes';

import { resolveLanguage } from '../src/lib/i18n/language';

describe('bundled release notes', () => {
  it('resolves explicit and regional locales with French as the fallback', () => {
    expect(resolveLanguage('en', 'es-MX')).toBe('en');
    expect(resolveLanguage('auto', 'es-MX')).toBe('es');
    expect(resolveLanguage('auto', 'de-DE')).toBe('fr');
    expect(resolveLanguage(false)).toBe('fr');
  });

  it('provides French, English and Spanish copy for each release in both platforms', () => {
    for (const [platform, version] of [['desktop', '1.3.8'], ['extension', '2.8.26']] as const) {
      const french = getReleaseNotes(platform, version, 'fr');
      expect(french).toHaveLength(3);
      for (const language of ['en', 'es']) {
        const translated = getReleaseNotes(platform, version, language);
        expect(translated.map((note) => note.version)).toEqual(french.map((note) => note.version));
        for (const [index, note] of translated.entries()) {
          expect(note.changes).toHaveLength(french[index].changes.length);
          expect(note.changes).not.toEqual(french[index].changes);
        }
        expect(hasUnreadReleaseNotes(translated, version)).toBe(false);
      }
      expect(getReleaseNotes(platform, version, 'de')).toEqual(french);
    }
    expect(getReleaseNotesLabels('es').installedStatus('2.8.26')).toBe('Versión v2.8.26 instalada');
    expect(getReleaseNotesLabels('en').installedStatus()).toBe('Update installed');
  });

  it.each([
    ['extension', '2.9.0', '2.8.29'],
    ['desktop', '1.4.0', '1.3.11']
  ] as const)('shows Kyara V3 once the stable %s version is installed', (platform, version, previous) => {
    for (const language of ['fr', 'en', 'es']) {
      const earlier = getReleaseNotes(platform, previous, language);
      const current = getReleaseNotes(platform, version, language);
      expect(earlier[0].version).toBe(previous);
      expect(current[0].version).toBe(version);
      expect(current[0].changes[0]).toContain('Kyara Records');
      expect(current.slice(1)).toEqual(earlier);
      expect(getReleaseNotes(platform, version + '-rc.1', language)).toEqual(earlier);
      expect(hasUnreadReleaseNotes(current, previous)).toBe(true);
      expect(hasUnreadReleaseNotes(current, version)).toBe(false);
    }
  });

  it('keeps the three localized release blocks in sync with the extension and desktop histories', () => {
    const markdown = readFileSync(new URL('../docs/RELEASE-V3.md', import.meta.url), 'utf8');
    const sections = markdown.trim().split(/^## /m).slice(1);
    const channels = [
      ['Extension', '2.9.0', 'extension'],
      ['Desktop', '1.4.0', 'desktop'],
      ['Android', '1.4.0', null]
    ] as const;
    expect(sections).toHaveLength(channels.length);
    for (const [index, [channel, version, platform]] of channels.entries()) {
      const [heading, ...localized] = sections[index].split(/^### /m);
      expect(heading.trim()).toBe(channel + ' ' + version);
      expect(localized).toHaveLength(3);
      const languages = [['Français', 'fr'], ['English', 'en'], ['Español', 'es']] as const;
      for (const [i, [title, locale]] of languages.entries()) {
        const [label, ...lines] = localized[i].trim().split(/\r?\n/);
        expect(label).toBe(title);
        const bullets = lines.filter(Boolean);
        expect(bullets).toHaveLength(4);
        for (const line of bullets) expect(line).toMatch(/^- \S/);
        if (platform) {
          expect(bullets.map(line => line.slice(2))).toEqual(getReleaseNotes(platform, version, locale)[0].changes);
        } else {
          expect(bullets.join('\n').length).toBeLessThanOrEqual(500);
          expect(bullets[0]).toContain('Kyara Records');
          expect(bullets[1]).toContain('Kyara Live');
        }
      }
    }
  });

  it('only shows notes at or before the installed version, newest first', () => {
    expect(getReleaseNotes('desktop', '1.3.6').map((note) => note.version)).toEqual(['1.3.6']);
    expect(getReleaseNotes('desktop', '1.3.7').map((note) => note.version)).toEqual(['1.3.7', '1.3.6']);
    expect(getReleaseNotes('extension', '2.8.24').map((note) => note.version)).toEqual(['2.8.24']);
    expect(getReleaseNotes('extension', '2.8.25').map((note) => note.version)).toEqual(['2.8.25', '2.8.24']);
  });

  it('keeps stable notes hidden on prerelease builds for that version', () => {
    expect(getReleaseNotes('desktop', 'v1.3.7-rc.1').map((note) => note.version)).toEqual(['1.3.6']);
    expect(getReleaseNotes('desktop', 'v1.3.7+build.1').map((note) => note.version)).toEqual(['1.3.7', '1.3.6']);
    expect(getReleaseNotes('extension', 'dev')).toEqual([]);
  });

  it('uses the last-read version for the passive indicator across upgrades and rollbacks', () => {
    const notes = getReleaseNotes('extension', '2.8.25');
    expect(hasUnreadReleaseNotes(notes, null)).toBe(true);
    expect(hasUnreadReleaseNotes(notes, '2.8.24')).toBe(true);
    expect(hasUnreadReleaseNotes(notes, '2.8.25')).toBe(false);
    expect(hasUnreadReleaseNotes(getReleaseNotes('extension', '2.8.24'), '2.8.25')).toBe(false);
    expect(hasUnreadReleaseNotes([], null)).toBe(false);
  });
});
