import React, { useLayoutEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { AccountSnapshot, ViewportBounds } from '../shared/types';
import { useDesktopLocale } from './locale';

interface Props {
  snapshot: AccountSnapshot;
  modalOpen: boolean;
  onBounds: (bounds: ViewportBounds | null) => void;
  onBack: () => void;
  onShowGame?: () => void;
  onSignIn: () => void;
}

/** Cockpit navigation is independent from the selected account's operating mode. */
export function CockpitWorkspace({ snapshot, modalOpen, onBounds, onBack, onShowGame, onSignIn }: Props) {
  const { t } = useDesktopLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const { id, name } = snapshot.account;
  const { needsLogin } = snapshot;

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host || modalOpen || needsLogin) {
      onBounds(null);
      return;
    }
    const measure = () => {
      const { x, y, width, height } = host.getBoundingClientRect();
      onBounds(width > 120 && height > 120 ? { x, y, width, height, cockpitAccountId: id } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      onBounds(null);
    };
  }, [id, modalOpen, needsLogin, onBounds]);

  return (
    <>
      <div className="hybrid-bar">
        <button type="button" className="btn btn--sm" onClick={onBack}>
          <ArrowLeft size={12} aria-hidden="true" /> {t('content.hybrid.back')}
        </button>
        <b>{t('cockpit.heading', { name })}</b>
        {!needsLogin && onShowGame && (
          <button type="button" className="btn btn--sm" onClick={onShowGame}>{t('content.account.openKyara')}</button>
        )}
      </div>
      {needsLogin && (
        <div className="login-helper-bar">
          <span role="status">{t('sidebar.login')}</span>
          <button type="button" className="btn btn--sm" onClick={onSignIn}>{t('content.account.connectCTA')}</button>
        </div>
      )}
      <div ref={hostRef} className="viewport-host" />
    </>
  );
}
