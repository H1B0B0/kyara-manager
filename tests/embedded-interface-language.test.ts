import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateDuplicate } from '../src/lib/analytics/duplicates';
import { getHostedLanguage } from '../src/sidepanel/hooks/useSettings';

afterEach(() => vi.unstubAllGlobals());

describe('embedded interface language', () => {
  it.each([
    ['km-ext://bundle/sidepanel/index.html?uiLang=es', 'es'],
    ['https://appassets.androidplatform.net/assets/extension/sidepanel/index.html?uiLang=en', 'en'],
    ['chrome-extension://extension/sidepanel/index.html?uiLang=es', undefined],
    ['km-ext://bundle/sidepanel/index.html?uiLang=xx', undefined]
  ])('uses the parent preference only for supported hosts and languages (%s)', (url, expected) => {
    vi.stubGlobal('window', { location: new URL(url) });
    expect(getHostedLanguage()).toBe(expected);
  });

  it('localizes a generated card decision while preserving its automation value', () => {
    const card = { id: 8, name: 'Satoru Gojo', rarity: 'R' };
    const entry = { qty: 2, pinned: true };
    const en = evaluateDuplicate(card, entry, {}, undefined, { language: 'en' });
    const es = evaluateDuplicate(card, entry, {}, undefined, { language: 'es' });

    expect(en.verdict).toBe('PROTÉGÉ');
    expect(es.verdict).toBe(en.verdict);
    expect(en.pedagogy?.title).toContain('Protected card');
    expect(es.pedagogy?.title).toContain('Carta protegida');
    expect(es.pedagogy?.title).toContain(card.name);
  });
});
