import { describe, expect, it } from 'vitest';
import {
  BIG_CHAKRA_THRESHOLD,
  MEGA_CHAKRA_THRESHOLD,
  classifyActivityHighlight,
  extractPositiveChakraGain
} from '../src/renderer/activity-highlights';

describe('extractPositiveChakraGain', () => {
  it('extracts confirmed net Chakra from sold cards and positive gains from recycle/missions', () => {
    expect(extractPositiveChakraGain('Carte vendue : Satoru Gojo pour 950 ◆ (net +902 ◆)', 'sold')).toBe(902);
    expect(extractPositiveChakraGain('Recyclage Turbo groupé terminé : 9 carte(s) recyclée(s) (+215 ◆ générés)', 'recycle')).toBe(215);
    expect(extractPositiveChakraGain('Missions réclamées (+180 ◆, +1 booster(s) bonus)', 'claim')).toBe(180);
    expect(extractPositiveChakraGain('Carte vendue : Gojo pour 1 500 ◆ (net +1 425 ◆)', 'sold')).toBe(1425);
  });

  it('ignores purchases, listings, simulations, and errors', () => {
    expect(extractPositiveChakraGain('Achat auto : Gojo [M] pour 900 ◆ · sous floor', 'buy')).toBeNull();
    expect(extractPositiveChakraGain('Vente auto : Yuji Itadori ×1 mis en vente pour 235 ◆.', 'sell')).toBeNull();
    expect(extractPositiveChakraGain('[SIMULATION] Recyclerait 12 carte(s) (+620 ◆)', 'recycle')).toBeNull();
    expect(extractPositiveChakraGain('Échec mise en vente : erreur +200 ◆', 'warn')).toBeNull();
  });
});

describe('classifyActivityHighlight', () => {
  it('highlights mythic booster drops by name or M×N summary', () => {
    expect(classifyActivityHighlight({ message: 'Drop Mythique : Satoru Gojo (950 ◆) dans Pack Éveil !' })).toEqual({
      kind: 'drop',
      tier: 'mythic',
      chakraGain: null,
      badge: '✦ Mythique'
    });
    expect(
      classifyActivityHighlight({
        type: 'open',
        message: 'Booster « Pack Éveil » ×1 ouvert : 1 nouveau(x) perso(s) (M×1 L×1 E×2)'
      })
    ).toEqual({
      kind: 'drop',
      tier: 'mythic',
      chakraGain: null,
      badge: '✦ Mythique'
    });
  });

  it('highlights legendary drops subtly', () => {
    expect(
      classifyActivityHighlight({
        type: 'open',
        message: 'Booster « Pack Classique » ×1 ouvert : 1 nouveau(x) perso(s) (L×1 R×3)'
      })
    ).toEqual({
      kind: 'drop',
      tier: 'legendary',
      chakraGain: null,
      badge: 'Légendaire'
    });
  });

  it('highlights large positive Chakra earnings according to thresholds', () => {
    const mega = classifyActivityHighlight({
      type: 'sold',
      message: 'Carte vendue : Satoru Gojo pour 950 ◆ (net +902 ◆)'
    });
    expect(mega.tier).toBe('mega-chakra');
    expect(mega.chakraGain).toBe(902);
    expect(mega.chakraGain! >= MEGA_CHAKRA_THRESHOLD).toBe(true);
    expect(mega.badge).toContain('+902 ◆');

    const big = classifyActivityHighlight({
      type: 'recycle',
      message: 'Recyclage Turbo groupé terminé : 9 carte(s) recyclée(s) (+215 ◆ générés)'
    });
    expect(big.tier).toBe('big-chakra');
    expect(big.chakraGain).toBe(215);
    expect(big.chakraGain! >= BIG_CHAKRA_THRESHOLD).toBe(true);
    expect(big.badge).toBe('+215 ◆');

    const small = classifyActivityHighlight({
      type: 'recycle',
      message: 'Recyclage auto : Nami [R] ×2 (+40 ◆)'
    });
    expect(small.tier).toBe('none');
    expect(small.badge).toBeNull();
  });

  it('does not treat mythic purchases or sales as mythic drops', () => {
    const mythicBuy = classifyActivityHighlight({
      type: 'buy',
      message: 'Achat auto : Satoru Gojo [M] pour 900 ◆ · envie'
    });
    expect(mythicBuy.tier).toBe('none');

    const mythicSold = classifyActivityHighlight({
      type: 'sold',
      message: 'Carte vendue : Satoru Gojo [M] pour 1000 ◆ (net +950 ◆)'
    });
    expect(mythicSold.tier).toBe('mega-chakra');
  });

  it('supports EN and ES mythic/legendary drops, net Chakra sales, purchase filtering, and localized badges', () => {
    expect(
      classifyActivityHighlight(
        { type: 'open', message: 'Mythic drop: Satoru Gojo in Awakening Pack!' },
        'en'
      )
    ).toEqual({
      kind: 'drop',
      tier: 'mythic',
      chakraGain: null,
      badge: '✦ Mythic'
    });

    expect(
      classifyActivityHighlight(
        { type: 'open', message: 'Legendary drop: Killua Zoldyck in Classic Pack!' },
        'en'
      )
    ).toEqual({
      kind: 'drop',
      tier: 'legendary',
      chakraGain: null,
      badge: 'Legendary'
    });

    expect(
      classifyActivityHighlight(
        { type: 'open', message: 'Tirada Mítica: Satoru Gojo en sobre Despertar!' },
        'es'
      )
    ).toEqual({
      kind: 'drop',
      tier: 'mythic',
      chakraGain: null,
      badge: '✦ Mítica'
    });

    expect(
      classifyActivityHighlight(
        { type: 'open', message: 'Carta Legendaria conseguida en sobre Clásico' },
        'es'
      )
    ).toEqual({
      kind: 'drop',
      tier: 'legendary',
      chakraGain: null,
      badge: 'Legendaria'
    });

    expect(extractPositiveChakraGain('Card sold: Gojo for 950 ◆ (net +902 ◆)', 'sold')).toBe(902);
    expect(extractPositiveChakraGain('Carta vendida: Gojo por 950 ◆ (neto +902 ◆)', 'sold')).toBe(902);
    expect(extractPositiveChakraGain('Buy order placed for Gojo +400 ◆', 'buy')).toBeNull();
    expect(extractPositiveChakraGain('Comprado Gojo [M] por 900 ◆', 'buy')).toBeNull();
  });
});
