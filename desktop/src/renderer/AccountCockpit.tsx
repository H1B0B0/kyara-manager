import React, { useLayoutEffect, useRef } from 'react';
import { ArrowLeft, ArrowLeftRight, ExternalLink, LogIn } from 'lucide-react';
import type { AccountSnapshot, CockpitDrawerBounds } from '../shared/types';
import { useDesktopLocale } from './locale';
import { observeNativeBounds } from './native-bounds';

interface Props {
  snapshot: AccountSnapshot;
  modalOpen: boolean;
  onBackToDashboard: () => void;
  onOpenGame: (id: string) => void;
  onManageTrades?: () => void;
  onDrawerBounds: (drawer: CockpitDrawerBounds | null) => void;
}

/** Full cockpit is a workspace, available independently of the selected account's mode. */
export const AccountCockpit: React.FC<Props> = ({
  snapshot, modalOpen, onBackToDashboard, onOpenGame, onManageTrades, onDrawerBounds
}) => {
  const { t } = useDesktopLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const { account } = snapshot;
  const needsLogin = snapshot.needsLogin || snapshot.isGuest || !snapshot.dashboard?.authenticated;

  useLayoutEffect(() => () => onDrawerBounds(null), [onDrawerBounds]);
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host || modalOpen || needsLogin) {
      onDrawerBounds(null);
      return;
    }
    return observeNativeBounds(host, (bounds) => {
      onDrawerBounds(bounds ? { accountId: account.id, bounds } : null);
    });
  }, [account.id, modalOpen, needsLogin, onDrawerBounds]);

  return (
    <>
      <div className="hybrid-bar">
        <button type="button" className="btn btn--sm" onClick={onBackToDashboard}>
          <ArrowLeft size={12} aria-hidden="true" /> {t('content.hybrid.back')}
        </button>
        <b>{t('cockpit.title')} · {account.name}</b>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {onManageTrades && (
            <button type="button" className="btn btn--sm" onClick={onManageTrades}>
              <ArrowLeftRight size={14} aria-hidden="true" /> {t('cockpit.trades')}
            </button>
          )}
          {!needsLogin && (
            <button type="button" className="btn btn--sm" onClick={() => onOpenGame(account.id)}>
              <ExternalLink size={14} aria-hidden="true" /> {t('content.account.openKyara')}
            </button>
          )}
        </div>
      </div>
      {needsLogin && (
        <div className="login-helper-bar">
          <span>{t('sidebar.login')}</span>
          <button type="button" className="btn btn--sm btn--primary" onClick={() => onOpenGame(account.id)}>
            <LogIn size={14} aria-hidden="true" /> {t('content.account.signIn')}
          </button>
        </div>
      )}
      <div ref={hostRef} className="viewport-host" />
    </>
  );
};
