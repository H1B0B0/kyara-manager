import fs from 'node:fs';
import path from 'node:path';
import type { SupportedLanguage } from '../../../src/lib/i18n/language';
import { mainText } from './main-i18n';
import type { AccountSnapshot, AutoTradeConfig, AutoTradeStatus, CatalogCard, TradeHistoryRecord } from '../shared/types';
import { DEFAULT_AUTO_TRADE_CONFIG, normalizeAutoTradeConfig } from './accounts';
import {
  GIFT_WINDOW_MS,
  computeNextQuotaFreeAt,
  computeRollingGiftUsage48h,
  computeSisterNeededCardIds,
  planCrossAccountAutoTrades,
  type GiftLedgerEntry,
  type PlannedGiftTrade,
  type PlannedSwapTrade
} from './auto-trade-planner';

const AUTO_TRADE_INTERVAL_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_HISTORY_ENTRIES = 300;

export interface AutoTraderDeps {
  baseDir: string;
  getConfig: () => AutoTradeConfig;
  getSnapshots: () => AccountSnapshot[];
  getCatalog: () => CatalogCard[];
  sendCommand: (accountId: string, command: Record<string, any>) => Promise<any>;
  setSisterShieldIds?: (accountId: string, ids: number[]) => void;
  getLanguage?: () => SupportedLanguage;
  onStateChanged: () => void;
}

function collectPrices(snapshots: AccountSnapshot[]): Record<number, number> {
  const prices: Record<number, number> = {};
  for (const snap of snapshots) {
    for (const d of snap.dashboard?.duplicates || []) {
      const cid = Number(d?.characterId);
      const p = Number(d?.median7d ?? d?.fairPrice ?? d?.fees?.listPrice ?? 0);
      if (Number.isFinite(cid) && cid > 0 && p > 0 && !prices[cid]) {
        prices[cid] = Math.round(p);
      }
    }
  }
  return prices;
}

function isEligibleForAutoTrade(snap: AccountSnapshot): boolean {
  if (snap.needsLogin || snap.isGuest || snap.dashboard?.authenticated !== true || !snap.ownedIds?.length) return false;
  if (snap.account.mode === 'manual') return false;
  if (snap.settings?.dryRun) return false;
  const uid = snap.dashboard?.me?.id;
  return typeof uid === 'string' && uid.trim().length > 0;
}

function eligibleAccounts(snapshots: AccountSnapshot[]): AccountSnapshot[] {
  const eligible = snapshots.filter(isEligibleForAutoTrade);
  // Two profiles logged in as one player would double-count the same inventory.
  return eligible.filter(s => !eligible.some(other =>
    other.account.id !== s.account.id && other.dashboard?.me?.id === s.dashboard?.me?.id));
}

function isQuotaError(msg: string): boolean {
  const low = msg.toLowerCase();
  return low.includes('3000') || low.includes('48') || low.includes('quota') || low.includes('limite') || low.includes('limit');
}

/**
 * Executes cross-account collection-completing swaps and 1 ◆ counter-offer gifts via Kyara Direct Trades
 * while enforcing the rolling 48h gift cap persisted in `gift-ledger.json`.
 */
export class AutoTraderService {
  private readonly ledgerFile: string;
  private readonly historyFile: string;
  private ledger: GiftLedgerEntry[] = [];
  private history: TradeHistoryRecord[] = [];
  private lastShieldSig = '';
  private protectedDuplicateCount = 0;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private interrupted = false;

  interruptCycle(): void {
    if (this.running) this.interrupted = true;
  }
  private lastRunAt: number | null = null;
  private lastMessage: string;
  private lastMessageInfo: Pick<AutoTradeStatus, 'lastMessageCode' | 'lastMessageCount' | 'lastMessageDetail'> = {
    lastMessageCode: 'idle'
  };
  private completedTotal = 0;

  constructor(private readonly deps: AutoTraderDeps) {
    this.lastMessage = mainText(deps.getLanguage?.() || 'fr', 'autoTrader.waiting');
    this.ledgerFile = path.join(deps.baseDir, 'gift-ledger.json');
    this.historyFile = path.join(deps.baseDir, 'trade-history.json');
    this.loadLedger();
    this.loadHistory();
  }

  private lang(): SupportedLanguage {
    return this.deps.getLanguage?.() || 'fr';
  }

  private loadLedger(): void {
    try {
      if (!fs.existsSync(this.ledgerFile)) return;
      const raw = JSON.parse(fs.readFileSync(this.ledgerFile, 'utf8'));
      if (!Array.isArray(raw)) return;
      const cutoff = Date.now() - GIFT_WINDOW_MS;
      this.ledger = raw.filter(
        (e) => e && typeof e.fromAccountId === 'string' && Number(e.ts) > cutoff && Number(e.netGiftValue) >= 0
      );
    } catch {
      this.ledger = [];
    }
  }

