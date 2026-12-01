import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { AccountStore } from '../src/main/accounts';
import { buildMobileTransferQr, encodeMobileTransferPayload, KM_SYNC_PREFIX } from '../src/main/mobile-transfer';

describe('Desktop -> Mobile QR transfer codec', () => {
  it('encodes multi-account configs, strips masterEnabled, generates SVG QR, and round-trips cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-qr-'));
    try {
      const store = new AccountStore(tmpDir);
      const first = store.getAccounts()[0];
      store.updateAccount(first.id, { name: 'Main Account', mode: 'silent' });
      const second = store.createAccount('Smurf Alt', 'hybrid');

      store.storageSet(first.id, 'local', {
        settings: {
          masterEnabled: true,
          autoSellMode: 'patient',
          autoRecycleMaxNetByRarity: { C: 3, U: 3, R: 5 }
        },
        kmPinnedCards: [12, 45, 12],
        kmWishlist: [{ characterId: 101, name: 'Gojo', rarity: 'M', maxPrice: 1500 }]
      });
      store.storageSet(second.id, 'local', {
        settings: { masterEnabled: true, loopIntervalSec: 120 },
        kmPinnedCards: [99]
      });
      store.updateConfig({
        discord: {
          enabled: true,
          mode: 'webhook',
          webhookUrl: 'https://discord.com/api/webhooks/111/secret',
          relayUrl: '',
          relayMemberKey: '',
          displayName: 'Etienne',
          mentionUserId: '',
          botUsername: 'Kyara',
          rarities: ['M', 'L'],
          onlyNewCards: false,
          largeImage: true,
          template: 'Drop!'
        }
      });

      const encoded = encodeMobileTransferPayload(store, { includeDiscord: true });
      expect(encoded.code.startsWith(KM_SYNC_PREFIX)).toBe(true);
      expect(encoded.chunks).toHaveLength(1);
      expect(encoded.summary).toMatchObject({
        accounts: 2,
        pinned: 3,
        wishlist: 1,
        includesDiscord: true
      });

      const rawInflated = zlib
        .inflateRawSync(Buffer.from(encoded.code.slice(KM_SYNC_PREFIX.length), 'base64url'))
        .toString('utf8');
      const parsed = JSON.parse(rawInflated);
      expect(parsed.v).toBe(1);
      expect(parsed.d.webhookUrl).toBe('https://discord.com/api/webhooks/111/secret');
      expect(parsed.a).toHaveLength(2);
      expect(parsed.a[0]).toMatchObject({
        n: 'Main Account',
        m: 'silent',
        p: [12, 45],
        w: [[101, 'Gojo', 'M', 1500]]
      });
      expect(parsed.a[0].s.masterEnabled).toBeUndefined();
      expect(parsed.a[0].s.autoSellMode).toBe('patient');
      expect(parsed.a[0].s.autoRecycleMaxNetByRarity).toEqual({ C: 3, U: 3, R: 5 });

      const qrPayload = await buildMobileTransferQr(store, { includeDiscord: true });
      expect(qrPayload.ok).toBe(true);
      expect(qrPayload.qrSvgs).toHaveLength(1);
      expect(qrPayload.qrSvgs[0]).toContain('<svg');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
