import type { Language } from '../../types/settings';
import { fr } from './fr';
import { en } from './en';
import { es } from './es';
import { boosterTranslations } from './booster';
import { CHROME_PANELS } from './chrome-panels';
import { CHROME_SHELL } from './chrome-shell';
import { resolveLanguage, type SupportedLanguage } from './language';

export const TRANSLATIONS: Record<SupportedLanguage, Record<string, any>> = {
  fr: { ...fr, ...CHROME_PANELS.fr, ...CHROME_SHELL.fr, ...boosterTranslations.fr },
  en: { ...en, ...CHROME_PANELS.en, ...CHROME_SHELL.en, ...boosterTranslations.en },
  es: { ...es, ...CHROME_PANELS.es, ...CHROME_SHELL.es, ...boosterTranslations.es }
};

let currentLang: SupportedLanguage = 'fr';

export function setLanguage(lang: Language): void {
  currentLang = resolveLanguage(lang);
}

export function getLanguage(): SupportedLanguage {
  return currentLang;
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return value.toLocaleString(currentLang, options);
}

function lookup(dict: Record<string, any>, key: string): unknown {
  if (!key.includes('.')) return dict[key];
  return key.split('.').reduce((value, part) => value?.[part], dict);
}

export function t(key: string, params?: Record<string, string | number>, lang?: Language): string {
  const language = lang ? resolveLanguage(lang) : currentLang;
  const value = lookup(TRANSLATIONS[language], key) ?? lookup(TRANSLATIONS.fr, key);
  const text = typeof value === 'string' ? value : key;
  return params ? text.replace(/\{(\w+)\}/g, (match, name) => (
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
  )) : text;
}
