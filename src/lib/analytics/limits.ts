import type { MarketLimits, UserProfile } from '../../types/kyara';
import type { KyaraSettings } from '../../types/settings';

/** Missing limits on older profiles are distinct from an explicit zero. */
export function readMarketLimits(raw: unknown): MarketLimits | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const limits: MarketLimits = {};
  for (const key of ['listings', 'buyOrders', 'trades'] as const) {
    const value = (raw as MarketLimits)[key];
    if (Number.isSafeInteger(value) && value >= 0) limits[key] = value;
  }
  return Object.keys(limits).length ? limits : undefined;
}

export function resolveListingLimit(
  settings?: Partial<Pick<KyaraSettings, 'autoSellMaxListings'>>,
  me?: Pick<UserProfile, 'marketLimits'>
): number {
  const serverLimit = readMarketLimits(me?.marketLimits)?.listings ?? 10;
  const requested = Number(settings?.autoSellMaxListings ?? 10);
  return Math.min(serverLimit, Number.isFinite(requested) ? Math.max(1, Math.floor(requested)) : 10);
}
