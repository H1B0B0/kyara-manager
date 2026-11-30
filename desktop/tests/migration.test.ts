import { describe, expect, it } from 'vitest';
import { parseExtensionMigrationJson } from '../src/main/migration';

describe('parseExtensionMigrationJson', () => {
  it('parses valid v1 extension migration bundles and strips masterEnabled', () => {
    const raw = JSON.stringify({
      format: 'km-extension-migration-v1',
      exportedAt: 1796000000000,
      settings: { masterEnabled: true, autoSellMaxListings: 9, autoRecycleEnabled: true },
      pinnedCards: [101, 202, 202, -3],
      wishlist: [{ characterId: 303, name: 'Power', maxBudget: 95 }]
    });

    const parsed = parseExtensionMigrationJson(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.settings).toEqual({ autoSellMaxListings: 9, autoRecycleEnabled: true });
    expect('masterEnabled' in parsed.settings).toBe(false);
    expect(parsed.pinnedCards).toEqual([101, 202]);
    expect(parsed.wishlist).toHaveLength(1);
  });

  it('rejects empty or invalid JSON payloads cleanly', () => {
    expect(parseExtensionMigrationJson('').ok).toBe(false);
    expect(parseExtensionMigrationJson('{bad json').ok).toBe(false);
    expect(parseExtensionMigrationJson('{"foo":"bar"}').ok).toBe(false);
  });
});
