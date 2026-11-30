import React, { useEffect, useState } from 'react';

export const DESKTOP_RELEASE_URL = 'https://github.com/H1B0B0/kyara-manager/releases/tag/desktop-latest';
export const DESKTOP_BANNER_STORAGE_KEY = 'kmDesktopBannerDismissed';

export function shouldShowDesktopPromo(runtimeId: string | undefined, dismissed: boolean): boolean {
  if (runtimeId === 'kyara-manager-desktop') return false;
  return !dismissed;
}

export function detectDesktopPlatformLabel(userAgent?: string): 'macOS' | 'Windows' | 'Desktop' {
  const ua = (userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')).toLowerCase();
  if (ua.includes('mac')) return 'macOS';
  if (ua.includes('win')) return 'Windows';
  return 'Desktop';
}

export interface ExtensionMigrationPayload {
  format: 'km-extension-migration-v1';
  exportedAt: number;
  settings: Record<string, any>;
  pinnedCards: number[];
  wishlist: any[];
}

/** Builds a clean JSON migration bundle for importing Chrome extension settings into Desktop. */
export function buildExtensionMigrationPayload(storageData: Record<string, any>): ExtensionMigrationPayload {
  const settings = storageData?.settings && typeof storageData.settings === 'object' ? storageData.settings : {};
  const pinnedCards = Array.isArray(storageData?.kmPinnedCards)
    ? storageData.kmPinnedCards.map(Number).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  const wishlist = Array.isArray(storageData?.kmWishlist) ? storageData.kmWishlist : [];
  return {
    format: 'km-extension-migration-v1',
    exportedAt: Date.now(),
    settings,
    pinnedCards,
    wishlist
  };
}

export function openDesktopReleaseUrl(): void {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    Promise.resolve(chrome.tabs.create({ url: DESKTOP_RELEASE_URL })).catch(() =>
      window.open(DESKTOP_RELEASE_URL, '_blank', 'noopener')
    );
  } else {
    window.open(DESKTOP_RELEASE_URL, '_blank', 'noopener');
  }
}

export const DesktopPromoBanner: React.FC = () => {
  const runtimeId = typeof chrome !== 'undefined' ? chrome.runtime?.id : undefined;
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (runtimeId === 'kyara-manager-desktop') {
      setReady(true);
      setDismissed(true);
      return () => { active = false; };
    }
    const storage = typeof chrome !== 'undefined' ? chrome.storage?.local : undefined;
    if (!storage?.get) {
      setReady(true);
      return () => { active = false; };
    }
    void Promise.resolve(storage.get(DESKTOP_BANNER_STORAGE_KEY))
      .then((res: any) => {
        if (!active) return;
        setDismissed(Boolean(res?.[DESKTOP_BANNER_STORAGE_KEY]));
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    return () => { active = false; };
  }, [runtimeId]);

  if (!ready || runtimeId === 'kyara-manager-desktop') return null;

  const setDismissedState = (next: boolean) => {
    setDismissed(next);
    const storage = typeof chrome !== 'undefined' ? chrome.storage?.local : undefined;
    if (storage?.set) {
      void Promise.resolve(storage.set({ [DESKTOP_BANNER_STORAGE_KEY]: next })).catch(() => {});
    }
  };

  const handleExportConfig = async () => {
    try {
      const storage = typeof chrome !== 'undefined' ? chrome.storage?.local : undefined;
      const raw = storage?.get ? await storage.get(['settings', 'kmPinnedCards', 'kmWishlist']) : {};
      const payload = buildExtensionMigrationPayload(raw || {});
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      openDesktopReleaseUrl();
    }
  };

  if (!shouldShowDesktopPromo(runtimeId, dismissed)) {
    return (
      <div className="desktop-promo-mini" role="region" aria-label="Kyara Manager Desktop">
        <span className="desktop-promo-mini__left">
          <span className="desktop-promo-mini__seal" aria-hidden="true">キ</span>
          <span><b>App Desktop</b> · Farm sans onglet &amp; multi-comptes</span>
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" className="btn btn--ghost btn--xs" onClick={openDesktopReleaseUrl}>
            Télécharger
          </button>
          <button type="button" className="btn btn--ghost btn--xs" onClick={() => setDismissedState(false)}>
            Détails
          </button>
        </div>
      </div>
    );
  }

  const platform = detectDesktopPlatformLabel();

  return (
    <section className="desktop-promo-card" role="region" aria-label="Découvrir Kyara Manager Desktop">
      <div className="desktop-promo-card__top">
        <div className="desktop-promo-card__brand">
          <span className="desktop-promo-card__seal" aria-hidden="true">キ</span>
          <div className="desktop-promo-card__heading">
            <span className="desktop-promo-card__eyebrow">App Desktop Native</span>
            <h2 className="desktop-promo-card__title">Farm 24h/24 sans onglet Chrome ouvert</h2>
          </div>
        </div>
        <button
          type="button"
          className="desktop-promo-card__close"
          aria-label="Réduire l'annonce Desktop"
          onClick={() => setDismissedState(true)}
        >
          ×
        </button>
      </div>

      <ul className="desktop-promo-card__perks">
        <li className="desktop-promo-perk">Mode silencieux anti-veille</li>
        <li className="desktop-promo-perk">Multi-comptes &amp; échanges auto</li>
        <li className="desktop-promo-perk">Mini-widget &amp; Discord #drop</li>
      </ul>

      <div className="desktop-promo-card__actions">
        <button type="button" className="desktop-promo-cta" onClick={openDesktopReleaseUrl}>
          Télécharger ({platform})
        </button>
        <button
          type="button"
          className={`desktop-promo-export ${copied ? 'is-copied' : ''}`}
          onClick={() => void handleExportConfig()}
          title="Copie tes réglages, cartes protégées et envies pour les coller dans Kyara Manager Desktop"
        >
          {copied ? '✓ Config copiée !' : 'Exporter ma config'}
        </button>
      </div>
    </section>
  );
};
