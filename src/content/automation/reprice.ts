import { kyaraApi } from '../api';
import { state } from '../state';
import { appendJournal } from '../journal';
import { mapLimit } from '../../lib/concurrency';
import { computeLiveMarketDepth } from '../../lib/analytics/market-depth';
import { DEFAULT_RECYCLE_VALUES, RARITY_PRICE_FLOORS } from '../../lib/analytics/constants';
import { nextRepriceCeiling, resolveSellProfile } from '../../lib/analytics/sell-profile';
import type { CardLedger } from '../safety';
import type { Rarity } from '../../types/kyara';
import { isRarityAllowedForAutoSell } from '../../types/settings';

const HINTS_KEY = 'kmRepriceHints';
const MANAGED_LISTINGS_KEY = 'kmManagedListings';
export const HINT_TTL_MS = 24 * 3600 * 1000;

/** After a listing stalls, the next listing of that card must start below this price. */
export interface RepriceHint {
  ceiling: number;
  steps: number;
  at: number;
  evictedUntil?: number;
}

export async function loadRepriceHints(now = Date.now()): Promise<Map<number, RepriceHint>> {
  const stored = (await chrome.storage.local.get(HINTS_KEY)) as Record<string, Record<string, RepriceHint> | undefined>;
  const hints = new Map<number, RepriceHint>();
  for (const [id, hint] of Object.entries(stored[HINTS_KEY] || {})) {
    if (hint && now - Number(hint.at) < HINT_TTL_MS && Number(hint.ceiling) > 0) hints.set(Number(id), hint);
  }
  return hints;
}

export async function saveRepriceHints(hints: Map<number, RepriceHint>): Promise<void> {
  await chrome.storage.local.set({ [HINTS_KEY]: Object.fromEntries(hints) });
}

/** Called when a sale is confirmed: the market accepted our price, so stop stepping it down. */
export async function clearRepriceHint(characterId: number): Promise<void> {
  const hints = await loadRepriceHints();
  if (hints.delete(Number(characterId))) await saveRepriceHints(hints);
}

async function loadManagedListings(now: number): Promise<Map<string, number>> {
  const stored = await chrome.storage.local.get(MANAGED_LISTINGS_KEY);
  const listings = new Map<string, number>();
  for (const [id, expiresAt] of Object.entries(stored[MANAGED_LISTINGS_KEY] || {})) {
    if (typeof expiresAt === 'number' && expiresAt > now) listings.set(id, expiresAt);
  }
  return listings;
}

/** Only a successful Auto-Sell response with a server listing ID authorizes repricing. */
export async function rememberManagedListing(id: string, durationHours: number): Promise<void> {
  await navigator.locks.request('kyara-manager-managed-listings', async () => {
    const now = Date.now();
    const listings = await loadManagedListings(now);
    listings.set(id, now + durationHours * 3600000);
    await chrome.storage.local.set({ [MANAGED_LISTINGS_KEY]: Object.fromEntries(listings) });
  });
}

const listingCharacterId = (listing: any): number => Number(listing?.character?.id ?? listing?.characterId);

function resolveListingProfile(
  dup: any,
  listing: any,
  settings: RetireInput['settings']
): ReturnType<typeof resolveSellProfile> {
  const refPrice = dup?.referenceMedian ?? (Number(listing?.price) || null);
  return resolveSellProfile(settings, refPrice);
}

function resolveListingFloor(
  dup: any,
  rarity: string | undefined,
  profile: ReturnType<typeof resolveSellProfile>
): number {
  if (!dup?.sellProfile || dup.sellProfile.tier === profile.tier) {
    return Number(dup?.prices?.minSafe) || 0;
  }
  const refMedian = Number(dup?.referenceMedian) > 0 ? Number(dup.referenceMedian) : 0;
  const medianFloorPct = Math.max(30, Math.min(100, profile.medianFloorPct));
  const baseFloor = refMedian ? Math.ceil((refMedian * medianFloorPct) / 100) : 0;
  const key = (rarity || dup?.rarity || 'C') as keyof typeof DEFAULT_RECYCLE_VALUES;
  const recycleVal = Number(dup?.recycleValue) || DEFAULT_RECYCLE_VALUES[key] || 1;
  const rarityFloor = RARITY_PRICE_FLOORS[key] ?? 3;
  return Math.max(recycleVal + 1, rarityFloor, baseFloor);
}

