import type { Language } from '../../types/settings';

export type SupportedLanguage = Exclude<Language, 'auto'>;

export function resolveLanguage(
  preference: unknown = 'auto',
  systemLocale = typeof navigator === 'undefined' ? 'fr' : navigator.language
): SupportedLanguage {
  const locale = preference === 'auto' ? systemLocale : preference;
  const base = typeof locale === 'string' ? locale.trim().toLowerCase().split(/[-_]/, 1)[0] : '';
  return base === 'en' || base === 'es' ? base : 'fr';
}
