import fs from 'node:fs';
import path from 'node:path';
import type { AccountSnapshot, AutoTradeConfig, AutoTradeStatus, CatalogCard } from '../shared/types';
import { DEFAULT_AUTO_TRADE_CONFIG, normalizeAutoTradeConfig } from './accounts';
import {
  GIFT_WINDOW_MS,
  computeRollingGiftUsage48h,
  planCrossAccountAutoTrades,
  type GiftLedgerEntry,
  type PlannedGiftTrade,
  type PlannedSwapTrade
} from './auto-trade-planner';

const AUTO_TRADE_INTERVAL_MS = 5 * 60 * 1000;

export interface AutoTraderDeps {
  baseDir: string;
  getConfig: () => AutoTradeConfig;
  getSnapshots: () => AccountSnapshot[];
  getCatalog: () => CatalogCard[];
  sendCommand: (accountId: string, command: Record<string, any>) => Promise<any>;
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
  if (snap.needsLogin) return false;
  if (snap.account.mode === 'manual') return false;
  if (snap.settings?.dryRun) return false;
  const uid = snap.dashboard?.me?.id;
  return typeof uid === 'string' && uid.length > 0;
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
  private ledger: GiftLedgerEntry[] = [];
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private lastRunAt: number | null = null;
  private lastMessage = 'En attente d’activation';
  private completedTotal = 0;

