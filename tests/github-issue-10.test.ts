import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/types/settings';
import { DEFAULT_RECYCLE_VALUES } from '../src/lib/analytics/constants';
import { evaluateDeal } from '../src/lib/analytics/deals';
import { evaluateDuplicate } from '../src/lib/analytics/duplicates';
import { estimateSaleProbability } from '../src/lib/analytics/market-depth';

describe('GitHub issue #10 — Auto-Sell uses traded prices', () => {
  const card = { id: 1, name: 'Daiki Mamura', rarity: 'U' };
  const entry = { characterId: 1, qty: 2, locked: 0 };
  const settings = {
    ...DEFAULT_SETTINGS,
    autoSellCheapBelow: 8,
    autoSellTurboLiquidity: false
  };

  it.each([
    [5, 50],
    [6, 49],
    [5, 42],
    [6, 11],
    [6, 18]
  ])('anchors a stable %i ◆ card on transactions when the only live ask is %i ◆', (median, ask) => {
    const duplicate = evaluateDuplicate(card, entry, {
      median7d: median,
      median30d: median,
      sales7d: 400,
      liveListings: [{ price: ask }]
    }, DEFAULT_RECYCLE_VALUES, settings);

    expect(duplicate.sellTier).toBe('fast');
    expect(duplicate.prices.recommended).toBe(median);
  });

  it('can still undercut a reasonably priced competitor or a true crash', () => {
    const premium = evaluateDuplicate(card, entry, {
      median7d: 6,
      sales7d: 10,
      liveListings: [{ price: 8 }]
    }, DEFAULT_RECYCLE_VALUES, settings);
    expect(premium.prices.recommended).toBe(7);

    const crash = evaluateDuplicate(card, entry, {
      median7d: 27,
      sales7d: 10,
      liveListings: [{ price: 6 }, { price: 7 }]
    }, DEFAULT_RECYCLE_VALUES, settings);
    expect(crash.isCrash).toBe(true);
    expect(crash.prices.recommended).toBeLessThanOrEqual(6);
  });

  it('does not assign near-certain demand to a price far above trades even if it undercuts one competitor', () => {
    const fair = estimateSaleProbability(400, 5, 5, 50);
    const inflated = estimateSaleProbability(400, 49, 5, 50);
    expect(fair.p24h).toBeGreaterThan(90);
    expect(inflated.p24h).toBeLessThan(20);
    expect(inflated.p12h).toBeLessThanOrEqual(inflated.p24h);
    expect(inflated.p24h).toBeLessThanOrEqual(inflated.p48h);
  });
});

describe('GitHub issue #10 — Flip distinguishes stable trades and falling markets', () => {
  const listing = {
    id: 'hanako',
    status: 'active',
    type: 'fixed',
    price: 800,
    character: { id: 2, rarity: 'M', name: 'Hanako' }
  };
  const stable = { median7d: 972, median30d: 975, median24h: 972, lastPrice: 972, sales7d: 6 };

  it('keeps the stable transaction anchor when one low ask is the only contrary signal', () => {
    const deal = evaluateDeal(listing, {
      ...stable,
      competingLowestFixed: 802
    }, new Set([2]), DEFAULT_SETTINGS);

    expect(deal?.targetResalePrice).toBe(972);
    expect(deal?.flipProfit).toBeGreaterThan(0);
    expect(deal?.isGoodFlip).toBe(false);
  });

  it('keeps the competition cap when the recent sales confirm the drop', () => {
    const deal = evaluateDeal(listing, {
      ...stable,
      median24h: 827,
      lastPrice: 817,
      competingLowestFixed: 820
    }, new Set([2]), DEFAULT_SETTINGS);

    expect(deal?.targetResalePrice).toBeLessThan(800);
    expect(deal?.flipProfit).toBeLessThan(0);
    expect(deal?.isGoodFlip).toBe(false);
  });

  it('accounts for multiple independent cheaper offers, including a competitor below the buy price', () => {
    const deal = evaluateDeal(listing, {
      ...stable,
      competingLowestFixed: 799,
      competingSecondLowestFixed: 806
    }, new Set([2]), DEFAULT_SETTINGS);

    expect(deal?.targetResalePrice).toBeLessThan(799);
    expect(deal?.isGoodFlip).toBe(false);
  });
});
