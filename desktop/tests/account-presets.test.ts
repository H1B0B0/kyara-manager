import { describe, expect, it } from 'vitest';
import { detectAccountPreset, getPresetPatch } from '../src/renderer/account-presets';

describe('account-presets', () => {
  it('detects observation whenever dryRun is enabled', () => {
    expect(detectAccountPreset({ dryRun: true, autoMarketEnabled: true })).toBe('observation');
    expect(detectAccountPreset({ dryRun: true })).toBe('observation');
  });

  it('detects prudent when safe defaults are active without autoMarketEnabled', () => {
    expect(detectAccountPreset({})).toBe('prudent');
    expect(detectAccountPreset({ dryRun: false, autoBoosterEnabled: true, autoSellEnabled: true, autoGamesEnabled: true, autoMarketEnabled: false })).toBe('prudent');
  });

  it('detects complet when all 4 automation modules are active and dryRun is off', () => {
    expect(detectAccountPreset(getPresetPatch('complet'))).toBe('complet');
  });

  it('detects custom when a user customizes individual modules', () => {
    expect(detectAccountPreset({ dryRun: false, autoSellEnabled: false })).toBe('custom');
    expect(detectAccountPreset(getPresetPatch('prudent'))).toBe('prudent');
    expect(detectAccountPreset(getPresetPatch('observation'))).toBe('observation');
  });
});
