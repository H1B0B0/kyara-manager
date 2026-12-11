export type ActivityKind = 'drop' | 'sale' | 'sim' | 'err' | 'info';
export type ActivityHighlightTier = 'none' | 'legendary' | 'mythic' | 'big-chakra' | 'mega-chakra';
export type ActivityLocale = 'fr' | 'en' | 'es';

export interface ActivityHighlight {
  kind: ActivityKind;
  tier: ActivityHighlightTier;
  chakraGain: number | null;
  badge: string | null;
}

export const BIG_CHAKRA_THRESHOLD = 150;
export const MEGA_CHAKRA_THRESHOLD = 500;

const LOCALE_FORMAT: Record<ActivityLocale, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  es: 'es-ES'
};

const MYTHIC_BADGE: Record<ActivityLocale, string> = {
  fr: '✦ Mythique',
  en: '✦ Mythic',
  es: '✦ Mítica'
};

const LEGENDARY_BADGE: Record<ActivityLocale, string> = {
  fr: 'Légendaire',
  en: 'Legendary',
  es: 'Legendaria'
};

function normalizeActivityLocale(raw?: string): ActivityLocale {
  if (!raw) return 'fr';
  const low = raw.toLowerCase();
  if (low.startsWith('en')) return 'en';
  if (low.startsWith('es')) return 'es';
  return 'fr';
}

function parseChakraDigits(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00a0,]/g, '');
  const value = Number.parseInt(cleaned, 10);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function classifyKind(low: string, rawType?: string): ActivityKind {
  if (low.includes('simulation') || low.includes('dry-run') || low.includes('simulaci')) return 'sim';
  if (
    low.includes('erreur') ||
    low.includes('échec') ||
    low.includes('expir') ||
    low.includes('error') ||
    low.includes('failed') ||
    low.includes('fallo') ||
    low.includes('caduc') ||
    rawType === 'warn' ||
    rawType === 'error'
  ) {
    return 'err';
  }
  if (
    rawType === 'open' ||
    low.includes('mythique') ||
    low.includes('mythic') ||
    low.includes('mítica') ||
    low.includes('mitica') ||
    low.includes('légendaire') ||
    low.includes('legendary') ||
    low.includes('legendaria') ||
    low.includes('booster') ||
    low.includes('pack') ||
    low.includes('sobre') ||
    low.includes('drop') ||
    low.includes('tirage') ||
    low.includes('pull') ||
    low.includes('tirada')
  ) {
    return 'drop';
  }
  if (
    rawType === 'sold' ||
    rawType === 'sell' ||
    rawType === 'buy' ||
    rawType === 'recycle' ||
    rawType === 'claim' ||
    low.includes('vend') ||
    low.includes('vente') ||
    low.includes('venta') ||
    low.includes('sold') ||
    low.includes('sell') ||
    low.includes('listed') ||
    low.includes('listado') ||
    low.includes('achat') ||
    low.includes('bought') ||
    low.includes('purchas') ||
    low.includes('compr') ||
    low.includes('recycl') ||
    low.includes('recicl') ||
    low.includes('◆')
  ) {
    return 'sale';
  }
  return 'info';
}

/**
 * Extracts confirmed positive Chakra earnings from journal text while ignoring
 * simulations, errors, purchases, and pending sale listings.
 */
