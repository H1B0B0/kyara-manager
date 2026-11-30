import React from 'react';
import { MessageSquareHeart, Moon, RefreshCw, X } from 'lucide-react';
import type { DesktopConfig, UpdaterStatus } from '../shared/types';
import { useDialogA11y } from './useUiPolish';

interface PreferencesModalProps {
  appVersion: string;
  config: DesktopConfig;
  updater: UpdaterStatus;
  onTogglePreventSleep: (next: boolean) => void;
  onOpenDiscord: () => void;
  onCheckUpdates: () => void;
  onClose: () => void;
}

/** Centralized preferences dialog (Anti-Sleep, Discord sharing, App Updates & Version). */
export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  appVersion,
  config,
  updater,
  onTogglePreventSleep,
  onOpenDiscord,
  onCheckUpdates,
  onClose
}) => {
  const dialogRef = useDialogA11y(onClose);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card prefs-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prefs-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel__head">
          <h3 id="prefs-modal-title">Préférences de l'application</h3>
          <button type="button" className="btn btn--sm" onClick={onClose} aria-label="Fermer les préférences">
            <X size={13} aria-hidden="true" />
          </button>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b><Moon size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />Anti-Veille Nuit</b>
            <span>Empêche macOS / Windows de suspendre le bot quand l'écran s'éteint.</span>
          </div>
          <button
            type="button"
            aria-pressed={Boolean(config.preventSleep)}
            className={`pill ${config.preventSleep ? 'pill--ok' : ''}`}
            onClick={() => onTogglePreventSleep(!config.preventSleep)}
          >
            {config.preventSleep ? 'Actif' : 'Désactivé'}
          </button>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b><MessageSquareHeart size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />Partage Discord (#drop)</b>
            <span>
              {config.discord?.enabled
                ? 'Actif — publie automatiquement tes drops rares sur Discord.'
                : 'Désactivé — annonce automatiquement tes Mythiques / Légendaires.'}
            </span>
          </div>
          <button type="button" className="btn btn--sm" onClick={onOpenDiscord}>
            Configurer…
          </button>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b>Mises à jour <span className="topbar__badge" style={{ marginLeft: 6 }}>v{appVersion}</span></b>
            <span>{updater.message || 'Vérification automatique active en arrière-plan.'}</span>
          </div>
          <button type="button" className="btn btn--sm" onClick={onCheckUpdates}>
            <RefreshCw size={12} aria-hidden="true" /> Vérifier
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--primary" onClick={onClose}>Fermer</button>
        </div>
      </div>
    </div>
  );
};
