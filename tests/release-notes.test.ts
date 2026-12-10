import { describe, expect, it } from 'vitest';
import { getReleaseNotes, hasUnreadReleaseNotes } from '../src/lib/release-notes';

describe('bundled release notes', () => {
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
