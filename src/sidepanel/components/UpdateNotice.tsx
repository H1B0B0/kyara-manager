import { useEffect, useId, useRef, useState } from 'react';
import type { UpdateState } from '../../types/updates';
import { getLanguage, t } from '../../lib/i18n';
import { getReleaseNotesLabels } from '../../lib/release-notes';
import { sendCommand } from '../hooks/useDashboard';

export interface UpdateNoticeProps {
  alwaysShow?: boolean;
  onOpenReleaseNotes?: () => void;
  unreadReleaseNotesVersion?: string;
  releaseNotesLanguage?: string;
}

export function getUpdateNoticePresentation(
  status: UpdateState['status'],
  alwaysShow: boolean,
  isDismissed: boolean,
  hasUnreadNotes: boolean
): 'settings' | 'modal' | 'passive' | 'hidden' {
  if (alwaysShow) return 'settings';
  if (!isDismissed && ['available', 'waiting', 'installing', 'error'].includes(status)) return 'modal';
  return status === 'updated' || hasUnreadNotes ? 'passive' : 'hidden';
}

function openExternalUrl(url?: string): void {
  if (!url) return;
  if (chrome.tabs?.create) {
    Promise.resolve(chrome.tabs.create({ url })).catch(() => window.open(url, '_blank', 'noopener'));
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

function openChromeExtensionsPage(): void {
  const url = chrome.runtime?.id
    ? `chrome://extensions/?id=${chrome.runtime.id}`
    : 'chrome://extensions/';
  if (chrome.tabs?.create) {
    Promise.resolve(chrome.tabs.create({ url })).catch(() => {
      void sendCommand({ type: 'km:open-extensions-page' });
    });
  } else {
    void sendCommand({ type: 'km:open-extensions-page' });
  }
}

export function UpdateNotice({
  alwaysShow = false,
  onOpenReleaseNotes,
  unreadReleaseNotesVersion,
  releaseNotesLanguage
}: UpdateNoticeProps) {
  const notesLabels = getReleaseNotesLabels(releaseNotesLanguage ?? getLanguage());
  const [update, setUpdate] = useState<UpdateState | null>(null);
  const [checking, setChecking] = useState(false);
  const titleId = useId();
  const descId = useId();
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    let changed = false;
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes.kmUpdate) {
        changed = true;
        setUpdate((changes.kmUpdate.newValue as UpdateState) || null);
      }
    };
    chrome.storage?.onChanged?.addListener(listener);
    void chrome.storage?.local?.get('kmUpdate').then(({ kmUpdate }) => {
      if (active && !changed) setUpdate((kmUpdate as UpdateState) || null);
    });
    return () => {
      active = false;
      chrome.storage?.onChanged?.removeListener(listener);
    };
  }, []);

  const status = update?.status || 'idle';
  const busy = checking || status === 'checking' || status === 'waiting' || status === 'installing';
  const isDismissed =
    status === 'available' &&
    Boolean(update?.availableVersion) &&
    update?.dismissedVersion === update?.availableVersion;
  const hasUnreadNotes = Boolean(onOpenReleaseNotes && unreadReleaseNotesVersion);
  const presentation = getUpdateNoticePresentation(status, alwaysShow, isDismissed, hasUnreadNotes);
  const isModalVisible = presentation === 'modal';
  const canDismiss = status === 'available' || status === 'error';

  const handleDismiss = async () => {
    await sendCommand({ type: 'km:update-dismiss' });
    setUpdate((prev) =>
      prev
        ? {
            ...prev,
            status: prev.status === 'updated' || prev.status === 'error' ? 'idle' : prev.status,
            dismissedVersion: prev.availableVersion
          }
        : prev
    );
  };

  useEffect(() => {
    if (!isModalVisible) return;
    modalRef.current?.focus();
    if (!canDismiss) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        void handleDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalVisible, canDismiss, status]);

  if (presentation === 'hidden') return null;

  if (presentation === 'passive') {
    const installedVersion = chrome.runtime?.getManifest?.()?.version || update?.currentVersion;
    return (
      <div className="update-notice release-notes-notice" lang={notesLabels.language}>
        {status === 'updated' && (
          <span role="status">{notesLabels.installedStatus(installedVersion)}</span>
        )}
        <div className="release-notes-notice__actions">
          {onOpenReleaseNotes && unreadReleaseNotesVersion && (
            <button type="button" className="btn btn--ghost btn--xs" aria-haspopup="dialog" onClick={onOpenReleaseNotes}>
              {notesLabels.whatsNew(unreadReleaseNotesVersion)}
            </button>
          )}
          {status === 'updated' && (
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              aria-label={notesLabels.closeUpdateConfirmation}
              onClick={handleDismiss}
            >
              {notesLabels.close}
            </button>
          )}
        </div>
      </div>
    );
  }

  const versionBadge =
    status === 'updated'
      ? update?.currentVersion || chrome.runtime?.getManifest?.()?.version || ''
      : update?.availableVersion || update?.currentVersion || chrome.runtime?.getManifest?.()?.version || '';

  const isCws = update?.cwsInstall !== false;
  const isCwsPending = status === 'available' && Boolean(update?.cwsPending) && isCws;
  const isCwsReady = status === 'available' && !isCwsPending && isCws;
  const isDevGithubOnly = status === 'available' && update?.cwsInstall === false && Boolean(update?.releaseUrl);
  const cwsStoreUrl =
    update?.cwsUrl ||
    (chrome.runtime?.id ? `https://chromewebstore.google.com/detail/${chrome.runtime.id}` : undefined);

  const pendingDesc =
    update?.lastCheckStatus === 'throttled'
      ? t('shellUpdateRateLimited', { version: update?.availableVersion || versionBadge })
      : update?.lastCheckStatus === 'no_update'
        ? t('shellUpdateNotPublished', { version: update?.availableVersion || versionBadge })
        : t('shellUpdateApproval');

  const waitingDesc =
    update?.cwsReady === false
      ? t('shellUpdateDownloading')
      : t('shellUpdateWaiting', { version: update?.availableVersion || versionBadge });

  const titleByStatus: Record<UpdateState['status'], string> = {
    idle: `Kyara Manager v${versionBadge}`,
    checking: t('shellUpdateCheckStore'),
    available: alwaysShow
      ? t('shellUpdateAvailableVersion', { version: update?.availableVersion || versionBadge })
      : t('shellUpdateAvailable'),
    waiting: t('shellUpdateInstalling'),
    installing: t('shellUpdateInstalling'),
    updated: t('shellUpdateInstalled', { version: update?.currentVersion || versionBadge }),
    no_update: t('shellUpdateCurrent', { version: versionBadge }),
    throttled: t('shellUpdateAlreadyChecked'),
    error: t('shellUpdateCheckFailed')
  };

  const descByStatus: Record<UpdateState['status'], string> = {
    idle: t('shellUpdateListening'),
    checking: t('shellUpdateQuery'),
    available: isCwsPending
      ? pendingDesc
      : isCws
        ? t('shellUpdateAutoReady')
        : t('shellUpdateGitHubBuild'),
    waiting: waitingDesc,
    installing: t('shellUpdateInstallDetail', { version: update?.availableVersion || versionBadge }),
    updated: t('shellUpdateNowActive'),
    no_update: t('shellUpdateLatest'),
    throttled: t('shellUpdateCheckDelay'),
    error: update?.error || t('shellUpdateRetryLater')
  };

  const handleCheck = async () => {
    setChecking(true);
    const result = await sendCommand({
      type: 'km:update-check',
      includeRemote: true,
      bypassThrottle: Boolean(update?.source === 'github' || update?.cwsPending)
    });
    if (!result.ok) {
      setUpdate((prev) => ({
        ...prev,
        status: 'error',
        currentVersion: chrome.runtime?.getManifest?.()?.version || prev?.currentVersion || '',
        error: result.error
      }));
    } else if (result.kmUpdate) {
      setUpdate(result.kmUpdate);
    }
    setChecking(false);
  };

  const handleApply = async () => {
    setChecking(true);
    const result = await sendCommand({ type: 'km:update-apply' });
    const nextState = result.kmUpdate;
    if (nextState) setUpdate(nextState);
    if (
      nextState?.cwsInstall === false &&
      !nextState?.cwsPending &&
      nextState?.source === 'github' &&
      nextState?.releaseUrl
    ) {
      openExternalUrl(nextState.releaseUrl);
    }
    setChecking(false);
  };

  if (isModalVisible) {
    const showProgress = status === 'waiting' || status === 'installing';
    const primaryReadyLabel = isCwsReady
      ? t('shellUpdateInstall', { version: versionBadge })
      : isCws
        ? t('shellUpdateApplyStore')
        : t('shellUpdateApply');

    return (
      <div
        className="km-update-modal-backdrop"
        onClick={(event) => {
          if (event.target === event.currentTarget && canDismiss) {
            void handleDismiss();
          }
        }}
      >
        <div
          ref={modalRef}
          className={`km-update-modal km-update-modal--${status}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descId}
          tabIndex={-1}
        >
          <div className="km-update-modal__seal-wrap">
            <span
              className={`kanji-box kanji-box--acc km-update-modal__seal${showProgress ? ' is-pulsing' : ''}`}
              aria-hidden="true"
            >
              新
            </span>
            {versionBadge && <span className="km-update-modal__version">v{versionBadge}</span>}
          </div>

          <div className="km-update-modal__body">
            <h2 id={titleId} className="km-update-modal__title">
              {titleByStatus[status]}
            </h2>
            <p id={descId} className="km-update-modal__desc">
              {descByStatus[status]}
            </p>
            {status === 'available' && update?.notes && (
              <p className="km-update-modal__notes">{update.notes}</p>
            )}
          </div>

          {showProgress && (
            <progress
              className="km-update-progress km-update-progress--modal"
              aria-label={t('shellUpdateStoreProgress')}
            />
          )}

          <div className="km-update-modal__actions">
            {status === 'available' && isCwsPending ? (
              <>
                <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={handleCheck}>
                  {busy ? t('shellUpdateChecking') : t('shellUpdateCheckAction')}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={openChromeExtensionsPage}>
                  {t('shellUpdateForceChrome')}
                </button>
              </>
            ) : status === 'available' ? (
              <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={handleApply}>
                {busy ? t('shellUpdateChecking') : primaryReadyLabel}
              </button>
            ) : null}
            {status === 'available' && isCws && (isCwsPending || update?.source === 'github') && cwsStoreUrl && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={busy}
                onClick={() => openExternalUrl(cwsStoreUrl)}
              >
                {t('shellUpdateStoreListing')}
              </button>
            )}
            {status === 'available' && isDevGithubOnly && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={busy}
                onClick={() => openExternalUrl(update?.releaseUrl)}
              >
                {t('shellUpdateOnGitHub')}
              </button>
            )}
            {status === 'error' && (
              <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={handleCheck}>
                {t('shellUpdateRetry')}
              </button>
            )}
            {canDismiss && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-label={t('shellUpdateDismiss')}
                onClick={handleDismiss}
              >
                {status === 'error' ? t('shellUpdateClose') : t('shellUpdateLater')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`km-update-banner km-update-banner--${status}`}
      role="status"
      aria-live="polite"
    >
      <div className="km-update-banner__head">
        <span className="kanji-box kanji-box--acc km-update-banner__seal" aria-hidden="true">
          新
        </span>
        <div className="km-update-banner__copy">
          <strong className="km-update-banner__title">{titleByStatus[status]}</strong>
          <span className="km-update-banner__desc">{descByStatus[status]}</span>
        </div>
      </div>

      {(status === 'waiting' || status === 'installing') && (
        <progress className="km-update-progress" aria-label={t('shellUpdateProgress')} />
      )}

      <div className="km-update-banner__actions">
        {onOpenReleaseNotes && (
          <button type="button" className="btn btn--ghost btn--xs" aria-haspopup="dialog" lang={notesLabels.language} onClick={onOpenReleaseNotes}>
            {notesLabels.title}
          </button>
        )}
        {status === 'available' && isCwsPending ? (
          <>
            <button type="button" className="btn btn--primary btn--xs" disabled={busy} onClick={handleCheck}>
              {busy ? t('shellUpdateChecking') : t('shellUpdateCheckAction')}
            </button>
            <button type="button" className="btn btn--ghost btn--xs" disabled={busy} onClick={openChromeExtensionsPage}>
              {t('shellUpdateForceChrome')}
            </button>
          </>
        ) : status === 'available' ? (
          <>
            <button type="button" className="btn btn--primary btn--xs" disabled={busy} onClick={handleApply}>
              {isCws ? t('shellUpdateInstall', { version: versionBadge }) : t('shellUpdateApply')}
            </button>
            <button type="button" className="btn btn--ghost btn--xs" disabled={busy} onClick={handleCheck}>
              {busy ? '…' : t('shellUpdateCheckAction')}
            </button>
          </>
        ) : null}
        {status === 'available' && isCws && (isCwsPending || update?.source === 'github') && cwsStoreUrl && (
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            disabled={busy}
            onClick={() => openExternalUrl(cwsStoreUrl)}
          >
            {t('shellUpdateStoreListing')}
          </button>
        )}
        {status === 'available' && isDevGithubOnly && (
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            disabled={busy}
            onClick={() => openExternalUrl(update?.releaseUrl)}
          >
            {t('shellUpdateOnGitHub')}
          </button>
        )}
        {status !== 'available' && status !== 'waiting' && status !== 'installing' && (
          <button type="button" className="btn btn--ghost btn--xs" disabled={busy} onClick={handleCheck}>
            {busy ? '…' : t('shellUpdateCheckAction')}
          </button>
        )}
      </div>
    </div>
  );
}
