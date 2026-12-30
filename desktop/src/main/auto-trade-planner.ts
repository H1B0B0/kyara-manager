import type { AccountSnapshot, CatalogCard } from '../shared/types';

export const KYARA_GIFT_LIMIT_48H = 3000;
export const DEFAULT_SAFE_GIFT_LIMIT_48H = 2800;
export const MIN_GIFT_COUNTER_CHAKRA = 1;
export const GIFT_WINDOW_MS = 48 * 60 * 60 * 1000;

export interface GiftLedgerEntry {
  fromAccountId: string;
  toAccountId: string;
  netGiftValue: number;
  ts: number;
}

export interface PlannedSwapTrade {
  kind: 'swap';
  accountAId: string;
  accountAName: string;
  accountAUserId?: string;
  giveCardId: number;
  giveCardName: string;
  accountBId: string;
  accountBName: string;
  accountBUserId?: string;
  receiveCardId: number;
  receiveCardName: string;
  rarity: string;
  series: string;
  estimatedValueA: number;
  estimatedValueB: number;
  counterChakra: 0;
  netGiftValue: 0;
}

export interface PlannedGiftTrade {
  kind: 'gift';
  fromAccountId: string;
  fromAccountName: string;
  fromUserId?: string;
  toAccountId: string;
  toAccountName: string;
  toUserId?: string;
  cardId: number;
  cardName: string;
  rarity: string;
  series: string;
  estimatedValue: number;
  counterChakra: number;
  netGiftValue: number;
  seriesCompletionAfter: number;
}

export interface AutoTradePlanOptions {
  now?: number;
  safeGiftLimit48h?: number;
  minCounterChakra?: number;
  allowGifts?: boolean;
  rarities?: string[];
  pricesById?: Record<number, number>;
  priorityAccountId?: string | null;
}

export interface AutoTradePlanResult {
  swaps: PlannedSwapTrade[];
  gifts: PlannedGiftTrade[];
  deferredByQuota: PlannedGiftTrade[];
  quotaUsed48h: number;
  quotaLimit48h: number;
}

const RARITY_RANK: Record<string, number> = { M: 6, L: 5, E: 4, R: 3, U: 2, C: 1 };
const RARITY_DEFAULT_PRICE: Record<string, number> = { M: 400, L: 90, E: 25, R: 10, U: 5, C: 3 };

/** Sums net gift Chakra transferred from `fromAccountId` (or globally across accounts) within the rolling 48h window. */
export function computeRollingGiftUsage48h(
  ledger: GiftLedgerEntry[],
  fromAccountId?: string,
  now = Date.now()
): number {
  const cutoff = now - GIFT_WINDOW_MS;
  let total = 0;
  for (const entry of ledger) {
    if (!entry || entry.ts <= cutoff || entry.ts > now) continue;
    if (fromAccountId && entry.fromAccountId !== fromAccountId) continue;
    total += Math.max(0, Number(entry.netGiftValue || 0));
  }
  return Math.round(total);
}

/** Returns timestamp when the oldest active 48h gift ledger entry expires, or null when ledger is empty. */
export function computeNextQuotaFreeAt(ledger: GiftLedgerEntry[], now = Date.now()): number | null {
  const cutoff = now - GIFT_WINDOW_MS;
  let oldest: number | null = null;
  for (const entry of ledger) {
    if (!entry || entry.ts <= cutoff || entry.ts > now) continue;
    if (Number(entry.netGiftValue || 0) <= 0) continue;
    if (oldest === null || entry.ts < oldest) oldest = entry.ts;
  }
  return oldest === null ? null : oldest + GIFT_WINDOW_MS;
}

/**
 * Computes per-account duplicate IDs (`qty >= 2`) that are still missing on at least one other synced account.
 * Used by the cross-account shield so auto-sell/recycle never destroys cards another account needs.
 */
