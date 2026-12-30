import { useDesktopLocale } from './locale';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Disc3, LogIn, Maximize2, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import type { AccountMode, AccountSnapshot, ViewportBounds } from '../shared/types';
import { extractAccountMetrics } from './dashboard-metrics';
import { observeNativeBounds } from './native-bounds';

interface Props {
  snapshot: AccountSnapshot;
  modalOpen: boolean;
  onBackToDashboard: () => void;
  onOpenCockpit: () => void;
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
  onBackToDashboard,
  onOpenCockpit,
  onChangeMode,
  onPatchSettings,
  onReload,
  onRefresh,
  onBounds
}) => {
  const { t } = useDesktopLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const { account, settings } = snapshot;
  const [gameMuted, setGameMuted] = useState(() => {
    try { return localStorage.getItem('km_desktop_game_muted') === '1'; } catch { return false; }
  });
  const audioLabel = t(gameMuted ? 'game.unmute' : 'game.mute');
  const [loginBannerAccountId, setLoginBannerAccountId] = useState<string | null>(
    snapshot.needsLogin ? account.id : null
  );
  const metrics = extractAccountMetrics(snapshot);

  useEffect(() => {
    if (snapshot.needsLogin) setLoginBannerAccountId(account.id);
  }, [account.id, snapshot.needsLogin]);

  useLayoutEffect(() => () => onBounds(null), [onBounds]);
  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el || modalOpen) {
      onBounds(null);
      return;
    }
    return observeNativeBounds(el, (bounds) => {
      onBounds(bounds ? { ...bounds, accountId: account.id, gameMuted } : null);
    });
  }, [account.id, account.mode, modalOpen, onBounds, gameMuted]);

  return (
    <>
      <div className="hybrid-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--sm" onClick={onBackToDashboard}>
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
          <button type="button" className="btn btn--sm" title={audioLabel} aria-label={audioLabel}
            onClick={() => {
              setGameMuted(!gameMuted);
              try { localStorage.setItem('km_desktop_game_muted', gameMuted ? '0' : '1'); } catch {}
            }}>
            {gameMuted ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
          </button>
          {!snapshot.needsLogin && (
            <button type="button" className="btn btn--sm" title={t('game.records')} aria-label={t('game.records')}
              disabled={snapshot.busy}
              onClick={() => {
                void window.kyaraDesktop.navigateAccount(account.id, 'https://kyara.games/sons');
              }}>
              <Disc3 size={14} aria-hidden="true" />
            </button>
          )}
          <span className={`tag tag--${account.mode}`}>
            {account.mode === 'hybrid' ? t('content.hybrid.toolMode') : t('content.hybrid.freeModePaused')}
          </span>
          {account.mode === 'hybrid' && settings.autoBoosterEnabled === false && (
            <span className="tag" style={{ color: '#ffd699' }}>{t('content.hybrid.manualPacks')}</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--sm" disabled={snapshot.needsLogin} onClick={onOpenCockpit}>
            <Maximize2 size={12} aria-hidden="true" /> {t('content.cockpit.expand')}
          </button>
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
                    onBackToDashboard();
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
