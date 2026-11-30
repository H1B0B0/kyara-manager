import type { AccountStore } from './accounts';
import type { DiscordConfig } from '../shared/types';

export const DEFAULT_DISCORD_TEMPLATE =
  '✨ Coucou ! **{pseudo}** vient de drop une **{rarity}** : **{card}** ({series}) dans *{pack}* !';

export const DEFAULT_DISCORD_CONFIG: DiscordConfig = {
  enabled: false,
  mode: 'webhook',
  webhookUrl: '',
  relayUrl: '',
  relayMemberKey: '',
  displayName: '',
  mentionUserId: '',
  botUsername: 'Kyara Manager ✨',
  rarities: ['M', 'L'],
  onlyNewCards: false,
  largeImage: true,
  template: DEFAULT_DISCORD_TEMPLATE
};

export const DISCORD_TEMPLATE_VARS = [
  { key: '{pseudo}', desc: 'Pseudo affiché ou Kyara' },
  { key: '{card}', desc: 'Nom de la carte' },
  { key: '{rarity}', desc: 'Rareté complète' },
  { key: '{rarityCode}', desc: 'Code M / L / E / R' },
  { key: '{series}', desc: 'Série de la carte' },
  { key: '{price}', desc: 'Valeur estimée (◆)' },
  { key: '{pack}', desc: 'Booster ouvert' },
  { key: '{pity}', desc: 'Pitié Mythique (X/250)' },
  { key: '{account}', desc: 'Nom du compte Desktop' },
  { key: '{newBadge}', desc: 'Badge « NOUVELLE »' },
  { key: '{mention}', desc: 'Mention <@ID> Discord' }
] as const;

export interface DiscordDropContext {
  characterId: number;
  name: string;
  rarity: string;
  series: string;
  packName: string;
  medianPrice?: number;
  isNew?: boolean;
  image?: string;
  pulledAt?: number;
  accountName: string;
  kyaraPseudo?: string | null;
  pity?: number | null;
}

const RARITY_META: Record<string, { label: string; emoji: string; color: number }> = {
  M: { label: 'Mythique', emoji: '🔥', color: 0xf43f5e },
  L: { label: 'Légendaire', emoji: '⭐', color: 0xf5c518 },
  E: { label: 'Épique', emoji: '💎', color: 0xa855f7 },
  R: { label: 'Rare', emoji: '💠', color: 0x38bdf8 },
  U: { label: 'Peu commune', emoji: '🔹', color: 0x22c55e },
  C: { label: 'Commune', emoji: '▫️', color: 0x9ca3af }
};

const VALID_DISCORD_WEBHOOK_RE =
  /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+(?:\?.*)?$/i;

export function normalizeDiscordConfig(raw?: Partial<DiscordConfig>): DiscordConfig {
  const validRarities = Array.isArray(raw?.rarities)
    ? Array.from(new Set(raw!.rarities.map((r) => String(r).toUpperCase()).filter((r) => ['M', 'L', 'E', 'R'].includes(r))))
    : [...DEFAULT_DISCORD_CONFIG.rarities];

  return {
    enabled: Boolean(raw?.enabled ?? DEFAULT_DISCORD_CONFIG.enabled),
    mode: raw?.mode === 'relay' ? 'relay' : 'webhook',
    webhookUrl: typeof raw?.webhookUrl === 'string' ? raw.webhookUrl.trim() : '',
    relayUrl: typeof raw?.relayUrl === 'string' ? raw.relayUrl.trim() : '',
    relayMemberKey: typeof raw?.relayMemberKey === 'string' ? raw.relayMemberKey.trim() : '',
    displayName: typeof raw?.displayName === 'string' ? raw.displayName.trim() : '',
    mentionUserId: typeof raw?.mentionUserId === 'string' ? raw.mentionUserId.replace(/\D/g, '').slice(0, 24) : '',
    botUsername:
      typeof raw?.botUsername === 'string' && raw.botUsername.trim()
        ? raw.botUsername.trim().slice(0, 80)
        : DEFAULT_DISCORD_CONFIG.botUsername,
    rarities: validRarities,
    onlyNewCards: Boolean(raw?.onlyNewCards ?? false),
    largeImage: raw?.largeImage !== false,
    template:
      typeof raw?.template === 'string' && raw.template.trim()
        ? raw.template
        : DEFAULT_DISCORD_TEMPLATE
  };
}

