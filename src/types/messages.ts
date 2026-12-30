import type { DashboardState, WishlistItem } from './kyara';
import type { KyaraSettings, SellMode } from './settings';
import type { UpdateState } from './updates';

export type ExtensionCommand =
  | { type: 'km:cmd:refresh'; forcePrices?: boolean; scanMarketDeals?: boolean }
  | { type: 'km:cmd:run-cycle' }
  | { type: 'km:cmd:sell-now'; mode?: SellMode }
  | { type: 'km:cmd:recycle-now' }
  | { type: 'km:cmd:bulk-recycle' }
  | { type: 'km:cmd:open-recommended'; expectedPackId?: string | null; expectedPlayerId?: string }
  | { type: 'km:cmd:scan-deals' }
  | { type: 'km:cmd:reset-roi' }
  | { type: 'km:cmd:open-pack'; packId: string; packName: string; count?: number }
  | { type: 'km:cmd:run-games-farm'; gameId?: string; manual?: boolean; dedicatedTab?: boolean }
  | { type: 'km:cmd:close-games-tab' }
  | { type: 'km:cmd:focus-games-tab' }
  | { type: 'km:cmd:solve-current-game' }
  | { type: 'km:cmd:single-sell'; characterId: number; price: number; durationHours?: number }
  | { type: 'km:cmd:single-recycle'; characterId: number; qty?: number; name?: string }
  | { type: 'km:cmd:cancel-listing'; listingId: string; name?: string }
  | { type: 'km:cmd:buy-listing'; listingId: string; characterId?: number; price: number; name?: string }
  | { type: 'km:cmd:toggle-pin'; characterId: number }
  | { type: 'km:cmd:wishlist-add'; characterId: number; name: string; series?: string; rarity?: string; budgetChakra?: number; autoBuy?: boolean }
  | { type: 'km:cmd:wishlist-remove'; characterId: number }
  | { type: 'km:save-settings'; settings: Partial<KyaraSettings> }
  | { type: 'km:open-kyara-tab' }
  | { type: 'km:open-extensions-page' }
  | { type: 'km:update-check'; includeRemote?: boolean; bypassThrottle?: boolean }
  | { type: 'km:update-apply' }
  | { type: 'km:update-dismiss' }
  | { type: 'km:log'; level?: string; message: string };

export interface CommandResponse {
  ok?: boolean;
  error?: string;
  dashboard?: DashboardState;
  summary?: {
    opened: number;
    recycledCopies: number;
    listed: number;
    bought: number;
    repriced?: number;
  };
  sellRes?: { listedCount: number; repriced?: number; recycledCopies?: number };
  recRes?: { recycledCopies: number; chakraGained: number };
  recycledCount?: number;
  chakraGained?: number;
  openRes?: { openedCount: number; newCardsCount: number };
  isPinned?: boolean;
  wishlist?: WishlistItem[];
  alreadyAdded?: boolean;
  kmUpdate?: UpdateState;
}
