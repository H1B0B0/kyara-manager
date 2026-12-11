import { useDesktopLocale, type DesktopTranslation } from './locale';
import React from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import type { UpdaterStatus } from '../shared/types';
import { useDialogA11y } from './useUiPolish';

function formatTransferAmount(bytes: number | undefined, locale: string, speed = false): string {
  const count = bytes && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const isMb = count >= 1024 * 1024 || count === 0;
  const value = count / (isMb ? 1024 * 1024 : 1024);
  const unit = isMb ? 'megabyte' : 'kilobyte';
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: speed ? unit + '-per-second' : unit,
    minimumFractionDigits: isMb && count > 0 ? 1 : 0,
    maximumFractionDigits: isMb ? 1 : 0
  }).format(value);
}

function formatProgress(percent: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(percent / 100);
}

const STEPS = ['detect', 'download', 'check', 'install'] as const;

export function getUpdateStatusMessage(updater: UpdaterStatus, t: DesktopTranslation): string {
  if (updater.status === 'error') return updater.message || t('update.failed');
  return t('update.status.' + updater.status, {
    version: updater.availableVersion || updater.currentVersion,
    percent: updater.progressPct ?? 0
  });
}

function getActiveStep(status: UpdaterStatus['status']): number {
  switch (status) {
    case 'checking':
    case 'available':
      return 0;
    case 'downloading':
      return 1;
    case 'verifying':
      return 2;
    case 'downloaded':
    case 'installing':
      return 3;
    default:
      return -1;
  }
}