export function validateDiscordEndpoint(cfg: DiscordConfig): { ok: true; url: string } | { ok: false; reason: string } {
  if (cfg.mode === 'relay') {
    const u = cfg.relayUrl.trim();
    if (!/^https:\/\/[^\s]+$/i.test(u)) {
      return { ok: false, reason: 'URL du relais communautaire #drop invalide (https://… requis).' };
    }
    return { ok: true, url: u };
  }
  const wh = cfg.webhookUrl.trim();
  if (!VALID_DISCORD_WEBHOOK_RE.test(wh)) {
    return {
      ok: false,
      reason: 'URL de Webhook Discord invalide (attendu : https://discord.com/api/webhooks/…).'
    };
  }
  return { ok: true, url: wh };
}

export function renderDiscordTemplate(template: string, cfg: Pick<DiscordConfig, 'displayName' | 'mentionUserId'>, drop: DiscordDropContext): string {
  const code = String(drop.rarity || 'M').toUpperCase();
  const meta = RARITY_META[code] || RARITY_META.M;
  const pseudo = cfg.displayName?.trim() || drop.kyaraPseudo?.trim() || drop.accountName || 'Joueur Kyara';
  const mention = cfg.mentionUserId ? `<@${cfg.mentionUserId}>` : pseudo;
  const priceText = drop.medianPrice && drop.medianPrice > 0 ? `${Math.round(drop.medianPrice)} ◆` : 'N/A';
  const pityText = Number.isFinite(Number(drop.pity)) ? `${Number(drop.pity)}/250` : '—';
  const newBadge = drop.isNew ? '🆕 NOUVELLE !' : 'Doublon';

  const tokens: Record<string, string> = {
    '{pseudo}': pseudo,
    '{account}': drop.accountName || 'Compte',
    '{card}': drop.name || `Carte #${drop.characterId}`,
    '{rarity}': meta.label,
    '{rarityCode}': code,
    '{series}': drop.series || 'Kyara',
    '{price}': priceText,
    '{pack}': drop.packName || 'Booster',
    '{pity}': pityText,
    '{newBadge}': newBadge,
    '{mention}': mention
  };

  let out = String(template || DEFAULT_DISCORD_TEMPLATE);
  for (const [k, v] of Object.entries(tokens)) {
    out = out.split(k).join(v);
  }
  return out.slice(0, 1900);
}

export function buildDiscordWebhookPayload(cfg: DiscordConfig, drop: DiscordDropContext): Record<string, any> {
  const code = String(drop.rarity || 'M').toUpperCase();
  const meta = RARITY_META[code] || RARITY_META.M;
  const pseudo = cfg.displayName?.trim() || drop.kyaraPseudo?.trim() || drop.accountName || 'Joueur Kyara';
  const content = renderDiscordTemplate(cfg.template, cfg, drop);
  const priceText = drop.medianPrice && drop.medianPrice > 0 ? `${Math.round(drop.medianPrice).toLocaleString('fr-FR')} ◆` : 'N/A';
  const pityText = Number.isFinite(Number(drop.pity)) ? `${Number(drop.pity)} / 250` : '—';
  const imageUrl =
    typeof drop.image === 'string' && /^https:\/\//i.test(drop.image) ? drop.image : undefined;

  const embed: Record<string, any> = {
    title: `${meta.emoji} DROP ${meta.label.toUpperCase()} — ${drop.name}`,
    color: meta.color,
    author: {
      name: `${pseudo} · Kyara.games`
    },
    description: drop.isNew
      ? '✨ **Nouvelle carte débloquée dans la collection !**'
      : '📦 **Nouveau tirage enregistré par Kyara Manager**',
    fields: [
      { name: 'Rareté', value: `\`[${code}]\` ${meta.label}`, inline: true },
      { name: 'Valeur estimée', value: `**${priceText}**`, inline: true },
      { name: 'Pitié Mythique', value: `\`${pityText}\``, inline: true },
      { name: 'Série', value: drop.series || 'Autre', inline: true },
      { name: 'Booster', value: drop.packName || 'Booster', inline: true },
      { name: 'Compte', value: drop.accountName || 'Principal', inline: true }
    ],
    footer: { text: 'Kyara Manager Desktop • Partage auto #drop' },
    timestamp: new Date(drop.pulledAt || Date.now()).toISOString()
  };

  if (imageUrl) {
    const useLarge = cfg.largeImage && (code === 'M' || code === 'L');
    if (useLarge) embed.image = { url: imageUrl };
    else embed.thumbnail = { url: imageUrl };
  }

  return {
    username: cfg.botUsername || DEFAULT_DISCORD_CONFIG.botUsername,
    content,
    embeds: [embed],
    allowed_mentions: cfg.mentionUserId
      ? { parse: [], users: [cfg.mentionUserId] }
      : { parse: [] }
  };
}

function pullKey(accountId: string, pull: any): string {
  return `${accountId}:${pull?.characterId ?? ''}:${pull?.pulledAt ?? ''}`;
}