interface RetireInput {
  book: CardLedger;
  duplicates: any[];
  hints: Map<number, RepriceHint>;
  settings: typeof state.currentSettings;
  protectedFromSale?: ReadonlySet<number>;
}

/**
 * Rotates only listings created by Auto-Sell and records a price ceiling or eviction cooldown.
 * Patient listings may yield a slot after their wait when another duplicate needs it.
 */
export async function retireStaleListings({ book, duplicates, hints, settings, protectedFromSale }: RetireInput) {
  const chars = new Set<number>();
  if (Number(settings.autoSellExpireHours ?? 12) <= 0 || !book.listings.length) return { cancelled: 0, chars };

  const now = Date.now();
  const managedListings = await loadManagedListings(now);
  if (!book.listings.some((listing) => managedListings.has(String(listing.id)))) return { cancelled: 0, chars };

  const { kmPinnedCards = [] } = await chrome.storage.local.get('kmPinnedCards');
  const pinned = new Set<number>((Array.isArray(kmPinnedCards) ? kmPinnedCards : []).map(Number));
  const recycleRarities: string[] = Array.isArray(settings.autoRecycleRarities) ? settings.autoRecycleRarities : ['C', 'U'];
  const dupById = new Map<number, any>(duplicates.map((d) => [Number(d.characterId), d]));
  const listedIds = new Set<number>(book.listings.map((l) => listingCharacterId(l)).filter(Boolean));

  const maxSlots = Math.max(1, Math.min(10, Number(settings.autoSellMaxListings ?? 10)));
  const waiting = duplicates.filter((d: any) => {
    const id = Number(d.characterId);
    return !listedIds.has(id) &&
      !protectedFromSale?.has(id) &&
      !pinned.has(id) &&
      Boolean(d.canAutoSell) &&
      Number(d.spare) > 0 &&
      !((hints.get(id)?.evictedUntil || 0) > now);
  });
  const patientDemand = book.listings.length === maxSlots
    ? new Set(waiting
        .filter((d: any) => isRarityAllowedForAutoSell(d.rarity as Rarity, settings) && book.get(Number(d.characterId)).spare > 0)
        .map((d: any) => Number(d.characterId))).size
    : 0;

  const eligible: Array<{
    listing: any;
    characterId: number;
    rarity: string | undefined;
    dup: any;
    profile: ReturnType<typeof resolveSellProfile>;
    ageMinutes: number;
  }> = [];

  for (const listing of book.listings) {
    if (listing.status !== 'active' || !managedListings.has(String(listing.id))) continue;
    const characterId = listingCharacterId(listing);
    const rarity = listing.character?.rarity || listing.rarity || dupById.get(characterId)?.rarity;
    const createdMs = Date.parse(listing.createdAt || '');
    if (!Number.isFinite(createdMs) || pinned.has(characterId)) continue;
    if (rarity && !isRarityAllowedForAutoSell(rarity as Rarity, settings)) continue;

    const dup = dupById.get(characterId);
    const profile = resolveListingProfile(dup, listing, settings);
    const ageMinutes = (now - createdMs) / 60000;
    if (profile.tier === 'patient') {
      if (patientDemand <= 0 || profile.staleMinutes === 0 || ageMinutes < profile.staleMinutes) continue;
    } else if (ageMinutes < Math.min(15, profile.staleMinutes)) {
      continue;
    }

    eligible.push({ listing, characterId, rarity, dup, profile, ageMinutes });
  }

  if (!eligible.length) return { cancelled: 0, chars };

  // Fetch live lowest fixed listing price in parallel only for eligible listings (1 GET each).
  const liveLowestResults = await mapLimit(eligible, 5, async ({ characterId, profile }) => {
    if (profile.tier === 'patient') return null;
    const listings = await kyaraApi(
      `/market/listings?characterId=${characterId}&type=fixed&sort=price_asc&pageSize=20`,
      { auth: true }
    ).catch(() => null);
    return computeLiveMarketDepth(listings?.items).lowestFixed;
  });

  const staleItems: Array<{
    listing: any;
    liveLowest: number | null;
    isEvicted: boolean;
    profile: ReturnType<typeof resolveSellProfile>;
  }> = [];

  eligible.forEach(({ listing, rarity, dup, profile, ageMinutes }, idx) => {
    if (profile.tier === 'patient') return;
    const res = liveLowestResults[idx];
    const liveLowest = res && res.status === 'fulfilled' ? res.value : null;

    // Check triggers:
    // a) Undercut detected: ageMinutes >= 15 AND liveLowest !== null && liveLowest < Number(listing.price)
    // b) Stale timer reached: ageMinutes >= profile.staleMinutes (20m fast, 45m normal)
    const isUndercut = ageMinutes >= 15 && liveLowest !== null && liveLowest < Number(listing.price);
    const isStale = ageMinutes >= profile.staleMinutes;
    if (!isUndercut && !isStale) return;

    const canRecycle = profile.recycleStale && settings.autoRecycleEnabled && Boolean(rarity && recycleRarities.includes(rarity));
    const floor = resolveListingFloor(dup, rarity, profile);
    let isEvicted = false;

    // Eliminate the Floor Deadlock
    if (floor > 0 && Number(listing.price) <= floor) {
      if (canRecycle) {
        // Cancel it so auto-sell recycles it immediately
      } else if (ageMinutes >= profile.staleMinutes * 2) {
        // Stalled at floor for 2x stale window: free the slot if slots are full or other cards wait in inventory
        if (book.listings.length >= maxSlots || waiting.length > 0) {
          isEvicted = true;
        } else {
          return;
        }
      } else {
        // Within 2x window at floor with no recycle: keep listing
        return;
      }
    }

    staleItems.push({ listing, liveLowest, isEvicted, profile });
  });

  const evictions = staleItems.filter((item) => item.isEvicted).length;
  const patientSlotsNeeded = Math.max(0, patientDemand - evictions);
  const patients = eligible
    .filter(({ profile }) => profile.tier === 'patient')
    .sort((a, b) => b.ageMinutes - a.ageMinutes)
    .slice(0, patientSlotsNeeded);
  for (const { listing, profile } of patients) {
    staleItems.push({ listing, liveLowest: null, isEvicted: true, profile });
  }

  if (!staleItems.length) return { cancelled: 0, chars };
  if (settings.dryRun) {
    for (const item of staleItems) {
      await appendJournal(
        'sell',
        `[SIMULATION] Réévaluerait l'annonce stagnante : ${item.listing.name || item.listing.character?.name || listingCharacterId(item.listing)}${item.isEvicted ? ' (éviction temporaire)' : ''}`
      );
    }
    return { cancelled: 0, chars };
  }

  const results = await mapLimit(staleItems, 3, async (item) => {
    await kyaraApi(`/market/listings/${encodeURIComponent(item.listing.id)}/cancel`, { method: 'POST', priority: 'high' });
    return item;
  });

  let cancelled = 0;
  const failures: string[] = [];
  results.forEach((result) => {
    if (result.status === 'rejected') {
      failures.push(String(result.reason?.message || result.reason));
      return;
    }
    const { listing, liveLowest, isEvicted, profile } = result.value;
    const characterId = listingCharacterId(listing);
    book.listingCancelled(listing.id);
    state.previousActiveListings.delete(String(listing.id));

    let ceiling = nextRepriceCeiling(Number(listing.price), profile.repriceDiscountPct);
    if (liveLowest !== null && liveLowest < Number(listing.price)) {
      ceiling = Math.min(ceiling, Math.max(1, liveLowest - 1));
    }

    const hintEntry: RepriceHint = {
      ceiling,
      steps: (hints.get(characterId)?.steps || 0) + 1,
      at: now
    };
    if (isEvicted) {
      hintEntry.evictedUntil = now + 2 * 3600 * 1000;
    } else {
      chars.add(characterId);
    }
    hints.set(characterId, hintEntry);
    cancelled += 1;
  });

  if (cancelled) {
    await saveRepriceHints(hints);
    await appendJournal(
      'info',
      `${cancelled} annonce(s) auto retirée(s) · ${chars.size} à réévaluer pour une remise en vente.`
    );
  }
  if (failures.length) await appendJournal('warn', `Retrait impossible (${failures.length}) : ${failures[0]}`);
  return { cancelled, chars };
}