export const UpdateTopbarPill: React.FC<{
  updater: UpdaterStatus;
  onClick: () => void;
}> = ({ updater, onClick }) => {
  const { t, locale } = useDesktopLocale();
  const { status, availableVersion, progressPct, lastCheckedAt } = updater;
  const message = getUpdateStatusMessage(updater, t);
  const pct = Math.max(0, Math.min(100, progressPct ?? 0));

  if (status === 'downloaded') {
    return (
      <button
        className="pill pill--ready upd-pill"
        onClick={onClick}
        title={t('update.installHint', { version: availableVersion || '' })}
      >
        <Sparkles size={13} className="upd-pulse-icon" />
        <span>{t('update.readyShort', { version: availableVersion || '' })}</span>
      </button>
    );
  }
  if (status === 'installing') {
    return (
      <button className="pill pill--acc upd-pill" onClick={onClick} title={message}>
        <Rocket size={13} className="upd-rocket-icon" />
        <span>{t('update.restarting')}</span>
      </button>
    );
  }
  if (status === 'downloading' || status === 'available' || status === 'verifying') {
    return (
      <button
        className="pill pill--downloading upd-pill"
        onClick={onClick}
        title={message}
        style={{ ['--upd-pct' as string]: `${pct}%` }}
      >
        <Download size={12} className="upd-bounce-icon" />
        <span>{status === 'verifying' ? t('update.verifyShort') : t('update.progressShort', { percent: formatProgress(pct, locale) })}</span>
      </button>
    );
  }
  if (status === 'checking') {
    return (
      <button className="pill upd-pill" onClick={onClick} title={message}>
        <RefreshCw size={12} className="upd-spin" />
        <span>{t('update.checkingShort')}</span>
      </button>
    );
  }
  if (status === 'error') {
    return (
      <button className="pill pill--err upd-pill" onClick={onClick} title={message}>
        <AlertTriangle size={12} />
        <span>{t('update.failedShort')}</span>
      </button>
    );
  }

  const lastLabel = lastCheckedAt
    ? t('update.lastCheck', { time: new Date(lastCheckedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })
    : t('update.checkHint');

  return (
    <button className="pill upd-pill" onClick={onClick} title={message ? `${message} (${lastLabel})` : lastLabel}>
      <RefreshCw size={12} />
      <span>{t('update.autoShort')}</span>
    </button>
  );
};

export interface UpdateOverlayProps {
  updater: UpdaterStatus;
  onInstallNow: () => void;
  onCheckAgain: () => void;
  onOpenRelease: () => void;
  onDismiss: () => void;
}

export const UpdateOverlay: React.FC<UpdateOverlayProps> = ({
  updater,
  onInstallNow,
  onCheckAgain,
  onOpenRelease,
  onDismiss
}) => {
  const { t, locale } = useDesktopLocale();
  const { status, currentVersion, availableVersion, progressPct, bytesPerSec, downloadedBytes, totalBytes } =
    updater;
  const isInstalling = status === 'installing';
  const isBusyProgress = status === 'available' || status === 'downloading' || status === 'verifying';
  const dialogRef = useDialogA11y(() => {
    if (!isInstalling) onDismiss();
  });
  const isReady = status === 'downloaded';
  const activeStep = getActiveStep(status);
  const barPct =
    status === 'verifying' || isReady || isInstalling
      ? 100
      : status === 'downloading'
        ? Math.max(4, Math.min(100, progressPct ?? 0))
        : status === 'available'
          ? 8
          : 0;

  const title = isInstalling
    ? t('update.installing')
    : isReady
      ? t('update.ready', { version: availableVersion || '' })
      : status === 'verifying'
        ? t('update.verifying')
        : status === 'downloading' || status === 'available'
          ? t('update.downloadVersion', { version: availableVersion || '' })
          : status === 'error'
            ? t('update.failed')
            : status === 'checking'
              ? t('update.checking')
              : t('update.upToDate');

  const renderIcon = () => {
    if (isInstalling) return <Rocket size={28} className="upd-rocket-icon" />;
    if (status === 'error') return <AlertTriangle size={28} />;
    if (status === 'verifying') return <ShieldCheck size={28} className="upd-pulse-icon" />;
    if (isReady) return <Sparkles size={28} className="upd-pulse-icon" />;
    if (status === 'checking') return <RefreshCw size={26} className="upd-spin" />;
    return <Download size={26} className={isBusyProgress ? 'upd-bounce-icon' : ''} />;
  };

  return (
    <div
      className="update-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('update.dialog')}
      onClick={() => { if (!isInstalling) onDismiss(); }}
    >
      <div ref={dialogRef} className={`update-card is-${status}`} onClick={(e) => e.stopPropagation()}>
        {!isInstalling && (
          <button className="update-close" onClick={onDismiss} title={t('update.minimize')}>
            <X size={15} />
          </button>
        )}

        <div className={`update-emblem is-${status}`}>
          <div className="update-emblem__ring" />
          <div className="update-emblem__core">{renderIcon()}</div>
        </div>

        <div className="update-head">
          <h3 className="update-title">{title}</h3>
          {availableVersion ? (
            <div className="update-versions">
              <span className="tag">v{currentVersion}</span>
              <span className="update-arrow">→</span>
              <span className="tag tag--gold">v{availableVersion}</span>
            </div>
          ) : (
            <div className="update-versions">
              <span className="tag">{t('update.currentVersion', { version: currentVersion })}</span>
            </div>
          )}
        </div>

        {activeStep >= 0 && (
          <div className="update-steps">
            {STEPS.map((label, idx) => {
              const done = idx < activeStep || (isInstalling && idx <= 3);
              const active = idx === activeStep && !isInstalling;
              return (
                <div key={label} className={`update-step ${done ? 'is-done' : active ? 'is-active' : ''}`}>
                  <div className="update-step__dot">{done ? <Check size={10} /> : idx + 1}</div>
                  <span>{t('update.step.' + label)}</span>
                </div>
              );
            })}
          </div>
        )}

        {(isBusyProgress || isReady || isInstalling) && (
          <div className="update-progress-wrap">
            <div className={`update-progress-track ${status === 'verifying' || isInstalling ? 'is-indeterminate' : ''}`}>
              <div className="update-progress-fill" style={{ width: `${barPct}%` }} />
            </div>
            <div className="update-progress-meta">
              <span>{status === 'verifying' ? t('update.progressCheck') : formatProgress(barPct, locale)}</span>
              <span>
                {totalBytes
                  ? `${formatTransferAmount(downloadedBytes, locale)} / ${formatTransferAmount(totalBytes, locale)}${bytesPerSec ? ` · ${formatTransferAmount(bytesPerSec, locale, true)}` : ''}`
                  : isInstalling
                    ? t('update.autoRestart')
                    : ''}
              </span>
            </div>
          </div>
        )}

        <p className="update-message">
          {isInstalling
            ? t('update.installMessage')
            : getUpdateStatusMessage(updater, t)}
        </p>

        <div className="update-actions">
          {isReady && (
            <>
              <button className="btn" onClick={onDismiss}>{t('update.later')}</button>
              <button className="btn btn--primary btn--glow" onClick={onInstallNow}>
                <Rocket size={14} /> {t('update.install')}
              </button>
            </>
          )}
          {isBusyProgress && (
            <button className="btn btn--primary" onClick={onDismiss}>{t('update.background')}</button>
          )}
          {status === 'checking' && (
            <button className="btn" onClick={onDismiss}>{t('update.hide')}</button>
          )}
          {status === 'error' && (
            <>
              <button className="btn" onClick={onDismiss}>{t('common.close')}</button>
              <button className="btn" onClick={onOpenRelease}>
                <ExternalLink size={13} /> GitHub Releases
              </button>
              <button className="btn btn--primary" onClick={onCheckAgain}>
                <RefreshCw size={13} /> {t('update.retry')}
              </button>
            </>
          )}
          {status === 'idle' && (
            <>
              <button className="btn" onClick={onCheckAgain}>
                <RefreshCw size={13} /> {t('update.checkAgain')}
              </button>
              <button className="btn btn--primary" onClick={onDismiss}>OK</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
