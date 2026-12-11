import { runtimeCache } from './cache';
import { renderInPageBars, type EnhancerContext } from './in-page-bars';
import { annotateActiveMiniGame } from './in-page-games';
import { t } from '../lib/i18n';

const ENHANCED_ATTR = 'data-km-enhanced';
const WIKI_LINK_RE = /\/wiki\/(\d+)(?:[?#].*)?$/;

function createBadge(charId: number, ctx: EnhancerContext): { badge: HTMLElement | null; state: 'wish' | 'missing' | 'owned' } {
  const isWish = ctx.wishlistIds.has(charId);
  const isOwned = ctx.ownedIds.has(charId);
  const isPinned = ctx.pinnedIds.has(charId);
  const dupe = ctx.duplicateById.get(charId);
  const priceEntry = runtimeCache.collectionPrices.get(charId);
  const median = Number(priceEntry?.median7d ?? priceEntry?.median30d);
  const priceLabel = Number.isFinite(median) && median > 0 ? ` ~${Math.round(median)}◆` : '';
  const state: 'wish' | 'missing' | 'owned' = isWish ? 'wish' : !isOwned ? 'missing' : 'owned';

  if (!isWish && isOwned && !dupe && !isPinned && !priceLabel) {
    return { badge: null, state };
  }

  const badge = document.createElement('span');
  if (isWish) {
    badge.className = 'km-inpage-badge km-inpage-badge--wish';
    badge.textContent = `${t('shellInPageWish')}${priceLabel}`;
  } else if (!isOwned) {
    badge.className = 'km-inpage-badge km-inpage-badge--missing';
    badge.textContent = `${t('shellInPageMissing')}${priceLabel}`;
  } else if (dupe && (dupe.spare ?? 0) > 0) {
    const qty = dupe.verdict === 'RECYCLER' ? (dupe.recyclableSpare ?? dupe.spare) : dupe.spare;
    const verdict = isPinned
      ? t('shellInPageProtected')
      : dupe.verdict === 'VENDRE'
        ? `${t('shellInPageSell')} ~${dupe.prices?.recommended || '?'}◆`
        : `${t('shellInPageRecycle')} +${dupe.recycleValue || '?'}◆`;
    badge.className = 'km-inpage-badge km-inpage-badge--dupe';
    badge.textContent = `×${qty} ${verdict}`;
  } else if (isPinned) {
    badge.className = 'km-inpage-badge km-inpage-badge--owned';
    badge.textContent = `${t('shellInPageProtected')}${priceLabel}`;
  } else {
    badge.className = 'km-inpage-badge km-inpage-badge--owned';
    badge.textContent = `${t('shellInPageOwnedBadge')}${priceLabel}`;
  }
  return { badge, state };
}

function buildContext(dashboard: any, wishlist: any[], pinnedCards: number[], settings: any): EnhancerContext {
  const ownedIds = new Set<number>();
  if (runtimeCache.ownedIds instanceof Set) {
    for (const cid of runtimeCache.ownedIds) {
      if (Number.isFinite(cid) && cid > 0) ownedIds.add(cid);
    }
  }
  const duplicateById = new Map<number, any>();
  if (Array.isArray(dashboard?.duplicates)) {
    for (const d of dashboard.duplicates) {
      const cid = Number(d?.characterId);
      if (Number.isFinite(cid) && cid > 0) {
        ownedIds.add(cid);
        duplicateById.set(cid, d);
      }
    }
  }

  const wishlistIds = new Set<number>();
  for (const w of Array.isArray(wishlist) ? wishlist : []) {
    const cid = Number(w?.characterId);
    if (Number.isFinite(cid) && cid > 0) wishlistIds.add(cid);
  }
  if (Array.isArray(dashboard?.wishlist)) {
    for (const w of dashboard.wishlist) {
      const cid = Number(w?.characterId);
      if (Number.isFinite(cid) && cid > 0) wishlistIds.add(cid);
    }
  }

  const pinnedIds = new Set<number>((Array.isArray(pinnedCards) ? pinnedCards : []).map(Number).filter(Number.isFinite));
  return { ownedIds, wishlistIds, pinnedIds, duplicateById, dashboard, settings };
}

/**
 * Attaches a non-intrusive MutationObserver that annotates `/wiki/<id>` links
 * and injects contextual Kyara Manager tactical bars across kyara.games routes.
 */
export function setupInPageEnhancer(): () => void {
  let ctx: EnhancerContext = {
    ownedIds: new Set(),
    wishlistIds: new Set(),
    pinnedIds: new Set(),
    duplicateById: new Map(),
    dashboard: null,
    settings: null
  };
  let rafId = 0;

  const annotate = () => {
    rafId = 0;
    renderInPageBars(ctx);

    const path = window.location.pathname || '';
    if (path.startsWith('/jouer')) {
      annotateActiveMiniGame(ctx);
      return;
    }
    if (!path.startsWith('/marche') && !path.startsWith('/collection') && !path.startsWith('/renaissance')) {
      return;
    }
    if (ctx.ownedIds.size === 0 && ctx.wishlistIds.size === 0 && runtimeCache.collectionPrices.size === 0) {
      return;
    }

    const links = document.querySelectorAll<HTMLAnchorElement>(`a[href*="/wiki/"]:not([${ENHANCED_ATTR}])`);
    let count = 0;
    for (const link of links) {
      if (count >= 120) break;
      const href = link.getAttribute('href') || '';
      const match = href.match(WIKI_LINK_RE);
      if (!match) continue;
      link.setAttribute(ENHANCED_ATTR, '1');
      if (link.closest('#km-floating-hud, #km-cockpit-overlay, header, .km-inpage-bar')) continue;

      const charId = Number(match[1]);
      if (!Number.isFinite(charId) || charId <= 0) continue;
      if (link.nextElementSibling?.classList.contains('km-inpage-badge')) continue;

      const { badge, state } = createBadge(charId, ctx);
      const container = link.closest('article, [role="listitem"], li, .card') as HTMLElement | null;
      if (container && !container.closest('nav, header')) {
        container.setAttribute('data-km-state', state);
      }
      if (!badge) continue;
      link.insertAdjacentElement('afterend', badge);
      count += 1;
    }
  };

  const scheduleAnnotate = () => {
    if (rafId) return;
    rafId = requestAnimationFrame(annotate);
  };

  const reloadState = async () => {
    try {
      const { kmDashboard, kmWishlist, kmPinnedCards, settings } = (await chrome.storage.local.get([
        'kmDashboard',
        'kmWishlist',
        'kmPinnedCards',
        'settings'
      ])) as {
        kmDashboard?: any;
        kmWishlist?: any[];
        kmPinnedCards?: number[];
        settings?: any;
      };
      ctx = buildContext(kmDashboard || null, kmWishlist || [], kmPinnedCards || [], settings || null);
      scheduleAnnotate();
    } catch {}
  };

  void reloadState();

  const onStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && (changes.kmDashboard || changes.kmWishlist || changes.kmPinnedCards || changes.settings)) {
      document.querySelectorAll('.km-inpage-badge').forEach((el) => el.remove());
      document.querySelectorAll(`a[${ENHANCED_ATTR}]`).forEach((el) => el.removeAttribute(ENHANCED_ATTR));
      document.querySelectorAll('[data-km-state]').forEach((el) => el.removeAttribute('data-km-state'));
      void reloadState();
    }
  };
  chrome.storage?.onChanged?.addListener(onStorage);
  window.addEventListener('popstate', scheduleAnnotate);

  const isOwnKmNode = (node: Node): boolean => {
    if (node.nodeType !== Node.ELEMENT_NODE) return true;
    const el = node as Element;
    if (
      el.classList?.contains('km-inpage-badge') ||
      el.classList?.contains('km-inpage-bar') ||
      el.classList?.contains('km-game-hint') ||
      el.id === 'km-floating-hud' ||
      el.id === 'km-update-toast' ||
      el.id === 'km-cockpit-overlay' ||
      el.getAttribute('data-km-ignore') === '1'
    ) {
      return true;
    }
    return Boolean(el.closest?.('.km-inpage-bar, #km-floating-hud, #km-update-toast, #km-cockpit-overlay'));
  };

  const observer = new MutationObserver((mutations) => {
    const hasRelevant = mutations.some((m) => {
      if (m.type !== 'childList') return false;
      const targetEl = m.target.nodeType === Node.ELEMENT_NODE ? (m.target as Element) : null;
      if (targetEl?.closest?.('.km-inpage-bar, #km-floating-hud, #km-update-toast, #km-cockpit-overlay')) {
        return false;
      }
      const changed = [...m.addedNodes, ...m.removedNodes];
      return changed.some((n) => !isOwnKmNode(n));
    });
    if (hasRelevant) scheduleAnnotate();
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    observer.disconnect();
    chrome.storage?.onChanged?.removeListener(onStorage);
    window.removeEventListener('popstate', scheduleAnnotate);
    document.querySelectorAll('.km-inpage-badge, .km-inpage-bar').forEach((el) => el.remove());
    document.querySelectorAll(`a[${ENHANCED_ATTR}]`).forEach((el) => el.removeAttribute(ENHANCED_ATTR));
    document.querySelectorAll('[data-km-state]').forEach((el) => el.removeAttribute('data-km-state'));
  };
}
