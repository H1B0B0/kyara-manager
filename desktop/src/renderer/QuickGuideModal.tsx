import React from 'react';
import { HelpCircle, Layers, PlayCircle, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { useDialogA11y } from './useUiPolish';

interface QuickGuideModalProps {
  onClose: () => void;
}

/** Accessible 30-second guide aligned with the unified plain-French vocabulary. */
export const QuickGuideModal: React.FC<QuickGuideModalProps> = ({ onClose }) => {
  const dialogRef = useDialogA11y(onClose);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card guide-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel__head">
          <h3 id="quick-guide-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <HelpCircle size={17} color="var(--cyan)" aria-hidden="true" /> Guide rapide — En 30 secondes
          </h3>
          <button type="button" className="btn btn--sm" onClick={onClose} aria-label="Fermer le guide">
            <X size={13} aria-hidden="true" />
          </button>
        </div>

        <div className="guide-grid">
          <div className="guide-item">
            <b><PlayCircle size={14} color="var(--ok)" aria-hidden="true" /> 1. Les 3 façons d'utiliser un compte</b>
            <p>
              • <b>Arrière-plan</b> : le bot gère ton compte discrètement sans afficher le site.<br />
              • <b>Ouvrir Kyara (Avec outils)</b> : affiche le site Kyara + ton panneau d'outils à droite.<br />
              • <b>Jeu libre</b> : met le bot en pause pour jouer manuellement.
            </p>
          </div>

          <div className="guide-item">
            <b><ShieldCheck size={14} color="var(--gold)" aria-hidden="true" /> 2. Les 3 profils du Pilote auto</b>
            <p>
              • <b>Prudent (Recommandé)</b> : ouvre les boosters, vend tes doublons et farme les tickets — sans jamais dépenser de Chakra.<br />
              • <b>Complet (+ Flips)</b> : active aussi l'achat-revente automatique.<br />
              • <b>Observation</b> : simule tout sans rien vendre ni acheter.
            </p>
          </div>

          <div className="guide-item">
            <b><SlidersHorizontal size={14} color="var(--acc)" aria-hidden="true" /> 3. Réglages avancés &amp; Préférences</b>
            <p>
              Clique sur <b>Réglages</b> sur un compte pour affiner les raretés, la Renaissance ou ta réserve de Chakra, et sur <b>Préférences</b> en haut pour l'Anti-Veille et Discord.
            </p>
          </div>

          <div className="guide-item">
            <b><Layers size={14} color="var(--purple)" aria-hidden="true" /> 4. Collection multi-comptes</b>
            <p>
              Dans l'onglet <b>Collections</b>, vois en un coup d'œil quelles séries atteignent 100 % en additionnant tous tes comptes et quel compte possède chaque carte.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--primary" onClick={onClose}>C'est compris !</button>
        </div>
      </div>
    </div>
  );
};
