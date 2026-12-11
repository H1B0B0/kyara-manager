import type { SupportedLanguage } from '../../../src/lib/i18n/language';
import { mainText } from './main-i18n';

export type ParsedExtensionMigration =
  | { ok: true; settings: Record<string, any>; pinnedCards: number[]; wishlist: any[] }
  | { ok: false; error: string };

/**
 * Validates and parses a JSON migration bundle exported from the Kyara Manager
 * Chrome extension into sanitized per-account desktop storage fields.
 */
export function parseExtensionMigrationJson(rawText: string, lang: SupportedLanguage = 'fr'): ParsedExtensionMigration {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, error: mainText(lang, 'migration.empty') };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: mainText(lang, 'migration.invalidJson') };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: mainText(lang, 'migration.unrecognized') };
  }

  const hasKnownFormat = parsed.format === 'km-extension-migration-v1';
  const rawSettings = parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings)
    ? parsed.settings
    : !hasKnownFormat && ('autoSellEnabled' in parsed || 'autoBoosterEnabled' in parsed || 'masterEnabled' in parsed)
      ? parsed
      : null;

  if (!rawSettings) {
    return { ok: false, error: mainText(lang, 'migration.noSettings') };
  }

  const settings = { ...rawSettings };
  delete settings.masterEnabled;

  const pinnedCards: number[] = Array.isArray(parsed.pinnedCards)
    ? Array.from(new Set<number>(parsed.pinnedCards.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)))
    : [];

  const wishlist = Array.isArray(parsed.wishlist)
    ? parsed.wishlist.filter((w: any) => w && typeof w === 'object' && !Array.isArray(w))
    : [];

  return { ok: true, settings, pinnedCards, wishlist };
}
