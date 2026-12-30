import { useDesktopLocale } from './locale';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, SlidersHorizontal, X } from 'lucide-react';
import type { AccountSnapshot, CockpitDrawerBounds } from '../shared/types';
import { useReducedMotion } from './motion';
import { observeNativeBounds } from './native-bounds';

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
  const { t } = useDesktopLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  const reduced = useReducedMotion();
  const [drawerReady, setDrawerReady] = useState(reduced);

  useLayoutEffect(() => {
    if (drawerReady) return;
    // Native surfaces cannot follow a CSS transform. Wait for this exact entrance or its cancellation.
    const entrance = drawerRef.current?.getAnimations().find(
      (animation) => animation instanceof CSSAnimation && animation.animationName === 'km-drawer-in'
    );
    if (!entrance || reduced) {
      setDrawerReady(true);
      return;
    }
    let active = true;
    const finish = () => { if (active) setDrawerReady(true); };
    void entrance.finished.then(finish, finish);
    return () => { active = false; };
  }, [drawerReady, reduced]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modalOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, onClose]);

  useLayoutEffect(() => () => onDrawerBounds(null), [onDrawerBounds]);
  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el || modalOpen || !drawerReady) {
      onDrawerBounds(null);
      return;
    }
    return observeNativeBounds(el, (bounds) => {
      onDrawerBounds(bounds ? { accountId: account.account.id, tab: 'settings', bounds } : null);
    });
  }, [account.account.id, drawerReady, expanded, modalOpen, onDrawerBounds]);

  return (
    <aside
      ref={drawerRef}
      data-entering={!drawerReady || undefined}
      className={`cockpit-drawer${expanded ? ' cockpit-drawer--expanded' : ''}`}
      aria-label={t('content.drawer.accountSettings')}
    >
      <div className="cockpit-drawer__head">
        <div className="cockpit-drawer__title-row">
          <SlidersHorizontal size={14} color="var(--acc)" aria-hidden="true" />
          <b>{t('content.drawer.title', { name: account.account.name })}</b>
        </div>
        <div className="cockpit-drawer__controls">
          {accounts.length > 1 && (
            <select
              className="cockpit-drawer__select"
              style={{ flex: 1, minWidth: 110 }}
              value={account.account.id}
              onChange={(e) => onSelectAccount(e.target.value)}
              aria-label={t('content.drawer.select')}
            >
              {accounts.map((a) => (
                <option key={a.account.id} value={a.account.id}>{a.account.name}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn btn--sm"
            aria-pressed={expanded}
            onClick={() => setExpanded((value) => !value)}
            title={t(expanded ? 'content.cockpit.collapse' : 'content.cockpit.expand')}
          >
            {expanded ? <Minimize2 size={12} aria-hidden="true" /> : <Maximize2 size={12} aria-hidden="true" />}
            {t(expanded ? 'content.cockpit.collapse' : 'content.cockpit.expand')}
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => onOpenHybrid(account.account.id)}
            title={t('content.drawer.openHint')}
          >
            <ExternalLink size={11} aria-hidden="true" /> {t('content.drawer.open')}
          </button>
          <button type="button" className="btn btn--sm" onClick={onClose} title={t('content.drawer.closeHint')}>
            <X size={12} aria-hidden="true" /> {t('content.drawer.close')}
          </button>
        </div>
      </div>

      <div ref={hostRef} className="cockpit-drawer__host">
        {modalOpen ? (
          <div style={{ padding: 20, color: 'var(--mut)', fontSize: 12 }}>
            {t('content.drawer.hidden')}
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