  private saveLedger(): void {
    const cutoff = Date.now() - GIFT_WINDOW_MS;
    this.ledger = this.ledger.filter((e) => e.ts > cutoff);
    try {
      fs.mkdirSync(path.dirname(this.ledgerFile), { recursive: true });
      const tmp = `${this.ledgerFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.ledger), 'utf8');
      fs.renameSync(tmp, this.ledgerFile);
    } catch {}
  }

  private loadHistory(): void {
    try {
      if (!fs.existsSync(this.historyFile)) return;
      const raw = JSON.parse(fs.readFileSync(this.historyFile, 'utf8'));
      if (!Array.isArray(raw)) return;
      this.history = raw.filter((h) => h && typeof h.id === 'string' && Number.isFinite(Number(h.ts))).slice(0, MAX_HISTORY_ENTRIES);
      this.completedTotal = this.history.length;
    } catch {
      this.history = [];
    }
  }

  private saveHistory(): void {
    this.history = this.history.slice(0, MAX_HISTORY_ENTRIES);
    try {
      fs.mkdirSync(path.dirname(this.historyFile), { recursive: true });
      const tmp = `${this.historyFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.history), 'utf8');
      fs.renameSync(tmp, this.historyFile);
    } catch {}
  }

  private syncSisterShield(snapshots: AccountSnapshot[], catalog: CatalogCard[], cfg: AutoTradeConfig): void {
    const enabled = cfg.protectSisterDuplicates !== false;
    const shieldMap = enabled
      ? computeSisterNeededCardIds(snapshots, cfg.rarities, catalog)
      : Object.fromEntries(snapshots.map((s) => [s.account.id, [] as number[]]));
    const sig = Object.entries(shieldMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([accId, ids]) => `${accId}:${ids.join(',')}`)
      .join('|');
    this.protectedDuplicateCount = Object.values(shieldMap).reduce((sum, list) => sum + list.length, 0);
    if (sig === this.lastShieldSig) return;
    this.lastShieldSig = sig;
    if (this.deps.setSisterShieldIds) {
      for (const [accId, ids] of Object.entries(shieldMap)) {
        this.deps.setSisterShieldIds(accId, ids);
      }
    }
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.runCycle({ manual: false });
    }, AUTO_TRADE_INTERVAL_MS);
    this.timer.unref?.();
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getStatus(): AutoTradeStatus {
    const cfg = normalizeAutoTradeConfig(this.deps.getConfig?.() ?? DEFAULT_AUTO_TRADE_CONFIG);
    const snapshots = this.deps.getSnapshots();
    const eligible = eligibleAccounts(snapshots);
    const catalog = this.deps.getCatalog();
    const now = Date.now();
    this.syncSisterShield(snapshots, catalog, cfg);
    const plan = planCrossAccountAutoTrades(eligible, catalog, this.ledger, {
      now,
      safeGiftLimit48h: cfg.safeGiftLimit48h,
      minCounterChakra: cfg.minCounterChakra,
      allowGifts: cfg.allowGifts,
      rarities: cfg.rarities,
      pricesById: collectPrices(snapshots),
      priorityAccountId: cfg.priorityAccountId
    });

    const rarityCounts: Record<string, number> = {};
    let cardsTransferredTotal = 0;
    let cardsTransferred24h = 0;
    let valueExchangedTotal = 0;
    const cutoff24h = now - DAY_MS;

    for (const h of this.history) {
      const cardCount = h.kind === 'swap' ? 2 : 1;
      cardsTransferredTotal += cardCount;
      if (h.ts >= cutoff24h) cardsTransferred24h += cardCount;
      valueExchangedTotal += Math.max(0, Number(h.estimatedValue || 0));
      const r1 = String(h.cardRarity || 'C').toUpperCase();
      rarityCounts[r1] = (rarityCounts[r1] || 0) + 1;
      if (h.kind === 'swap' && h.receivedCardRarity) {
        const r2 = String(h.receivedCardRarity).toUpperCase();
        rarityCounts[r2] = (rarityCounts[r2] || 0) + 1;
      }
    }

    return {
      running: this.running,
      lastRunAt: this.lastRunAt,
      lastMessage: this.lastMessage,
      ...this.lastMessageInfo,
      quotaUsed48h: computeRollingGiftUsage48h(this.ledger, undefined, now),
      quotaLimit48h: plan.quotaLimit48h,
      pendingSwaps: plan.swaps.length,
      pendingGifts: plan.gifts.length,
      deferredByQuota: plan.deferredByQuota.length,
      completedTotal: Math.max(this.completedTotal, this.history.length),
      cardsTransferredTotal,
      cardsTransferred24h,
      valueExchangedTotal,
      rarityCounts,
      nextQuotaFreeAt: computeNextQuotaFreeAt(this.ledger, now),
      protectedDuplicateCount: this.protectedDuplicateCount,
      recentHistory: this.history.slice(0, 40)
    };
  }

  private async executeTrade(item: PlannedSwapTrade | PlannedGiftTrade, manual: boolean): Promise<{ ok: boolean; error?: string }> {
    const lang = this.lang();
    const swap = item.kind === 'swap';
    const from = swap ? item.accountAId : item.fromAccountId;
    const to = swap ? item.accountBId : item.toAccountId;
    const fromUserId = swap ? item.accountAUserId : item.fromUserId;
    const toUserId = swap ? item.accountBUserId : item.toUserId;
    const label = swap
      ? `${item.giveCardName} ⇄ ${item.receiveCardName}`
      : `${item.cardName} → ${item.toAccountName} (${item.counterChakra} ◆)`;

    // Creating an offer is asynchronous. A later selection or login must never
    // authorize accepting it as a different player, or with disabled settings.
    const stillAllowed = () => {
      if (this.interrupted) return false;
      const current = normalizeAutoTradeConfig(this.deps.getConfig());
      if ((!manual && !current.enabled) || !current.rarities.includes(item.rarity)) return false;
      if (!swap && (!current.allowGifts || current.minCounterChakra !== item.counterChakra ||
        computeRollingGiftUsage48h(this.ledger, from) + item.netGiftValue > current.safeGiftLimit48h)) return false;
      const eligible = eligibleAccounts(this.deps.getSnapshots()).filter(s => manual || s.settings?.masterEnabled === true);
      return eligible.some(s => s.account.id === from && s.dashboard?.me?.id === fromUserId)
        && eligible.some(s => s.account.id === to && s.dashboard?.me?.id === toUserId);
    };
    const changed = mainText(lang, 'autoTrader.contextChanged');
    if (!stillAllowed()) return { ok: false, error: changed };

    const created = await this.deps.sendCommand(from, {
      type: 'km:cmd:trade-create',
      toUserId,
      give: { cards: [{ characterId: swap ? item.giveCardId : item.cardId, qty: 1 }], chakra: 0 },
      want: swap ? { cards: [{ characterId: item.receiveCardId, qty: 1 }], chakra: 0 } : { cards: [], chakra: item.counterChakra },
      label
    }).catch(() => null);
    if (!created?.ok || !created?.tradeId) {
      return { ok: false, error: created?.error || mainText(lang, swap ? 'autoTrader.swapCreateFailed' : 'autoTrader.giftCreateFailed') };
    }

    // A pause during creation stops all subsequent writes, even after a rapid resume.
    if (this.interrupted) return { ok: false, error: changed };
    const accepted = stillAllowed()
      ? await this.deps.sendCommand(to, { type: 'km:cmd:trade-accept', tradeId: created.tradeId, label }).catch(() => null)
      : { ok: false, error: changed };
    if (!accepted?.ok) {
      const sender = this.deps.getSnapshots().find(s => s.account.id === from);
      if (!this.interrupted && sender && (manual || sender.settings?.masterEnabled === true) &&
          !sender.needsLogin && !sender.isGuest && sender.dashboard?.authenticated && sender.dashboard.me?.id === fromUserId) {
        await this.deps.sendCommand(from, { type: 'km:cmd:trade-cancel', tradeId: created.tradeId }).catch(() => {});
      }
      return { ok: false, error: accepted?.error || mainText(lang, swap ? 'autoTrader.swapAcceptFailed' : 'autoTrader.giftAcceptFailed') };
    }
    if (!swap) {
      this.ledger.push({ fromAccountId: from, toAccountId: to, netGiftValue: item.netGiftValue, ts: Date.now() });
      this.saveLedger();
    }
    return { ok: true };
  }

  async runCycle(opts: { manual?: boolean } = {}): Promise<AutoTradeStatus> {
    if (this.running) return this.getStatus();
    const cfg = normalizeAutoTradeConfig(this.deps.getConfig?.() ?? DEFAULT_AUTO_TRADE_CONFIG);
    if (!opts.manual && !cfg.enabled) return this.getStatus();

    const snapshots = this.deps.getSnapshots();
    const eligible = eligibleAccounts(snapshots).filter(s => opts.manual || s.settings?.masterEnabled === true);
    const catalog = this.deps.getCatalog();

    const lang = this.lang();
    if (eligible.length < 2 || catalog.length === 0) {
      if (opts.manual) {
        this.lastMessage = mainText(lang, 'autoTrader.needsAccounts');
        this.lastMessageInfo = { lastMessageCode: 'needsAccounts' };
        this.deps.onStateChanged();
      }
      return this.getStatus();
    }

    this.running = true;
    this.interrupted = false;
    this.lastRunAt = Date.now();
    this.deps.onStateChanged();

    const touchedAccounts = new Set<string>();
    let doneCount = 0;
    let lastError = '';

    try {
      const plan = planCrossAccountAutoTrades(eligible, catalog, this.ledger, {
        now: Date.now(),
        safeGiftLimit48h: cfg.safeGiftLimit48h,
        minCounterChakra: cfg.minCounterChakra,
        allowGifts: cfg.allowGifts,
        rarities: cfg.rarities,
        pricesById: collectPrices(snapshots),
        priorityAccountId: cfg.priorityAccountId
      });

      const imageById = new Map<number, string>();
      for (const c of catalog) {
        if (c.image) imageById.set(c.id, c.image);
      }

      const batch: Array<PlannedSwapTrade | PlannedGiftTrade> = [...plan.swaps, ...plan.gifts].slice(0, cfg.maxTradesPerCycle);
      for (const item of batch) {
        if (this.interrupted) break;
        const res = await this.executeTrade(item, Boolean(opts.manual));
        if (item.kind === 'swap') {
          if (res.ok) {
            doneCount += 1;
            this.completedTotal += 1;
            touchedAccounts.add(item.accountAId);
            touchedAccounts.add(item.accountBId);
            const ts = Date.now();
            this.history.unshift({
              id: `tr-${ts}-${this.history.length}`,
              ts,
              kind: 'swap',
              fromAccountId: item.accountAId,
              fromAccountName: item.accountAName,
              toAccountId: item.accountBId,
              toAccountName: item.accountBName,
              cardId: item.giveCardId,
              cardName: item.giveCardName,
              cardRarity: item.rarity,
              cardImage: imageById.get(item.giveCardId) || null,
              receivedCardId: item.receiveCardId,
              receivedCardName: item.receiveCardName,
              receivedCardRarity: item.rarity,
              estimatedValue: item.estimatedValueA + item.estimatedValueB,
              counterChakra: 0,
              netGiftValue: 0
            });
            this.saveHistory();
          } else if (res.error) {
            lastError = res.error;
          }
        } else {
          if (res.ok) {
            doneCount += 1;
            this.completedTotal += 1;
            touchedAccounts.add(item.fromAccountId);
            touchedAccounts.add(item.toAccountId);
            const ts = Date.now();
            this.history.unshift({
              id: `tr-${ts}-${this.history.length}`,
              ts,
              kind: 'gift',
              fromAccountId: item.fromAccountId,
              fromAccountName: item.fromAccountName,
              toAccountId: item.toAccountId,
              toAccountName: item.toAccountName,
              cardId: item.cardId,
              cardName: item.cardName,
              cardRarity: item.rarity,
              cardImage: imageById.get(item.cardId) || null,
              estimatedValue: item.estimatedValue,
              counterChakra: item.counterChakra,
              netGiftValue: item.netGiftValue
            });
            this.saveHistory();
          } else if (res.error) {
            lastError = res.error;
            if (isQuotaError(res.error)) break;
          }
        }
      }

      if (doneCount > 0) {
        this.lastMessage = mainText(lang, 'autoTrader.completed', { count: doneCount });
        this.lastMessageInfo = { lastMessageCode: 'completed', lastMessageCount: doneCount };
        for (const accId of touchedAccounts) {
          void this.deps.sendCommand(accId, { type: 'km:cmd:refresh' }).catch(() => {});
        }
      } else if (lastError) {
        this.lastMessageInfo = { lastMessageCode: 'interrupted', lastMessageDetail: lastError };
        this.lastMessage = mainText(lang, 'autoTrader.interrupted', { err: lastError });
      } else if (plan.deferredByQuota.length > 0) {
        this.lastMessageInfo = { lastMessageCode: 'deferred', lastMessageCount: plan.deferredByQuota.length };
        this.lastMessage = mainText(lang, 'autoTrader.deferred', { count: plan.deferredByQuota.length });
      } else {
        this.lastMessage = mainText(lang, 'autoTrader.noEligible');
        this.lastMessageInfo = { lastMessageCode: 'noEligible' };
      }
      this.syncSisterShield(this.deps.getSnapshots(), this.deps.getCatalog(), cfg);
    } finally {
      this.running = false;
      this.deps.onStateChanged();
    }

    return this.getStatus();
  }
}
