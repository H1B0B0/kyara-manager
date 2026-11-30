export type ActivityKind = 'drop' | 'sale' | 'sim' | 'err' | 'info';
export type ActivityHighlightTier = 'none' | 'legendary' | 'mythic' | 'big-chakra' | 'mega-chakra';

export interface ActivityHighlight {
  kind: ActivityKind;
  tier: ActivityHighlightTier;
  chakraGain: number | null;
  badge: string | null;
}

export const BIG_CHAKRA_THRESHOLD = 150;
export const MEGA_CHAKRA_THRESHOLD = 500;

function parseChakraDigits(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00a0]/g, '');
  const value = Number.parseInt(cleaned, 10);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function classifyKind(low: string, rawType?: string): ActivityKind {
  if (low.includes('simulation') || low.includes('dry-run')) return 'sim';
  if (low.includes('erreur') || low.includes('échec') || low.includes('expir') || rawType === 'warn' || rawType === 'error') {
    return 'err';
  }
  if (
    rawType === 'open' ||
    low.includes('mythique') ||
    low.includes('légendaire') ||
    low.includes('booster') ||
    low.includes('drop') ||
    low.includes('tirage')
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
    low.includes('achat') ||
    low.includes('recycl') ||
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

  if (low.includes('simulation') || low.includes('dry-run')) return null;
  if (
    low.includes('erreur') ||
    low.includes('échec') ||
    low.includes('annul') ||
    low.includes('expir') ||
    low.includes('bloqu')
  ) {
    return null;
  }
  if (
    typeLow === 'buy' ||
    low.includes('achat') ||
    low.includes('acheté') ||
    low.includes("ordre d'achat") ||
    low.includes('mis en vente') ||
    low.includes('mise en vente') ||
    low.includes('budget max') ||
    low.includes('envie')
  ) {
    return null;
  }

  const netMatch = msg.match(/net\s*\+\s*(\d[\d\s\u00a0]*)\s*◆/i);
  if (netMatch) return parseChakraDigits(netMatch[1]);

  const gainMatch = msg.match(/\+\s*(\d[\d\s\u00a0]*)\s*◆/i);
  if (gainMatch) return parseChakraDigits(gainMatch[1]);

  return null;
}

/** Classifies a journal entry into a UI kind and optional subtle shiny highlight tier. */
export function classifyActivityHighlight(entry: { message?: string; type?: string; kind?: string }): ActivityHighlight {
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
    low.includes('vend') ||
    low.includes('vente') ||
    low.includes('recycl') ||
    low.includes('ordre');

  const isPullContext =
    !isTradeOrShopAction &&
    (kind === 'drop' || rawType === 'open' || low.includes('booster') || low.includes('drop') || low.includes('tirage'));

  const isMythicDrop =
    isPullContext &&
    (low.includes('mythique') || /\bM×[1-9]\d*\b/.test(msg) || /\[M\]/.test(msg));

  if (isMythicDrop) {
    return { kind, tier: 'mythic', chakraGain: null, badge: '✦ Mythique' };
  }

  const chakraGain = extractPositiveChakraGain(msg, rawType);
  if (chakraGain !== null) {
    if (chakraGain >= MEGA_CHAKRA_THRESHOLD) {
      return {
        kind,
        tier: 'mega-chakra',
        chakraGain,
        badge: `✦ +${chakraGain.toLocaleString('fr-FR')} ◆`
      };
    }
    if (chakraGain >= BIG_CHAKRA_THRESHOLD) {
      return {
        kind,
        tier: 'big-chakra',
        chakraGain,
        badge: `+${chakraGain.toLocaleString('fr-FR')} ◆`
      };
    }
  }

  const isLegendaryDrop =
    isPullContext &&
    (low.includes('légendaire') || /\bL×[1-9]\d*\b/.test(msg) || /\[L\]/.test(msg));

  if (isLegendaryDrop) {
    return { kind, tier: 'legendary', chakraGain: null, badge: 'Légendaire' };
  }

  return { kind, tier: 'none', chakraGain, badge: null };
}
