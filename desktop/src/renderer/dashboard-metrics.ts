import type { AccountSnapshot } from '../shared/types';
import { resolveListingLimit } from '../../../src/lib/analytics/limits';

export const MYTHIC_PITY_CAP = 250;

const avatarColors = ['#864a44', '#415c85', '#27695b', '#70517f'];

export function accountAvatarColor(label: string): string {
  let sum = 0;
  for (let i = 0; i < label.length; i++) sum += label.charCodeAt(i);
  return avatarColors[sum % avatarColors.length];
}

/** Normalizes relative Kyara asset paths (/uploads/...) to absolute HTTPS URLs. */
export function normalizeKyaraAssetUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('/')) return `https://kyara.games${trimmed}`;
  return null;
}

export type PityHeat = 'calm' | 'warm' | 'hot';

export interface AccountMetrics {
  synced: boolean;
  pseudo: string | null;
  avatar: string | null;
  renaissanceCount: number;
  chakra: number;
  chakraHeld: number;
  freePacks: number;
  freePacksMax: number;
  bonusPacks: number;
  goldenIn: number | null;
  isGoldenReady: boolean;
  nextFreeAt: number | null;
  nextFreeLabel: string | null;
  pity: number;
  pityRemaining: number;
  pityPct: number;
  isPityNear: boolean;
  pityHeat: PityHeat;
  listingsUsed: number;
  listingsMax: number;
  sellableCount: number;
  sellableNetTotal: number;
  recyclableCount: number;
  recyclableChakraTotal: number;
  dealsCount: number;
  uniqueOwned: number;
  catalogSize: number;
  completionPct: number;
  renaissancePct: number;
  boostersOpened: number;
  chakraGenerated: number;
  cardsSold: number;
  cardsRecycled: number;
  ticketsBalance: number;
  ticketsToday: number;
  ticketsDayCap: number;
  ticketsWeek: number;
  ticketsWeekCap: number;
  claimableMissions: number;
  updatedAt: number | null;
}

export interface AggregatedMetrics {
  syncedCount: number;
  totalChakra: number;
  totalChakraHeld: number;
  totalGenerated: number;
  totalSold: number;
  totalRecycled: number;
  totalFreePacks: number;
  totalFreeMax: number;
  totalBonusPacks: number;
  goldenReadyAccounts: number;
  maxPity: number;
  maxPityPct: number;
  maxPityRemaining: number;
  closestPityAccountName: string | null;
  pityNearAccounts: number;
  totalListingsUsed: number;
  totalListingsMax: number;
  totalSellableCount: number;
  totalSellableNet: number;
  totalDealsCount: number;
  totalTickets: number;
  totalTicketsToday: number;
  totalTicketsDayCap: number;
  totalClaimableMissions: number;
}

