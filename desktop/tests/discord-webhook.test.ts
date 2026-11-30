import { describe, expect, it, vi } from 'vitest';
import {
  buildDiscordWebhookPayload,
  DEFAULT_DISCORD_CONFIG,
  DiscordDropNotifier,
  renderDiscordTemplate,
  validateDiscordEndpoint
} from '../src/main/discord-webhook';

describe('Discord Drop Webhook & Relay Notifier', () => {
  it('renders custom templates safely with pseudo, card, rarity, series, price, pack, pity, and mention', () => {
    const msg = renderDiscordTemplate(
      'Yo {pseudo} ({mention}) vient de drop {card} [{rarityCode}] ({rarity}) - {series} | {price} dans {pack} | Pitié {pity} {newBadge}',
      { displayName: 'Etienne', mentionUserId: '123456789' },
      {
        characterId: 7,
        name: 'Satoru Gojo',
        rarity: 'M',
        series: 'Jujutsu Kaisen',
        packName: 'Pack Éveil',
        medianPrice: 950,
        isNew: true,
        accountName: 'Compte 1',
        pity: 242
      }
    );
    expect(msg).toContain('Etienne');
    expect(msg).toContain('<@123456789>');
    expect(msg).toContain('Satoru Gojo');
    expect(msg).toContain('[M] (Mythique)');
    expect(msg).toContain('950 ◆');
    expect(msg).toContain('242/250');
    expect(msg).toContain('NOUVELLE');
  });

  it('builds a clean embed payload with rarity color, fields, image, and restricted allowed_mentions', () => {
    const cfg = {
      ...DEFAULT_DISCORD_CONFIG,
      enabled: true,
      webhookUrl: 'https://discord.com/api/webhooks/111/secret',
      displayName: 'Etienne',
      mentionUserId: '999'
    };
    const payload = buildDiscordWebhookPayload(cfg, {
      characterId: 42,
      name: 'Shanks',
      rarity: 'M',
      series: 'One Piece',
      packName: 'Pack Pirate',
      medianPrice: 1200,
      isNew: false,
      image: 'https://cdn.kyara.games/cards/42.webp',
      accountName: 'Main',
      pity: 10
    });

    expect(payload.username).toBe('Kyara Manager ✨');
    expect(payload.allowed_mentions).toEqual({ parse: [], users: ['999'] });
    expect(payload.embeds[0].color).toBe(0xf43f5e);
    expect(payload.embeds[0].image).toEqual({ url: 'https://cdn.kyara.games/cards/42.webp' });
    expect(payload.embeds[0].fields.length).toBeGreaterThanOrEqual(5);
  });

  it('validates direct Discord webhooks and community relay URLs', () => {
    expect(validateDiscordEndpoint(DEFAULT_DISCORD_CONFIG).ok).toBe(false);
    expect(
      validateDiscordEndpoint({
        ...DEFAULT_DISCORD_CONFIG,
        mode: 'webhook',
        webhookUrl: 'https://discord.com/api/webhooks/123456/abcdef_token'
      })
    ).toEqual({ ok: true, url: 'https://discord.com/api/webhooks/123456/abcdef_token' });
    expect(
      validateDiscordEndpoint({
        ...DEFAULT_DISCORD_CONFIG,
        mode: 'relay',
        relayUrl: 'https://kyara-drops.workers.dev/drop'
      })
    ).toEqual({ ok: true, url: 'https://kyara-drops.workers.dev/drop' });
  });

  it('ignores pre-existing pulls at startup, sends unseen Mythic once, filters rarity & onlyNewCards, and sends Bearer key in relay mode', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    let config: any = {
      ...DEFAULT_DISCORD_CONFIG,
      enabled: true,
      mode: 'relay',
      relayUrl: 'https://kyara-drops.workers.dev/drop',
      relayMemberKey: 'vip-key',
      rarities: ['M'],
      onlyNewCards: true
    };
    const store = {
      getAccount: () => ({ id: 'acc-1', name: 'Compte 1', mode: 'silent' as const, createdAt: 1 }),
      getAccounts: () => [{ id: 'acc-1', name: 'Compte 1', mode: 'silent' as const, createdAt: 1 }],
      getConfig: () => ({ preventSleep: true, minimizeToTray: true, autoInstallUpdates: true, selectedAccountId: 'acc-1', discord: config }),
      storageGet: (_accId: string, _area: string, key: any) => {
        if (key === 'kmBestPulls') return { kmBestPulls: [{ characterId: 1, pulledAt: 1000, rarity: 'M', isNew: true }] };
        return { kmDashboard: { me: { pseudo: 'Etienne', pity: 180 } } };
      }
    };

    const notifier = new DiscordDropNotifier(store as any, fetchMock as any);

    // Pre-existing pull + unselected L rarity + non-new M rarity should all be ignored
    const sent0 = await notifier.handleBestPullsChange('acc-1', [
      { characterId: 1, pulledAt: 1000, rarity: 'M', isNew: true },
      { characterId: 2, pulledAt: 2000, rarity: 'L', isNew: true },
      { characterId: 3, pulledAt: 3000, rarity: 'M', isNew: false }
    ]);
    expect(sent0).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();

    // New Mythic pull triggers exactly 1 POST with Bearer auth
    const sent1 = await notifier.handleBestPullsChange('acc-1', [
      { characterId: 99, name: 'Goku Ultra', rarity: 'M', series: 'Dragon Ball', packName: 'Pack Z', medianPrice: 1500, isNew: true, pulledAt: 4000 }
    ]);
    expect(sent1).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://kyara-drops.workers.dev/drop');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer vip-key');

    // Repeating same array does not duplicate
    const sent2 = await notifier.handleBestPullsChange('acc-1', [
      { characterId: 99, name: 'Goku Ultra', rarity: 'M', series: 'Dragon Ball', packName: 'Pack Z', medianPrice: 1500, isNew: true, pulledAt: 4000 }
    ]);
    expect(sent2).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
