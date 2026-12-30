import { readCollection } from '../collection';
import { isInterrupted } from '../safety';
import { state } from '../state';

export function marketOwnedQuantities(collection: unknown): Map<number, number> {
  return new Map(readCollection(collection).map(({ characterId, qty }) => [characterId, qty]));
}

// A stale balance in a successful response must not restore the spending budget.
export function remainingAfterPurchase(balance: number, price: number, reported?: number): number {
  const expected = balance - price;
  return Number.isSafeInteger(reported) && reported >= 0 ? Math.min(expected, reported) : expected;
}

/**
 * The independent watcher runs outside the cycle's abortWhenMasterOff scope.
 * A pause or revoked permission invalidates this run even if the player resumes
 * before a request finishes. A confirmed response is still recorded by the caller.
 */
export async function withMarketPermission<T>(run: (canContinue: () => boolean) => Promise<T>): Promise<T> {
  const initialSettings = JSON.stringify(state.currentSettings);
  let cancelled = false;
  const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && (changes.settings || changes.kmWishlist || changes.kmAndroidSessionPausedAt)) cancelled = true;
  };
  const canContinue = () => !cancelled && !isInterrupted() && JSON.stringify(state.currentSettings) === initialSettings;
  chrome.storage.onChanged.addListener(onChange);
  try {
    return await run(canContinue);
  } finally {
    chrome.storage.onChanged.removeListener(onChange);
  }
}
