import type { AccountSnapshot, CatalogCard } from '../shared/types';

export interface CardOwnerInfo {
  accountId: string;
  accountName: string;
  spare: number;
}

export interface AggregatedCollectionCard {
  id: number;
  name: string;
  rarity: string;
  image?: string;
  isOwnedCombined: boolean;
  ownedBy: CardOwnerInfo[];
}

export interface AggregatedCollection {
  series: string;
  total: number;
  combinedOwned: number;
  primaryOwned: number;
  addedByOtherAccounts: number;
  completionPct: number;
  isComplete: boolean;
  cards: AggregatedCollectionCard[];
}

export interface MultiAccountCollectionsSummary {
  totalSeries: number;
  completedSeriesCount: number;
  nearCompleteSeriesCount: number;
  totalCards: number;
  combinedUniqueCards: number;
  primaryUniqueCards: number;
  bonusFromOtherAccounts: number;
}

export interface MultiAccountCollectionsReport {
  summary: MultiAccountCollectionsSummary;
  collections: AggregatedCollection[];
}

const RARITY_ORDER: Record<string, number> = { M: 6, L: 5, E: 4, R: 3, U: 2, C: 1 };

/**
 * Computes a combined multi-account collection preview from the cached Kyara catalog and per-account owned card IDs.
 */
export function buildMultiAccountCollections(
  catalog: CatalogCard[],
  accounts: AccountSnapshot[],
  includedAccountIds: string[],
  primaryAccountId?: string | null
): MultiAccountCollectionsReport {
  if (!Array.isArray(catalog) || catalog.length === 0) {
    return {
      summary: {
        totalSeries: 0,
        completedSeriesCount: 0,
        nearCompleteSeriesCount: 0,
        totalCards: 0,
        combinedUniqueCards: 0,
        primaryUniqueCards: 0,
        bonusFromOtherAccounts: 0
      },
      collections: []
    };
  }

  const includedSet = new Set(includedAccountIds);
  const activeAccounts = accounts.filter((a) => includedSet.has(a.account.id));
  const resolvedPrimaryId =
    primaryAccountId && includedSet.has(primaryAccountId)
      ? primaryAccountId
      : activeAccounts[0]?.account.id ?? null;

  const accountMaps = activeAccounts.map((snap) => {
    const owned = new Set<number>(
      Array.isArray(snap.ownedIds) ? snap.ownedIds.map(Number).filter(Number.isFinite) : []
    );
    const spares = new Map<number, number>();
    if (snap.ownedCounts && typeof snap.ownedCounts === 'object') {
      for (const [rawId, rawQty] of Object.entries(snap.ownedCounts)) {
        const cid = Number(rawId);
        const qty = Number(rawQty);
        if (Number.isFinite(cid) && cid > 0 && qty > 1) {
          spares.set(cid, qty - 1);
        }
      }
    }
    const dupes = Array.isArray(snap.dashboard?.duplicates) ? snap.dashboard.duplicates : [];
    for (const d of dupes) {
      const cid = Number(d?.characterId);
      const spare = Number(d?.spare || 0);
      if (Number.isFinite(cid) && spare > 0) {
        spares.set(cid, Math.max(spares.get(cid) || 0, spare));
      }
    }
    return { id: snap.account.id, name: snap.account.name, owned, spares };
  });

  const groups = new Map<string, {
    series: string;
    primaryOwned: number;
    combinedOwned: number;
    cards: AggregatedCollectionCard[];
  }>();

  let totalCards = 0;
  let combinedUniqueCards = 0;
  let primaryUniqueCards = 0;

  for (const card of catalog) {
    const cid = Number(card?.id);
    if (!Number.isFinite(cid) || cid <= 0) continue;

    const series = String(card.series || 'Autre').trim() || 'Autre';
    const rarity = String(card.rarity || 'C').toUpperCase();

    const ownedBy: CardOwnerInfo[] = [];
    let ownedByPrimary = false;

    for (const acc of accountMaps) {
      if (!acc.owned.has(cid)) continue;
      if (acc.id === resolvedPrimaryId) ownedByPrimary = true;
      ownedBy.push({
        accountId: acc.id,
        accountName: acc.name,
        spare: acc.spares.get(cid) || 0
      });
    }

    const isOwnedCombined = ownedBy.length > 0;
    totalCards += 1;
    if (isOwnedCombined) combinedUniqueCards += 1;
    if (ownedByPrimary) primaryUniqueCards += 1;

    let grp = groups.get(series);
    if (!grp) {
      grp = { series, primaryOwned: 0, combinedOwned: 0, cards: [] };
      groups.set(series, grp);
    }
    if (ownedByPrimary) grp.primaryOwned += 1;
    if (isOwnedCombined) grp.combinedOwned += 1;
    grp.cards.push({
      id: cid,
      name: String(card.name || `Carte #${cid}`),
      rarity,
      image: typeof card.image === 'string' && card.image ? card.image : undefined,
      isOwnedCombined,
      ownedBy
    });
  }

  const collections: AggregatedCollection[] = [];
  let completedSeriesCount = 0;
  let nearCompleteSeriesCount = 0;

  for (const grp of groups.values()) {
    const total = grp.cards.length;
    if (total === 0) continue;
    grp.cards.sort(
      (a, b) =>
        (RARITY_ORDER[b.rarity] || 0) - (RARITY_ORDER[a.rarity] || 0) ||
        a.name.localeCompare(b.name, 'fr')
    );

    const completionPct = Math.round((grp.combinedOwned / total) * 1000) / 10;
    const isComplete = grp.combinedOwned === total;
    const addedByOtherAccounts = Math.max(0, grp.combinedOwned - grp.primaryOwned);
    if (isComplete) completedSeriesCount += 1;
    else if (completionPct >= 80) nearCompleteSeriesCount += 1;

    collections.push({
      series: grp.series,
      total,
      combinedOwned: grp.combinedOwned,
      primaryOwned: grp.primaryOwned,
      addedByOtherAccounts,
      completionPct,
      isComplete,
      cards: grp.cards
    });
  }

  collections.sort((a, b) => {
    if (a.isComplete !== b.isComplete) return a.isComplete ? -1 : 1;
    return b.completionPct - a.completionPct || b.total - a.total || a.series.localeCompare(b.series, 'fr');
  });

  return {
    summary: {
      totalSeries: collections.length,
      completedSeriesCount,
      nearCompleteSeriesCount,
      totalCards,
      combinedUniqueCards,
      primaryUniqueCards,
      bonusFromOtherAccounts: Math.max(0, combinedUniqueCards - primaryUniqueCards)
    },
    collections
  };
}
