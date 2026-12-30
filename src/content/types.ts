import { Rarity } from '../types/kyara';

export interface SiteAuth {
  token: string | null;
  deviceId: string;
  pass: string | null;
}

export interface KyaraApiOptions {
  method?: string;
  body?: any;
  withPass?: boolean;
  extraHeaders?: Record<string, string>;
  auth?: boolean;
  /** High-priority writes (listings, boosters) jump ahead of bulk writes such as mass recycling. */
  priority?: 'high' | 'normal';
  /** Recheck a pending action after the shared write queue and before every retry. */
  canWrite?: () => boolean;
  /** Require a direct read for the final safety check before a speculative purchase. */
  bypassSharedMarketCache?: boolean;
  /** Skip a desktop cache entry when the server advertises fresher data. */
  acceptCachedResponse?: (data: unknown) => boolean;
}

export interface CatalogItem {
  id: number;
  name: string;
  series: string;
  rarity: Rarity;
  rank?: number;
  image?: string;
}

export interface PriceInfo {
  median24h?: number | null;
  median7d: number | null;
  median30d: number | null;
  sales7d: number | null;
  sales30d: number | null;
  lastPrice?: number | null;
  lowestFixed?: number | null;
  source?: string;
  at: number;
  _marketPriceAt?: number;
  _fpAt?: number;
}

export interface RuntimeCache {
  catalogById: Map<number, CatalogItem> | null;
  catalogAt: number;
  catalogSizeHint?: number;
  packPools: Record<string, number[]>;
  packPoolsAt: number;
  collectionPrices: Map<number, PriceInfo>;
  ownedIds?: Set<number>;
  rarityAvgPrices: Record<string, number>;
  recycleMap: Record<string, number>;
}

export interface CumulativeStats {
  chakraFromSales: number;
  chakraFromRecycle: number;
  cardsSold: number;
  cardsRecycled: number;
  boostersOpenedCount: number;
  newCardsPulledCount: number;
  mythicsPulledCount: number;
  legendariesPulledCount: number;
  startedAt: number;
}

export interface ActiveListingInfo {
  characterId: number;
  name: string;
  price: number;
  endsAt: string | null;
  createdAt: string | null;
}

export interface PullEventDetail {
  at: number;
  detail: any;
  pullId?: string;
  packId?: string;
  consumed?: boolean;
}
