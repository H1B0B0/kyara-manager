import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatNumber, setLanguage, t } from '../src/lib/i18n';
import { CHROME_SHELL } from '../src/lib/i18n/chrome-shell';
import { Header } from '../src/sidepanel/components/Header';
import { SettingsTab } from '../src/sidepanel/components/tabs/SettingsTab';
import { DEFAULT_SETTINGS } from '../src/types/settings';
import { mockChrome } from './chrome';

afterEach(() => {
  setLanguage('fr');
  vi.unstubAllGlobals();
});

describe('Chrome interface translations', () => {
  it.each([
    ['fr', 'Hors ligne', 'Stratégie de Vente', 'Système (langue du navigateur)'],
    ['en', 'Offline', 'Pricing and crash protection', 'System (browser language)'],
    ['es', 'Sin conexión', 'Precios y protección frente a caídas', 'Sistema (idioma del navegador)']
  ] as const)('renders the shell, automation settings, and system language option in %s', (language, status, strategy, system) => {
    mockChrome();
    setLanguage(language);

    const header = renderToStaticMarkup(createElement(Header, {
      dashboard: null,
      loading: false,
      autopilotEnabled: false,
      drawer: true,
      onRefresh: () => {}
    }));
    const settings = renderToStaticMarkup(createElement(SettingsTab, {
      settings: { ...DEFAULT_SETTINGS, language },
      onUpdateSettings: async () => {},
      onToast: () => {}
    }));

    expect(header).toContain(status);
    expect(settings).toContain(strategy);
    expect(settings).toContain(system);
  });

  it('resolves auto to the browser language and preserves literal interpolation values', () => {
    vi.stubGlobal('navigator', { language: 'es-MX' });
    setLanguage('auto');
    expect(t('shellStatusOffline')).toBe('Sin conexión');
    expect(formatNumber(1234.5)).toBe((1234.5).toLocaleString('es'));
    expect(t('accountStatusConnected', {
      pseudo: 'A$&B', owned: 2, total: 4, pct: 50
    }, 'auto')).toContain('A$&B');
  });

  it('keeps shell keys and placeholders consistent across languages', () => {
    const placeholders = (value: string) => value.match(/\{\w+\}/g)?.sort() ?? [];
    for (const language of ['en', 'es'] as const) {
      expect(Object.keys(CHROME_SHELL[language]).sort()).toEqual(Object.keys(CHROME_SHELL.fr).sort());
      for (const key of Object.keys(CHROME_SHELL.fr) as (keyof typeof CHROME_SHELL.fr)[]) {
        expect(placeholders(CHROME_SHELL[language][key]), key).toEqual(placeholders(CHROME_SHELL.fr[key]));
      }
    }
  });
});
