import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { resolveLanguage, type SupportedLanguage } from '../../../src/lib/i18n/language';
import { contentTranslations } from './locale-content';
import { shellTranslations } from './locale-shell';

export type DesktopLanguagePreference = 'system' | SupportedLanguage;
export type DesktopTranslation = (key: string, params?: Record<string, string | number>) => string;

const LANGUAGE_KEY = 'km-desktop-language';
const localeByLanguage = { fr: 'fr-FR', en: 'en-US', es: 'es-ES' } as const;
const shellColumn = { fr: 0, en: 1, es: 2 } as const;

export function resolveDesktopLanguage(preference: DesktopLanguagePreference, systemLocale?: string): SupportedLanguage {
  return resolveLanguage(preference === 'system' ? 'auto' : preference, systemLocale);
}

export function desktopText(language: SupportedLanguage, key: string, params?: Record<string, string | number>): string {
  const pattern = shellTranslations[key]?.[shellColumn[language]]
    ?? contentTranslations[language][key]
    ?? shellTranslations[key]?.[0]
    ?? contentTranslations.fr[key]
    ?? key;
  return params ? pattern.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder)) : pattern;
}

function readPreference(): DesktopLanguagePreference {
  try {
    const value = localStorage.getItem(LANGUAGE_KEY);
    if (value === 'fr' || value === 'en' || value === 'es') return value;
  } catch {
    // Desktop remains usable when persisted preferences are unavailable.
  }
  return 'system';
}

interface DesktopLocale {
  preference: DesktopLanguagePreference;
  setPreference: (preference: DesktopLanguagePreference) => void;
  language: SupportedLanguage;
  locale: typeof localeByLanguage[SupportedLanguage];
  t: DesktopTranslation;
}

const LocaleContext = createContext<DesktopLocale | null>(null);

export function DesktopLocaleProvider({ children }: PropsWithChildren) {
  const [preference, setPreference] = useState(readPreference);
  const [systemLocale, setSystemLocale] = useState(() => typeof navigator === 'undefined' ? 'fr' : navigator.language);
  const language = resolveDesktopLanguage(preference, systemLocale);
  const t = useCallback<DesktopTranslation>((key, params) => desktopText(language, key, params), [language]);

  useEffect(() => {
    const readSystemLanguage = () => setSystemLocale(navigator.language);
    window.addEventListener('languagechange', readSystemLanguage);
    return () => window.removeEventListener('languagechange', readSystemLanguage);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(LANGUAGE_KEY, preference);
    } catch {
      // The selected language still applies to the current session.
    }
  }, [language, preference]);

  useEffect(() => {
    void window.kyaraDesktop?.updateConfig({ uiLanguage: language }).catch(() => {});
  }, [language]);

  const value = useMemo<DesktopLocale>(
    () => ({ preference, setPreference, language, locale: localeByLanguage[language], t }),
    [language, preference, t]
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useDesktopLocale(): DesktopLocale {
  const value = useContext(LocaleContext);
  if (value) return value;
  const language = resolveDesktopLanguage('system');
  return {
    preference: 'system',
    setPreference: () => undefined,
    language,
    locale: localeByLanguage[language],
    t: (key, params) => desktopText(language, key, params)
  };
}
