import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, SlidersHorizontal, X } from 'lucide-react';
import type { AccountSnapshot, CockpitDrawerBounds } from '../shared/types';

interface CockpitDrawerProps {
  account: AccountSnapshot;
  accounts: AccountSnapshot[];
  modalOpen: boolean;
  onSelectAccount: (accountId: string) => void;
  onOpenHybrid: (accountId: string) => void;
  onClose: () => void;
  onDrawerBounds: (drawer: CockpitDrawerBounds | null) => void;
}

/** Docked right-hand full settings drawer with Electron-safe entrance gating to prevent native WebContentsView flash. */
export const CockpitDrawer: React.FC<CockpitDrawerProps> = ({
  account,
  accounts,
  modalOpen,
  onSelectAccount,
  onOpenHybrid,
  onClose,
  onDrawerBounds
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [drawerReady, setDrawerReady] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  );

  useEffect(() => {
    if (drawerReady) return;
    const t = window.setTimeout(() => setDrawerReady(true), 220);
    return () => window.clearTimeout(t);
  }, [drawerReady]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modalOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, onClose]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || modalOpen || !drawerReady) {
      onDrawerBounds(null);
      return;
    }
    const pushBounds = () => {
      const r = el.getBoundingClientRect();
      if (r.width <= 120 || r.height <= 120) {
        onDrawerBounds(null);
        return;
      }
      onDrawerBounds({
        accountId: account.account.id,
        tab: 'settings',
        bounds: { x: r.left, y: r.top, width: r.width, height: r.height }
      });
    };
    pushBounds();
    const obs = new ResizeObserver(pushBounds);
    obs.observe(el);
    window.addEventListener('resize', pushBounds);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', pushBounds);
      onDrawerBounds(null);
    };
  }, [account.account.id, drawerReady, modalOpen, onDrawerBounds]);

  return (
    <aside
      className="cockpit-drawer"
      aria-label="Réglages complets du compte"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setDrawerReady(true);
      }}
    >
      <div className="cockpit-drawer__head">
        <div className="cockpit-drawer__title-row">
          <SlidersHorizontal size={14} color="var(--acc)" aria-hidden="true" />
          <b>Réglages — {account.account.name}</b>
        </div>
        <div className="cockpit-drawer__controls">
          {accounts.length > 1 && (
            <select
              className="cockpit-drawer__select"
              style={{ flex: 1, minWidth: 110 }}
              value={account.account.id}
              onChange={(e) => onSelectAccount(e.target.value)}
              aria-label="Choisir le compte à configurer"
            >
              {accounts.map((a) => (
                <option key={a.account.id} value={a.account.id}>{a.account.name}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => onOpenHybrid(account.account.id)}
            title="Ouvrir le site Kyara + le panneau d'outils"
          >
            <ExternalLink size={11} aria-hidden="true" /> Ouvrir Kyara
          </button>
          <button type="button" className="btn btn--sm" onClick={onClose} title="Fermer le panneau (Échap)">
            <X size={12} aria-hidden="true" /> Fermer
          </button>
        </div>
      </div>

      <div ref={hostRef} className="cockpit-drawer__host">
        {modalOpen ? (
          <div style={{ padding: 20, color: 'var(--mut)', fontSize: 12 }}>
            Réglages temporairement masqués pendant la boîte de dialogue…
          </div>
        ) : !drawerReady ? (
          <div className="cockpit-drawer__skeleton" aria-hidden="true">
            <div className="cockpit-drawer__sk-line" style={{ width: '58%' }} />
            <div className="cockpit-drawer__sk-line" style={{ width: '88%' }} />
            <div className="cockpit-drawer__sk-line" style={{ width: '74%' }} />
          </div>
        ) : null}
      </div>
    </aside>
  );
};