export function computeSisterNeededCardIds(
  accounts: AccountSnapshot[],
  allowedRarities?: string[],
  catalog?: CatalogCard[]
): Record<string, number[]> {
  const synced = accounts.filter((a) => !a.needsLogin && a.account.mode !== 'manual' && Array.isArray(a.ownedIds) && a.ownedIds.length > 0);
  const result: Record<string, number[]> = {};
  for (const a of accounts) result[a.account.id] = [];
  if (synced.length < 2 || allowedRarities?.length === 0) return result;

  const allowedSet = allowedRarities && allowedRarities.length > 0
    ? new Set(allowedRarities.map((r) => String(r).toUpperCase()))
    : null;
  const rarityById = new Map<number, string>();
  if (catalog) {
    for (const c of catalog) rarityById.set(c.id, String(c.rarity || 'C').toUpperCase());
  }
  const ownedByAcc = new Map<string, Set<number>>();
  const spareIdsByAcc = new Map<string, number[]>();

  for (const snap of synced) {
    ownedByAcc.set(snap.account.id, new Set(snap.ownedIds!.map(Number).filter(Number.isFinite)));
    const spares = new Set<number>();
    if (snap.ownedCounts) {
      for (const [k, v] of Object.entries(snap.ownedCounts)) {
        const cid = Number(k);
        if (Number.isFinite(cid) && cid > 0 && Number(v) > 1) spares.add(cid);
      }
    }
    for (const d of snap.dashboard?.duplicates || []) {
      const cid = Number(d?.characterId);
      if (Number.isFinite(cid) && cid > 0 && Number(d?.spare || 0) > 0) spares.add(cid);
      if (Number.isFinite(cid) && d?.rarity && !rarityById.has(cid)) rarityById.set(cid, String(d.rarity).toUpperCase());
    }
    spareIdsByAcc.set(snap.account.id, Array.from(spares));
  }

  for (const snap of synced) {
    const others = synced.filter((o) => o.account.id !== snap.account.id);
    const protectedIds: number[] = [];
    for (const cid of spareIdsByAcc.get(snap.account.id) || []) {
      const rar = rarityById.get(cid);
      if (allowedSet && rar && !allowedSet.has(rar)) continue;
      if (others.some((o) => !ownedByAcc.get(o.account.id)!.has(cid))) {
        protectedIds.push(cid);
      }
    }
    protectedIds.sort((a, b) => a - b);
    result[snap.account.id] = protectedIds;
  }
  return result;
}

function estimateCardValue(card: CatalogCard, pricesById?: Record<number, number>): number {
  const explicit = Number(pricesById?.[card.id]);
  if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit);
  return RARITY_DEFAULT_PRICE[String(card.rarity || 'C').toUpperCase()] ?? 5;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Plans cross-account swaps and targeted collection-completing gifts from 100% untruncated `ownedCounts`.
 * - Prioritizes equivalent same-rarity 1-for-1 swaps first (0 ◆ gift quota consumed).
 * - Enforces a mandatory minimum 1 ◆ counter-offer on every gift (never 0) and respects the 3,000 ◆ / 48h cap.
 */