/** Watches per-account best pulls and dispatches formatted Discord Webhook / Community Relay messages. */
export class DiscordDropNotifier {
  private seenKeys = new Set<string>();
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly store: Pick<AccountStore, 'getAccount' | 'getAccounts' | 'getConfig' | 'storageGet'>,
    fetchImpl: typeof fetch = fetch
  ) {
    this.fetchImpl = fetchImpl;
    this.seedExistingPulls();
  }

  private seedExistingPulls(): void {
    for (const acc of this.store.getAccounts()) {
      const { kmBestPulls } = this.store.storageGet(acc.id, 'local', 'kmBestPulls');
      if (!Array.isArray(kmBestPulls)) continue;
      for (const p of kmBestPulls) {
        this.seenKeys.add(pullKey(acc.id, p));
      }
    }
  }

  async handleBestPullsChange(accountId: string, pulls: any[]): Promise<number> {
    if (!Array.isArray(pulls) || pulls.length === 0) return 0;
    const cfg = normalizeDiscordConfig(this.store.getConfig().discord);
    const unseen: any[] = [];

    for (const p of pulls) {
      const key = pullKey(accountId, p);
      if (!p?.characterId || !p?.pulledAt) continue;
      if (this.seenKeys.has(key)) continue;
      this.seenKeys.add(key);
      unseen.push(p);
    }

    if (this.seenKeys.size > 4000) {
      this.seenKeys = new Set(Array.from(this.seenKeys).slice(-2000));
    }

    if (!cfg.enabled || unseen.length === 0) return 0;
    const endpoint = validateDiscordEndpoint(cfg);
    if (!endpoint.ok) return 0;

    const acc = this.store.getAccount(accountId);
    const { kmDashboard } = this.store.storageGet(accountId, 'local', 'kmDashboard');
    const kyaraPseudo = kmDashboard?.me?.pseudo ?? null;
    const pity = kmDashboard?.me?.pity ?? null;

    let sent = 0;
    for (const p of unseen) {
      const rarity = String(p.rarity || 'C').toUpperCase();
      if (!cfg.rarities.includes(rarity)) continue;
      if (cfg.onlyNewCards && !p.isNew) continue;

      const drop: DiscordDropContext = {
        characterId: Number(p.characterId),
        name: String(p.name || `Carte #${p.characterId}`),
        rarity,
        series: String(p.series || 'Autre'),
        packName: String(p.packName || 'Booster'),
        medianPrice: Number(p.medianPrice || 0),
        isNew: Boolean(p.isNew),
        image: typeof p.image === 'string' ? p.image : undefined,
        pulledAt: Number(p.pulledAt || Date.now()),
        accountName: acc?.name || accountId,
        kyaraPseudo,
        pity
      };
      const res = await this.dispatchPayload(cfg, endpoint.url, drop);
      if (res.ok) sent += 1;
    }
    return sent;
  }

  async sendTestDrop(override?: Partial<DiscordConfig>): Promise<{ ok: boolean; message: string }> {
    const cfg = normalizeDiscordConfig({ ...this.store.getConfig().discord, ...(override || {}) });
    const endpoint = validateDiscordEndpoint(cfg);
    if (endpoint.ok === false) {
      return { ok: false, message: endpoint.reason };
    }
    const firstAcc = this.store.getAccounts()[0];
    const dash = firstAcc ? this.store.storageGet(firstAcc.id, 'local', 'kmDashboard').kmDashboard : null;
    const sampleDrop: DiscordDropContext = {
      characterId: 1,
      name: 'Satoru Gojo',
      rarity: 'M',
      series: 'Jujutsu Kaisen',
      packName: 'Pack Éveil (Test)',
      medianPrice: 950,
      isNew: true,
      image: 'https://cdn.kyara.games/cards/1.webp',
      pulledAt: Date.now(),
      accountName: firstAcc?.name || 'Compte 1',
      kyaraPseudo: dash?.me?.pseudo || null,
      pity: dash?.me?.pity ?? 241
    };
    return this.dispatchPayload(cfg, endpoint.url, sampleDrop);
  }

  private async dispatchPayload(
    cfg: DiscordConfig,
    url: string,
    drop: DiscordDropContext
  ): Promise<{ ok: boolean; message: string }> {
    const payload = buildDiscordWebhookPayload(cfg, drop);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.mode === 'relay' && cfg.relayMemberKey) {
      headers.Authorization = `Bearer ${cfg.relayMemberKey}`;
    }
    try {
      const resp = await this.fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        return {
          ok: false,
          message: `Discord a renvoyé HTTP ${resp.status}${body ? ` : ${body.slice(0, 120)}` : ''}`
        };
      }
      return { ok: true, message: 'Message de test envoyé sur Discord avec succès !' };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'Impossible de joindre Discord.' };
    }
  }
}
