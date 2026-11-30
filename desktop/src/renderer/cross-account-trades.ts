import type { AccountSnapshot } from '../shared/types';

export interface TradeCardRef {
  characterId: number;
  name: string;
  rarity: string;
  medianPrice: number;
  spare: number;
}

export interface CrossAccountNeed {
  fromAccountId: string;
  fromAccountName: string;
  toAccountId: string;
  toAccountName: string;
  card: TradeCardRef;
}

export interface CrossAccountSwap {
  accountAId: string;
  accountAName: string;
  cardFromA: TradeCardRef;
  accountBId: string;
  accountBName: string;
  cardFromB: TradeCardRef;
  rarity: string;
  priceDelta: number;
}

export interface CrossAccountTradeReport {
  swaps: CrossAccountSwap[];
  needs: CrossAccountNeed[];
  syncedAccountsCount: number;
}

const RARITY_ORDER: Record<string, number> = { M: 6, L: 5, E: 4, R: 3, U: 2, C: 1 };

function buildOwnedSet(snap: AccountSnapshot): Set<number> {
  const owned = new Set<number>();
  for (const id of snap.ownedIds || []) {
    if (Number.isFinite(Number(id)) && Number(id) > 0) owned.add(Number(id));
  }
  const dups = Array.isArray(snap.dashboard?.duplicates) ? snap.dashboard!.duplicates : [];
  for (const d of dups) {
    const cid = Number(d?.characterId);
    if (Number.isFinite(cid) && cid > 0 && Number(d?.owned ?? 1) > 0) owned.add(cid);
  }
  const listings = Array.isArray(snap.dashboard?.activeListings) ? snap.dashboard!.activeListings : [];
  for (const l of listings) {
    const cid = Number(l?.characterId);
    if (Number.isFinite(cid) && cid > 0) owned.add(cid);
  }
  return owned;
}

function buildSpareMap(snap: AccountSnapshot): Map<number, TradeCardRef> {
  const spares = new Map<number, TradeCardRef>();
  const pinned = new Set<number>((snap.pinnedCards || []).map(Number));
  const dups = Array.isArray(snap.dashboard?.duplicates) ? snap.dashboard!.duplicates : [];
  for (const d of dups) {
    const cid = Number(d?.characterId);
    const spare = Math.max(0, Math.floor(Number(d?.spare) || 0));
    if (!Number.isFinite(cid) || cid <= 0 || spare <= 0) continue;
    if (d?.pinned || pinned.has(cid)) continue;
    const median = Number(d?.referenceMedian ?? d?.prices?.median ?? d?.prices?.recommended ?? 0);
    spares.set(cid, {
      characterId: cid,
      name: String(d?.name || `Carte #${cid}`),
      rarity: String(d?.rarity || 'C').toUpperCase(),
      medianPrice: Number.isFinite(median) && median > 0 ? Math.round(median) : 0,
      spare
    });
  }
  return spares;
}

/** Matches spare duplicates across synced local accounts to detect direct needs and mutual 1-for-1 swaps. */
export function computeCrossAccountTrades(accounts: AccountSnapshot[]): CrossAccountTradeReport {
  const synced = accounts.filter((a) => Boolean(a.dashboard) && ((a.ownedIds?.length || 0) > 0 || (a.dashboard?.duplicates?.length || 0) > 0));
  if (synced.length < 2) {
    return { swaps: [], needs: [], syncedAccountsCount: synced.length };
  }

  const ownedByAcc = new Map<string, Set<number>>();
  const sparesByAcc = new Map<string, Map<number, TradeCardRef>>();
  for (const s of synced) {
    ownedByAcc.set(s.account.id, buildOwnedSet(s));
    sparesByAcc.set(s.account.id, buildSpareMap(s));
  }

  const needs: CrossAccountNeed[] = [];
  for (const giver of synced) {
    const giverSpares = sparesByAcc.get(giver.account.id)!;
    for (const receiver of synced) {
      if (giver.account.id === receiver.account.id) continue;
      const receiverOwned = ownedByAcc.get(receiver.account.id)!;
      for (const card of giverSpares.values()) {
        if (!receiverOwned.has(card.characterId)) {
          needs.push({
            fromAccountId: giver.account.id,
            fromAccountName: giver.account.name,
            toAccountId: receiver.account.id,
            toAccountName: receiver.account.name,
            card
          });
        }
      }
    }
  }

  needs.sort(
    (a, b) =>
      (RARITY_ORDER[b.card.rarity] || 0) - (RARITY_ORDER[a.card.rarity] || 0) ||
      b.card.medianPrice - a.card.medianPrice
  );

  // Pair opposite-direction same-rarity needs into concrete 1-for-1 fair swaps without double-spending spare copies
  const remaining = new Map<string, number>();
  for (const [accId, map] of sparesByAcc.entries()) {
    for (const [cid, c] of map.entries()) {
      remaining.set(`${accId}:${cid}`, c.spare);
    }
  }

  const swaps: CrossAccountSwap[] = [];
  for (let i = 0; i < synced.length; i += 1) {
    for (let j = i + 1; j < synced.length; j += 1) {
      const accA = synced[i];
      const accB = synced[j];
      const aToB = needs.filter((n) => n.fromAccountId === accA.account.id && n.toAccountId === accB.account.id);
      const bToA = needs.filter((n) => n.fromAccountId === accB.account.id && n.toAccountId === accA.account.id);

      for (const needA of aToB) {
        const keyA = `${accA.account.id}:${needA.card.characterId}`;
        if ((remaining.get(keyA) || 0) <= 0) continue;
        const candidatesB = bToA
          .filter((nb) => nb.card.rarity === needA.card.rarity && (remaining.get(`${accB.account.id}:${nb.card.characterId}`) || 0) > 0)
          .sort(
            (x, y) =>
              Math.abs(x.card.medianPrice - needA.card.medianPrice) -
              Math.abs(y.card.medianPrice - needA.card.medianPrice)
          );
        const matchB = candidatesB[0];
        if (!matchB) continue;

        remaining.set(keyA, (remaining.get(keyA) || 1) - 1);
        const keyB = `${accB.account.id}:${matchB.card.characterId}`;
        remaining.set(keyB, (remaining.get(keyB) || 1) - 1);

        swaps.push({
          accountAId: accA.account.id,
          accountAName: accA.account.name,
          cardFromA: needA.card,
          accountBId: accB.account.id,
          accountBName: accB.account.name,
          cardFromB: matchB.card,
          rarity: needA.card.rarity,
          priceDelta: matchB.card.medianPrice - needA.card.medianPrice
        });
      }
    }
  }

  swaps.sort(
    (a, b) =>
      (RARITY_ORDER[b.rarity] || 0) - (RARITY_ORDER[a.rarity] || 0) ||
      Math.abs(a.priceDelta) - Math.abs(b.priceDelta)
  );

  return { swaps, needs, syncedAccountsCount: synced.length };
}