export function formatNextPackCountdown(nextFreeAt: unknown, now = Date.now()): string | null {
  if (!nextFreeAt) return null;
  const ts = typeof nextFreeAt === 'number' ? nextFreeAt : Date.parse(String(nextFreeAt));
  if (!Number.isFinite(ts)) return null;
  const diffMs = ts - now;
  if (diffMs <= 0) return 'Prêt';
  const mins = Math.ceil(diffMs / 60_000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export function extractAccountMetrics(snap: AccountSnapshot, now = Date.now()): AccountMetrics {
  const d = snap.dashboard;
  const me = d?.me;
  const synced = Boolean(d?.authenticated && me);
  const stats = snap.cumulativeStats || d?.cumulativeStats || {};
  const col = d?.collectionStats || {};
  const arcade = d?.arcade || {};

  const freePacks = Number(me?.freePacks ?? me?.freeBoosters ?? 0);
  const freePacksMax = Math.max(1, Number(me?.freePacksMax ?? 10));
  const bonusPacks = Math.max(0, Number(me?.bonusPacks ?? 0));
  const rawGolden = me?.goldenIn ?? me?.goldenCounter;
  const goldenIn = rawGolden !== null && rawGolden !== undefined && Number.isFinite(Number(rawGolden))
    ? Math.max(0, Number(rawGolden))
    : null;

  const pity = Math.max(0, Number(me?.pity ?? 0));
  const pityPct = Math.min(100, Math.max(0, Math.round((pity / MYTHIC_PITY_CAP) * 100)));
  const pityHeat: PityHeat = pity >= 240 ? 'hot' : pity >= 200 ? 'warm' : 'calm';
  const rawNextFree = me?.nextFreeAt;
  const parsedNextFree =
    typeof rawNextFree === 'number'
      ? rawNextFree
      : rawNextFree
        ? Date.parse(String(rawNextFree))
        : NaN;
  const nextFreeAt = synced && Number.isFinite(parsedNextFree) ? parsedNextFree : null;
  const listingsMax = resolveListingLimit(snap.settings, me);

  return {
    synced,
    pseudo: me?.pseudo || me?.username || null,
    avatar: normalizeKyaraAssetUrl(me?.avatar || me?.avatarUrl || me?.discord?.avatar),
    renaissanceCount: Number(me?.renaissanceCount ?? me?.renaissance ?? 0),
    chakra: Number(me?.chakra ?? 0),
    chakraHeld: Number(me?.chakraHeld ?? 0),
    freePacks,
    freePacksMax,
    bonusPacks,
    goldenIn,
    isGoldenReady: goldenIn !== null && goldenIn <= 1,
    nextFreeAt,
    nextFreeLabel: synced ? formatNextPackCountdown(me?.nextFreeAt, now) : null,
    pity,
    pityRemaining: Math.max(0, MYTHIC_PITY_CAP - pity),
    pityPct,
    isPityNear: pity >= 240,
    pityHeat,
    listingsUsed: Array.isArray(d?.activeListings) ? d.activeListings.length : 0,
    listingsMax,
    sellableCount: Number(col.sellableDuplicatesCount ?? 0),
    sellableNetTotal: Number(col.sellableNetTotal ?? 0),
    recyclableCount: Number(col.recyclableDuplicatesCount ?? 0),
    recyclableChakraTotal: Number(col.recyclableChakraTotal ?? 0),
    dealsCount: Array.isArray(d?.deals) ? d.deals.length : 0,
    uniqueOwned: Number(col.uniqueOwned ?? 0),
    catalogSize: Number(col.catalogSize ?? 0),
    completionPct: Number(col.completionPct ?? 0),
    renaissancePct: Number(d?.renaissance?.overallPct ?? 0),
    boostersOpened: Number(stats.boostersOpenedCount ?? me?.boostersOpened ?? 0),
    chakraGenerated: Number(stats.chakraFromSales || 0) + Number(stats.chakraFromRecycle || 0),
    cardsSold: Number(stats.cardsSold ?? 0),
    cardsRecycled: Number(stats.cardsRecycled ?? 0),
    ticketsBalance: Number(arcade.balance ?? 0),
    ticketsToday: Number(arcade.today ?? 0),
    ticketsDayCap: Number(arcade.dayCap ?? 60),
    ticketsWeek: Number(arcade.week ?? 0),
    ticketsWeekCap: Number(arcade.weekCap ?? 300),
    claimableMissions: Number(d?.claimableMissions ?? 0),
    updatedAt: Number(d?.updatedAt || 0) || null
  };
}

export function aggregateMetrics(accounts: AccountSnapshot[], now = Date.now()): AggregatedMetrics {
  const res: AggregatedMetrics = {
    syncedCount: 0,
    totalChakra: 0,
    totalChakraHeld: 0,
    totalGenerated: 0,
    totalSold: 0,
    totalRecycled: 0,
    totalFreePacks: 0,
    totalFreeMax: 0,
    totalBonusPacks: 0,
    goldenReadyAccounts: 0,
    maxPity: 0,
    maxPityPct: 0,
    maxPityRemaining: MYTHIC_PITY_CAP,
    closestPityAccountName: null,
    pityNearAccounts: 0,
    totalListingsUsed: 0,
    totalListingsMax: 0,
    totalSellableCount: 0,
    totalSellableNet: 0,
    totalDealsCount: 0,
    totalTickets: 0,
    totalTicketsToday: 0,
    totalTicketsDayCap: 0,
    totalClaimableMissions: 0
  };

  for (const snap of accounts) {
    const m = extractAccountMetrics(snap, now);
    if (m.synced) {
      res.syncedCount += 1;
      res.totalFreePacks += m.freePacks;
      res.totalFreeMax += m.freePacksMax;
      res.totalBonusPacks += m.bonusPacks;
      if (m.isGoldenReady) res.goldenReadyAccounts += 1;
      if (m.isPityNear) res.pityNearAccounts += 1;
      if (res.closestPityAccountName === null || m.pity > res.maxPity) {
        res.maxPity = m.pity;
        res.maxPityPct = m.pityPct;
        res.maxPityRemaining = m.pityRemaining;
        res.closestPityAccountName = snap.account.name;
      }
    }
    res.totalChakra += m.chakra;
    res.totalChakraHeld += m.chakraHeld;
    res.totalGenerated += m.chakraGenerated;
    res.totalSold += m.cardsSold;
    res.totalRecycled += m.cardsRecycled;
    res.totalListingsUsed += m.listingsUsed;
    res.totalListingsMax += m.listingsMax;
    res.totalSellableCount += m.sellableCount;
    res.totalSellableNet += m.sellableNetTotal;
    res.totalDealsCount += m.dealsCount;
    res.totalTickets += m.ticketsBalance;
    res.totalTicketsToday += m.ticketsToday;
    res.totalTicketsDayCap += m.ticketsDayCap;
    res.totalClaimableMissions += m.claimableMissions;
  }

  return res;
}
