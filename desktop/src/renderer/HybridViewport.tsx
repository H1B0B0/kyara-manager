import { useDesktopLocale } from './locale';
import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, LogIn, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import type { AccountMode, AccountSnapshot, ViewportBounds } from '../shared/types';
import { extractAccountMetrics } from './dashboard-metrics';

interface Props {
  snapshot: AccountSnapshot;
  modalOpen: boolean;
  onChangeMode: (id: string, mode: AccountMode) => void;
  onPatchSettings: (id: string, patch: Record<string, any>) => void;
  onReload: (id: string) => void;
  onRefresh: (id: string) => void;
  onBounds: (bounds: ViewportBounds | null) => void;
}

/** Live embedded Kyara webview bar with guided login progression and return to Arrière-plan mode. */
export const HybridViewport: React.FC<Props> = ({
  snapshot,
  modalOpen,
  onChangeMode,
  onPatchSettings,
  onReload,
  onRefresh,
  onBounds
}) => {
  const { t } = useDesktopLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const { account, settings } = snapshot;
  const [cockpitExpanded, setCockpitExpanded] = useState(false);
  const showExpandedCockpit = cockpitExpanded && account.mode === 'hybrid' && !snapshot.needsLogin;
  const [loginBannerAccountId, setLoginBannerAccountId] = useState<string | null>(
    snapshot.needsLogin ? account.id : null
  );
  const metrics = extractAccountMetrics(snapshot);

  useEffect(() => {
    setCockpitExpanded(false);
  }, [account.id, account.mode, snapshot.needsLogin]);

  useEffect(() => {
    if (snapshot.needsLogin) setLoginBannerAccountId(account.id);
  }, [account.id, snapshot.needsLogin]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || modalOpen) {
      onBounds(null);
      return;
    }
    const pushBounds = () => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        onBounds(null);
        return;
      }
      onBounds({ x: r.left, y: r.top, width: r.width, height: r.height, cockpitExpanded: showExpandedCockpit });
    };
    pushBounds();
    const obs = new ResizeObserver(pushBounds);
    obs.observe(el);
    window.addEventListener('resize', pushBounds);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', pushBounds);
      onBounds(null);
    };
  }, [account.id, account.mode, modalOpen, onBounds, showExpandedCockpit]);

  return (
    <>
      <div className="hybrid-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--sm" onClick={() => onChangeMode(account.id, 'silent')}>
            <ArrowLeft size={12} aria-hidden="true" /> {t('content.hybrid.back')}
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => onReload(account.id)}
            title={t('content.hybrid.reload')}
            aria-label={t('content.hybrid.reloadKyara')}
          >
            <RefreshCw size={12} aria-hidden="true" />
          </button>
          <b>{account.name}</b>
          <span className={`tag tag--${account.mode}`}>
            {account.mode === 'hybrid' ? t('content.hybrid.toolMode') : t('content.hybrid.freeModePaused')}
          </span>
          {account.mode === 'hybrid' && settings.autoBoosterEnabled === false && (
            <span className="tag" style={{ color: '#ffd699' }}>{t('content.hybrid.manualPacks')}</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {account.mode === 'hybrid' && (
            <button
              type="button"
              className={`btn btn--sm ${showExpandedCockpit ? 'btn--primary' : ''}`}
              aria-pressed={showExpandedCockpit}
              disabled={snapshot.needsLogin}
              onClick={() => setCockpitExpanded((expanded) => !expanded)}
              title={t(showExpandedCockpit ? 'content.cockpit.collapse' : 'content.cockpit.expand')}
            >
              {showExpandedCockpit ? <Minimize2 size={12} aria-hidden="true" /> : <Maximize2 size={12} aria-hidden="true" />}
              {t(showExpandedCockpit ? 'content.cockpit.collapse' : 'content.cockpit.expand')}
            </button>
          )}
          <button
            type="button"
            aria-pressed={account.mode === 'hybrid'}
            className={`btn btn--sm ${account.mode === 'hybrid' ? 'btn--primary' : ''}`}
            onClick={() => onChangeMode(account.id, 'hybrid')}
          >
            {t('content.hybrid.toolMode')}
          </button>
          <button
            type="button"
            aria-pressed={account.mode === 'manual'}
            className={`btn btn--sm ${account.mode === 'manual' ? 'btn--primary' : ''}`}
            onClick={() => onChangeMode(account.id, 'manual')}
          >
            {t('content.hybrid.freeMode')}
          </button>
        </div>
      </div>

      {snapshot.needsLogin ? (
        <div className="login-helper-bar">
          <span>
            <LogIn size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {snapshot.isGuest ? (
              <>
                <b>{t('content.hybrid.guest')}</b> {t('content.hybrid.guestHint')}
              </>
            ) : (
              <>
                <b>{t('content.hybrid.login')}</b> {t('content.hybrid.loginHint')}
              </>
            )}
          </span>
          <button type="button" className="btn btn--sm" onClick={() => onRefresh(account.id)}>
            <RefreshCw size={11} aria-hidden="true" /> {t('content.hybrid.loginCheck')}
          </button>
        </div>
      ) : loginBannerAccountId === account.id && metrics.synced ? (
        <div className="login-helper-bar login-helper-bar--ok">
          <span>
            <CheckCircle2 size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 6 }} />
            <b>{t('content.hybrid.loggedIn', { name: metrics.pseudo || account.name })}</b> {t('content.hybrid.synced')}
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {!settings.masterEnabled ? (
              <>
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={() => {
                    setLoginBannerAccountId(null);
                    onPatchSettings(account.id, { masterEnabled: true });
                    onChangeMode(account.id, 'silent');
                  }}
                >
                  {t('content.hybrid.enable')}
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => {
                    setLoginBannerAccountId(null);
                    onChangeMode(account.id, 'silent');
                  }}
                >
                  {t('content.hybrid.keepPaused')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => {
                  setLoginBannerAccountId(null);
                  onChangeMode(account.id, 'silent');
                }}
              >
                {t('content.hybrid.background')}
              </button>
            )}
          </div>
        </div>
      ) : null}

      {snapshot.lastError ? (
        <div className="login-helper-bar">
          <span>
            <AlertTriangle size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 6, color: 'var(--warn)' }} />
            <b>{t('content.hybrid.errorTitle')}</b> — {snapshot.lastError}
          </span>
          <button type="button" className="btn btn--sm" onClick={() => onReload(account.id)}>
            <RefreshCw size={11} aria-hidden="true" /> {t('content.hybrid.reload')}
          </button>
        </div>
      ) : snapshot.loading && !modalOpen ? (
        <div className="login-helper-bar">
          <span>
            <RefreshCw size={12} aria-hidden="true" className="upd-spin" style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {t('content.hybrid.loading')}
          </span>
        </div>
      ) : null}

      <div ref={hostRef} className="viewport-host">
        {modalOpen && (
          <div style={{ padding: 24, color: 'var(--mut)' }}>
            {t('content.hybrid.hidden')}
          </div>
        )}
      </div>
    </>
  );
};
