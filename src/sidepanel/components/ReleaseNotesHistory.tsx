import { useId, type RefObject } from 'react';
import { getReleaseNotesLabels, type ReleaseNote } from '../../lib/release-notes';

interface ReleaseNotesHistoryProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  installedVersion: string;
  notes: readonly ReleaseNote[];
  language?: string;
  onClose: () => void;
}

export function ReleaseNotesHistory({ dialogRef, installedVersion, notes, language, onClose }: ReleaseNotesHistoryProps) {
  const labels = getReleaseNotesLabels(language);
  const titleId = useId();
  return (
    <dialog
      ref={dialogRef}
      className="release-notes-dialog"
      lang={labels.language}
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.stopPropagation();
      }}
    >
      <div className="release-notes-dialog__header">
        <h2 id={titleId}>{labels.title}</h2>
        <p>{labels.installedVersion(installedVersion)}</p>
      </div>
      {notes.length > 0 ? notes.map(({ version, changes }) => (
        <section key={version} className="release-notes-dialog__entry">
          <h3>v{version}</h3>
          <ul>
            {changes.map((change) => <li key={change}>{change}</li>)}
          </ul>
        </section>
      )) : <p>{labels.empty}</p>}
      <form method="dialog" className="release-notes-dialog__footer">
        <button type="submit" className="btn btn--ghost btn--sm">{labels.close}</button>
      </form>
    </dialog>
  );
}
