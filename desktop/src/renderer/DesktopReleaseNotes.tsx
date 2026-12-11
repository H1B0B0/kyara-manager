import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, X } from 'lucide-react';
import { getReleaseNotes, getReleaseNotesLabels, hasUnreadReleaseNotes } from '../../../src/lib/release-notes';
import { useDesktopLocale } from './locale';
import { useDialogA11y } from './useUiPolish';
import './styles/release-notes.css';

const SEEN_VERSION_KEY = 'km-desktop-release-notes-seen';

function readSeenVersion(): string | null {
  try {
    return localStorage.getItem(SEEN_VERSION_KEY);
  } catch {
    return null;
  }
}

export function DesktopReleaseNotes({
  installedVersion,
  onOpenChange
}: {
  installedVersion: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const [isOpen, setOpen] = useState(false);
  const [seenVersion, setSeenVersion] = useState(readSeenVersion);
  const { language } = useDesktopLocale();
  const notes = getReleaseNotes('desktop', installedVersion, language);
  const labels = getReleaseNotesLabels(language);
  const titleId = useId();
  const close = () => {
    setOpen(false);
    onOpenChange?.(false);
  };
  const dialogRef = useDialogA11y(close, isOpen);
  const unread = hasUnreadReleaseNotes(notes, seenVersion);
  const title = unread ? labels.unreadTitle : labels.title;

  useEffect(() => () => onOpenChange?.(false), [onOpenChange]);

  function openNotes() {
    setOpen(true);
    onOpenChange?.(true);
    if (!unread) return;
    const latestVersion = notes[0].version;
    setSeenVersion(latestVersion);
    try {
      localStorage.setItem(SEEN_VERSION_KEY, latestVersion);
    } catch {
      // The indicator can still be cleared for the current session.
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn btn--sm btn--ghost desktop-release-notes-trigger"
        title={title}
        lang={language}
        aria-label={`${title} — v${installedVersion}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={openNotes}
      >
        <FileText size={13} aria-hidden="true" />
        <span className="topbar__version">v{installedVersion}</span>
        {unread && <span className="desktop-release-notes-trigger__dot" aria-hidden="true" />}
      </button>

      {isOpen && createPortal(
        <div className="modal-backdrop" onClick={close}>
          <div
            className="modal-card desktop-release-notes"
            ref={dialogRef}
            role="dialog"
            lang={language}
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="desktop-release-notes__head">
              <h2 id={titleId}>{labels.title}</h2>
              <button
                type="button"
                className="btn btn--sm btn--ghost"
                aria-label={labels.closeNotes}
                onClick={close}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div
              className="desktop-release-notes__history"
              role="region"
              aria-label={labels.history}
              tabIndex={0}
            >
              {notes.map(({ version, changes }) => (
                <section key={version} className="desktop-release-notes__entry">
                  <h3>{labels.version(version)}</h3>
                  <ul>
                    {changes.map((change) => <li key={change}>{change}</li>)}
                  </ul>
                </section>
              ))}
              {notes.length === 0 && <p>{labels.empty}</p>}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