export function extractPositiveChakraGain(msg: string, entryType?: string): number | null {
  const low = msg.toLowerCase();
  const typeLow = (entryType || '').toLowerCase();

  if (low.includes('simulation') || low.includes('dry-run') || low.includes('simulaci')) return null;
  if (
    low.includes('erreur') ||
    low.includes('échec') ||
    low.includes('annul') ||
    low.includes('expir') ||
    low.includes('bloqu') ||
    low.includes('error') ||
    low.includes('failed') ||
    low.includes('cancel') ||
    low.includes('block') ||
    low.includes('fallo') ||
    low.includes('bloque')
  ) {
    return null;
  }
  if (
    typeLow === 'buy' ||
    typeLow === 'sell' ||
    low.includes('achat') ||
    low.includes('acheté') ||
    low.includes("ordre d'achat") ||
    low.includes('buy order') ||
    low.includes('orden de compra') ||
    low.includes('purchased') ||
    low.includes('bought') ||
    low.includes('comprado') ||
    low.includes('compra ') ||
    low.includes('mis en vente') ||
    low.includes('mise en vente') ||
    low.includes('listed for') ||
    low.includes('puesta en venta') ||
    low.includes('en venta por') ||
    low.includes('budget max') ||
    low.includes('max budget') ||
    low.includes('presupuesto máx') ||
    low.includes('envie') ||
    low.includes('wishlist') ||
    low.includes('lista de deseos')
  ) {
    return null;
  }

  const netMatch = msg.match(/(?:net|neto)\s*\+\s*(\d[\d\s\u00a0,]*)\s*◆/i);
  if (netMatch) return parseChakraDigits(netMatch[1]);

  const gainMatch = msg.match(/\+\s*(\d[\d\s\u00a0,]*)\s*◆/i);
  if (gainMatch) return parseChakraDigits(gainMatch[1]);

  return null;
}

/** Classifies a journal entry into a UI kind and optional subtle shiny highlight tier. */
export function classifyActivityHighlight(
  entry: { message?: string; type?: string; kind?: string },
  localeInput: string = 'fr'
): ActivityHighlight {
  const lang = normalizeActivityLocale(localeInput);
  const msg = String(entry?.message || '');
  const rawType = String(entry?.type || entry?.kind || '').toLowerCase();
  const low = msg.toLowerCase();
  const kind = classifyKind(low, rawType);

  if (kind === 'sim' || kind === 'err') {
    return { kind, tier: 'none', chakraGain: null, badge: null };
  }

  const isTradeOrShopAction =
    rawType === 'buy' ||
    rawType === 'sell' ||
    rawType === 'sold' ||
    rawType === 'recycle' ||
    low.includes('achat') ||
    low.includes('bought') ||
    low.includes('purchas') ||
    low.includes('compr') ||
    low.includes('vend') ||
    low.includes('vente') ||
    low.includes('venta') ||
    low.includes('sold') ||
    low.includes('sell') ||
    low.includes('listed') ||
    low.includes('recycl') ||
    low.includes('recicl') ||
    low.includes('ordre') ||
    low.includes('order') ||
    low.includes('orden');

  const isPullContext =
    !isTradeOrShopAction &&
    (kind === 'drop' ||
      rawType === 'open' ||
      low.includes('booster') ||
      low.includes('pack') ||
      low.includes('sobre') ||
      low.includes('drop') ||
      low.includes('tirage') ||
      low.includes('pull') ||
      low.includes('tirada'));

  const isMythicDrop =
    isPullContext &&
    (low.includes('mythique') ||
      low.includes('mythic') ||
      low.includes('mítica') ||
      low.includes('mitica') ||
      /\bM×[1-9]\d*\b/.test(msg) ||
      /\[M\]/.test(msg));

  if (isMythicDrop) {
    return { kind, tier: 'mythic', chakraGain: null, badge: MYTHIC_BADGE[lang] };
  }

  const chakraGain = extractPositiveChakraGain(msg, rawType);
  if (chakraGain !== null) {
    if (chakraGain >= MEGA_CHAKRA_THRESHOLD) {
      return {
        kind,
        tier: 'mega-chakra',
        chakraGain,
        badge: `✦ +${chakraGain.toLocaleString(LOCALE_FORMAT[lang])} ◆`
      };
    }
    if (chakraGain >= BIG_CHAKRA_THRESHOLD) {
      return {
        kind,
        tier: 'big-chakra',
        chakraGain,
        badge: `+${chakraGain.toLocaleString(LOCALE_FORMAT[lang])} ◆`
      };
    }
  }

  const isLegendaryDrop =
    isPullContext &&
    (low.includes('légendaire') ||
      low.includes('legendary') ||
      low.includes('legendaria') ||
      /\bL×[1-9]\d*\b/.test(msg) ||
      /\[L\]/.test(msg));

  if (isLegendaryDrop) {
    return { kind, tier: 'legendary', chakraGain: null, badge: LEGENDARY_BADGE[lang] };
  }

  return { kind, tier: 'none', chakraGain, badge: null };
}