  constructor(private readonly deps: AutoTraderDeps) {
    this.ledgerFile = path.join(deps.baseDir, 'gift-ledger.json');
    this.loadLedger();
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
      const tmp = `${this.ledgerFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.ledger, null, 2), 'utf8');
      fs.renameSync(tmp, this.ledgerFile);
    } catch {}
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
    const eligible = snapshots.filter(isEligibleForAutoTrade);
    const catalog = this.deps.getCatalog();
    const now = Date.now();
    const plan = planCrossAccountAutoTrades(eligible, catalog, this.ledger, {
      now,
      safeGiftLimit48h: cfg.safeGiftLimit48h,
      minCounterChakra: cfg.minCounterChakra,
      allowGifts: cfg.allowGifts,
      rarities: cfg.rarities,
      pricesById: collectPrices(snapshots)
    });

    return {
      running: this.running,
      lastRunAt: this.lastRunAt,
      lastMessage: this.lastMessage,
      quotaUsed48h: computeRollingGiftUsage48h(this.ledger, undefined, now),
      quotaLimit48h: plan.quotaLimit48h,
      pendingSwaps: plan.swaps.length,
      pendingGifts: plan.gifts.length,
      deferredByQuota: plan.deferredByQuota.length,
      completedTotal: this.completedTotal
    };
  }

  private async executeSwap(swap: PlannedSwapTrade): Promise<{ ok: boolean; error?: string }> {
    if (!swap.accountAUserId || !swap.accountBUserId) {
      return { ok: false, error: 'Identifiant joueur Kyara manquant.' };
    }
    const label = `${swap.giveCardName} ⇄ ${swap.receiveCardName}`;
    const created = await this.deps.sendCommand(swap.accountAId, {
      type: 'km:cmd:trade-create',
      toUserId: swap.accountBUserId,
      give: { cards: [{ characterId: swap.giveCardId, qty: 1 }], chakra: 0 },
      want: { cards: [{ characterId: swap.receiveCardId, qty: 1 }], chakra: 0 },
      label
    });
    if (!created?.ok || !created?.tradeId) {
      return { ok: false, error: created?.error || 'Échec création échange 1-pour-1.' };
    }

    const accepted = await this.deps.sendCommand(swap.accountBId, {
      type: 'km:cmd:trade-accept',
      tradeId: created.tradeId,
      label
    });
    if (!accepted?.ok) {
      await this.deps.sendCommand(swap.accountAId, { type: 'km:cmd:trade-cancel', tradeId: created.tradeId }).catch(() => {});
      return { ok: false, error: accepted?.error || 'Échec acceptation échange 1-pour-1.' };
    }
    return { ok: true };
  }

  private async executeGift(gift: PlannedGiftTrade): Promise<{ ok: boolean; error?: string }> {
    if (!gift.toUserId) return { ok: false, error: 'Destinataire introuvable.' };
    const label = `${gift.cardName} → ${gift.toAccountName} (${gift.counterChakra} ◆)`;
    const created = await this.deps.sendCommand(gift.fromAccountId, {
      type: 'km:cmd:trade-create',
      toUserId: gift.toUserId,
      give: { cards: [{ characterId: gift.cardId, qty: 1 }], chakra: 0 },
      want: { cards: [], chakra: gift.counterChakra },
      label
    });
    if (!created?.ok || !created?.tradeId) {
      return { ok: false, error: created?.error || 'Échec création don.' };
    }

    const accepted = await this.deps.sendCommand(gift.toAccountId, {
      type: 'km:cmd:trade-accept',
      tradeId: created.tradeId,
      label
    });
    if (!accepted?.ok) {
      await this.deps.sendCommand(gift.fromAccountId, { type: 'km:cmd:trade-cancel', tradeId: created.tradeId }).catch(() => {});
      return { ok: false, error: accepted?.error || 'Échec acceptation don.' };
    }

    this.ledger.push({
      fromAccountId: gift.fromAccountId,
      toAccountId: gift.toAccountId,
      netGiftValue: gift.netGiftValue,
      ts: Date.now()
    });
    this.saveLedger();
    return { ok: true };
  }

  async runCycle(opts: { manual?: boolean } = {}): Promise<AutoTradeStatus> {
    if (this.running) return this.getStatus();
    const cfg = normalizeAutoTradeConfig(this.deps.getConfig?.() ?? DEFAULT_AUTO_TRADE_CONFIG);
    if (!opts.manual && !cfg.enabled) return this.getStatus();

    const snapshots = this.deps.getSnapshots();
    const eligible = snapshots.filter(isEligibleForAutoTrade);
    const catalog = this.deps.getCatalog();

    if (eligible.length < 2 || catalog.length === 0) {
      if (opts.manual) {
        this.lastMessage = 'Connecte au moins 2 comptes (hors mode Jeu libre / Simulation).';
        this.deps.onStateChanged();
      }
      return this.getStatus();
    }

    this.running = true;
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
        pricesById: collectPrices(snapshots)
      });

      const batch: Array<PlannedSwapTrade | PlannedGiftTrade> = [...plan.swaps, ...plan.gifts].slice(0, cfg.maxTradesPerCycle);
      for (const item of batch) {
        if (item.kind === 'swap') {
          const res = await this.executeSwap(item);
          if (res.ok) {
            doneCount += 1;
            this.completedTotal += 1;
            touchedAccounts.add(item.accountAId);
            touchedAccounts.add(item.accountBId);
          } else if (res.error) {
            lastError = res.error;
          }
        } else {
          const res = await this.executeGift(item);
          if (res.ok) {
            doneCount += 1;
            this.completedTotal += 1;
            touchedAccounts.add(item.fromAccountId);
            touchedAccounts.add(item.toAccountId);
          } else if (res.error) {
            lastError = res.error;
            if (isQuotaError(res.error)) break;
          }
        }
      }

      if (doneCount > 0) {
        this.lastMessage = `${doneCount} échange(s) exécuté(s) avec succès.`;
        for (const accId of touchedAccounts) {
          void this.deps.sendCommand(accId, { type: 'km:cmd:refresh' }).catch(() => {});
        }
      } else if (lastError) {
        this.lastMessage = `Interrompu : ${lastError}`;
      } else if (plan.deferredByQuota.length > 0) {
        this.lastMessage = `${plan.deferredByQuota.length} don(s) en attente (plafond 48 h atteint).`;
      } else {
        this.lastMessage = 'Aucun doublon échangeable à transférer pour l’instant.';
      }
    } finally {
      this.running = false;
      this.deps.onStateChanged();
    }

    return this.getStatus();
  }
}