export function planCrossAccountAutoTrades(
  accounts: AccountSnapshot[],
  catalog: CatalogCard[],
  ledger: GiftLedgerEntry[] = [],
  opts: AutoTradePlanOptions = {}
): AutoTradePlanResult {
  const now = opts.now ?? Date.now();
  const safeLimit = Math.min(KYARA_GIFT_LIMIT_48H, Math.max(100, opts.safeGiftLimit48h ?? DEFAULT_SAFE_GIFT_LIMIT_48H));
  const minCounter = Math.max(MIN_GIFT_COUNTER_CHAKRA, opts.minCounterChakra ?? MIN_GIFT_COUNTER_CHAKRA);
  const allowGifts = opts.allowGifts !== false;
  const allowedRarities = new Set(
    Array.isArray(opts.rarities)
      ? opts.rarities.map((r) => String(r).toUpperCase())
      : ['M', 'L', 'E', 'R', 'U', 'C']
  );

  const synced = accounts.filter((a) => !a.needsLogin && (Array.isArray(a.ownedIds) ? a.ownedIds.length > 0 : false));
  if (synced.length < 2 || catalog.length === 0) {
    return {
      swaps: [],
      gifts: [],
      deferredByQuota: [],
      quotaUsed48h: computeRollingGiftUsage48h(ledger, undefined, now),
      quotaLimit48h: safeLimit
    };
  }

  const seriesTotals = new Map<string, number>();
  for (const c of catalog) {
    const s = String(c.series || 'Autre').trim() || 'Autre';
    seriesTotals.set(s, (seriesTotals.get(s) || 0) + 1);
  }

  const stateByAcc = synced.map((snap) => {
    const owned = new Set<number>(snap.ownedIds!.map(Number).filter(Number.isFinite));
    const spares = new Map<number, number>();
    if (snap.ownedCounts) {
      for (const [k, v] of Object.entries(snap.ownedCounts)) {
        const cid = Number(k);
        const qty = Number(v);
        if (Number.isFinite(cid) && cid > 0 && qty > 1) spares.set(cid, qty - 1);
      }
    }
    for (const d of snap.dashboard?.duplicates || []) {
      const cid = Number(d?.characterId);
      const sp = Number(d?.spare || 0);
      if (Number.isFinite(cid) && sp > 0) spares.set(cid, Math.max(spares.get(cid) || 0, sp));
    }
    const seriesOwned = new Map<string, number>();
    for (const c of catalog) {
      if (owned.has(c.id)) {
        const s = String(c.series || 'Autre').trim() || 'Autre';
        seriesOwned.set(s, (seriesOwned.get(s) || 0) + 1);
      }
    }
    const chakra = Number(snap.dashboard?.me?.chakra ?? 0);
    const userId = typeof snap.dashboard?.me?.id === 'string' ? snap.dashboard.me.id : undefined;
    return { id: snap.account.id, name: snap.account.name, userId, owned, spares, seriesOwned, chakra };
  });

  // 1. Equivalent 1-for-1 swaps (same rarity, mutually missing, 0 net gift quota)
  const priorityAccId = typeof opts.priorityAccountId === 'string' && opts.priorityAccountId.trim()
    ? opts.priorityAccountId.trim()
    : null;
  const swaps: PlannedSwapTrade[] = [];
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < stateByAcc.length; i++) {
    for (let j = i + 1; j < stateByAcc.length; j++) {
      pairs.push([i, j]);
    }
  }
  if (priorityAccId) {
    pairs.sort(([ia, ib], [ja, jb]) => {
      const touchA = stateByAcc[ia].id === priorityAccId || stateByAcc[ib].id === priorityAccId ? 1 : 0;
      const touchB = stateByAcc[ja].id === priorityAccId || stateByAcc[jb].id === priorityAccId ? 1 : 0;
      return touchB - touchA;
    });
  }
  const seenPairs = new Set<string>();

  for (const [i, j] of pairs) {
      const a = stateByAcc[i];
      const b = stateByAcc[j];
      if (seenPairs.has(pairKey(a.id, b.id))) continue;
      seenPairs.add(pairKey(a.id, b.id));

      for (const rarity of ['M', 'L', 'E', 'R', 'U', 'C']) {
        if (!allowedRarities.has(rarity)) continue;
        const aCanGive = catalog.filter((c) => c.rarity === rarity && (a.spares.get(c.id) || 0) > 0 && !b.owned.has(c.id));
        const bCanGive = catalog.filter((c) => c.rarity === rarity && (b.spares.get(c.id) || 0) > 0 && !a.owned.has(c.id));

        const count = Math.min(aCanGive.length, bCanGive.length);
        for (let k = 0; k < count; k++) {
          const ca = aCanGive[k];
          const cb = bCanGive[k];
          if ((a.spares.get(ca.id) || 0) <= 0 || (b.spares.get(cb.id) || 0) <= 0) continue;
          a.spares.set(ca.id, a.spares.get(ca.id)! - 1);
          b.spares.set(cb.id, b.spares.get(cb.id)! - 1);
          a.owned.add(cb.id);
          b.owned.add(ca.id);
          swaps.push({
            kind: 'swap',
            accountAId: a.id,
            accountAName: a.name,
            accountAUserId: a.userId,
            giveCardId: ca.id,
            giveCardName: ca.name,
            accountBId: b.id,
            accountBName: b.name,
            accountBUserId: b.userId,
            receiveCardId: cb.id,
            receiveCardName: cb.name,
            rarity,
            series: ca.series || 'Autre',
            estimatedValueA: estimateCardValue(ca, opts.pricesById),
            estimatedValueB: estimateCardValue(cb, opts.pricesById),
            counterChakra: 0,
            netGiftValue: 0
          });
        }
      }
  }

  // 2. Targeted one-way gifts to complete collections (always >= 1 Chakra counter-offer, <= 3000/48h cap)
  const rawGiftCandidates: Array<PlannedGiftTrade & { priority: number }> = [];
  if (allowGifts) {
    for (const receiver of stateByAcc) {
      for (const card of catalog) {
        if (!allowedRarities.has(String(card.rarity || 'C').toUpperCase())) continue;
        if (receiver.owned.has(card.id)) continue;
        const series = String(card.series || 'Autre').trim() || 'Autre';
        const totalInSeries = seriesTotals.get(series) || 1;
        const recOwnedInSeries = receiver.seriesOwned.get(series) || 0;
        const pctAfter = Math.round(((recOwnedInSeries + 1) / totalInSeries) * 1000) / 10;

        const donor = stateByAcc.find((d) => d.id !== receiver.id && (d.spares.get(card.id) || 0) > 0);
        if (!donor) continue;
        if (receiver.chakra < minCounter) continue;

        const estimatedValue = estimateCardValue(card, opts.pricesById);
        const netGiftValue = Math.max(0, estimatedValue - minCounter);
        const priorityBonus = priorityAccId && receiver.id === priorityAccId ? 5000 : 0;
        const priority = priorityBonus + pctAfter * 10 + (RARITY_RANK[card.rarity] || 1) * 5;

        rawGiftCandidates.push({
          kind: 'gift',
          fromAccountId: donor.id,
          fromAccountName: donor.name,
          fromUserId: donor.userId,
          toAccountId: receiver.id,
          toAccountName: receiver.name,
          toUserId: receiver.userId,
          cardId: card.id,
          cardName: card.name,
          rarity: card.rarity,
          series,
          estimatedValue,
          counterChakra: minCounter,
          netGiftValue,
          seriesCompletionAfter: pctAfter,
          priority
        });
      }
    }
  }

  rawGiftCandidates.sort((a, b) => b.priority - a.priority || a.netGiftValue - b.netGiftValue);

  const gifts: PlannedGiftTrade[] = [];
  const deferredByQuota: PlannedGiftTrade[] = [];
  const donorUsage = new Map<string, number>();

  for (const cand of rawGiftCandidates) {
    const donor = stateByAcc.find((d) => d.id === cand.fromAccountId)!;
    const receiver = stateByAcc.find((r) => r.id === cand.toAccountId)!;
    if ((donor.spares.get(cand.cardId) || 0) <= 0 || receiver.owned.has(cand.cardId)) continue;
    if (receiver.chakra < cand.counterChakra) continue;

    const baseUsed = donorUsage.get(donor.id) ?? computeRollingGiftUsage48h(ledger, donor.id, now);
    const { priority: _p, ...gift } = cand;

    if (baseUsed + cand.netGiftValue > safeLimit) {
      deferredByQuota.push(gift);
      continue;
    }

    donorUsage.set(donor.id, baseUsed + cand.netGiftValue);
    donor.spares.set(cand.cardId, donor.spares.get(cand.cardId)! - 1);
    receiver.owned.add(cand.cardId);
    receiver.chakra -= cand.counterChakra;
    gifts.push(gift);
  }

  return {
    swaps,
    gifts,
    deferredByQuota,
    quotaUsed48h: computeRollingGiftUsage48h(ledger, undefined, now) + gifts.reduce((s, g) => s + g.netGiftValue, 0),
    quotaLimit48h: safeLimit
  };
}
