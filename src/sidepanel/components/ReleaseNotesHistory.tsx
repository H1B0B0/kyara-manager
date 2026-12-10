import { useId, type RefObject } from 'react';
import type { ReleaseNote } from '../../lib/release-notes';

interface ReleaseNotesHistoryProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  installedVersion: string;
  notes: readonly ReleaseNote[];
  onClose: () => void;
}

export function ReleaseNotesHistory({ dialogRef, installedVersion, notes, onClose }: ReleaseNotesHistoryProps) {
  const titleId = useId();
  return (
    <dialog
      ref={dialogRef}
      className="release-notes-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.stopPropagation();
      }}
    >
      <div className="release-notes-dialog__header">
        <h2 id={titleId}>Notes de mise à jour</h2>
        <p>Version installée · v{installedVersion}</p>
      </div>
      {notes.length > 0 ? notes.map(({ version, changes }) => (
        <section key={version} className="release-notes-dialog__entry">
          <h3>v{version}</h3>
          <ul>
            {changes.map((change) => <li key={change}>{change}</li>)}
          </ul>
        </section>
      )) : <p>Aucune note disponible pour cette version.</p>}
      <form method="dialog" className="release-notes-dialog__footer">
        <button type="submit" className="btn btn--ghost btn--sm">Fermer</button>
      </form>
    </dialog>
  );
}
