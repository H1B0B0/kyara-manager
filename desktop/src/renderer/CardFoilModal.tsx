import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { useDialogA11y } from './useUiPolish';
import { useFoilTilt } from './useGameFeel';

export interface InspectableCard {
  name: string;
  rarity: 'M' | 'L';
  image?: string | null;
  medianPrice?: number | null;
  packName?: string | null;
  series?: string | null;
  accountName?: string | null;
  owners?: Array<{ accountName: string; spare: number }>;
}

interface CardFoilModalProps {
  card: InspectableCard | null;
  onClose: () => void;
}

/** Dark-velvet Kyara-inspired 3D holographic foil card inspection lightbox. */
export const CardFoilModal: React.FC<CardFoilModalProps> = ({ card, onClose }) => {
  const modalRef = useDialogA11y(onClose, Boolean(card));
  const tilt = useFoilTilt<HTMLDivElement>({ maxDeg: 12, enabled: Boolean(card) });

  if (!card) return null;

  const isMythic = card.rarity === 'M';

  return (
    <div className="foil-backdrop modal-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        className={`foil-modal modal-card ${isMythic ? 'foil-modal--mythic' : 'foil-modal--legendary'}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="foil-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="foil-modal__top">
          <span className={`shiny-pill ${isMythic ? 'shiny-pill--mythic' : 'shiny-pill--legendary'}`}>
            <Sparkles size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} aria-hidden="true" />
            {isMythic ? 'MYTHIQUE' : 'LÉGENDAIRE'}
          </span>
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={onClose}
            aria-label="Fermer l'aperçu de carte"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <div
          ref={tilt.ref}
          className="foil-stage"
          onPointerMove={tilt.onPointerMove}
          onPointerLeave={tilt.onPointerLeave}
        >
          {card.image ? (
            <img className="foil-stage__img" src={card.image} alt={card.name} />
          ) : (
            <div className="foil-stage__fallback">{card.rarity}</div>
          )}
          <div className="foil-stage__holo" aria-hidden="true" />
          <div className="foil-stage__glare" aria-hidden="true" />
        </div>

        <div className="foil-modal__info">
          <h3 id="foil-modal-title" className="foil-modal__name">{card.name}</h3>
          <div className="foil-modal__meta">
            {card.medianPrice ? (
              <b className="mono-num" style={{ color: 'var(--gold)' }}>{card.medianPrice.toLocaleString('fr-FR')} ◆</b>
            ) : null}
            {card.packName && <span>{card.packName}</span>}
            {card.series && <span>{card.series}</span>}
            {card.accountName && <span className="owner-chip">{card.accountName}</span>}
          </div>
          {card.owners && card.owners.length > 0 && (
            <div className="foil-modal__meta" style={{ marginTop: 2 }}>
              {card.owners.map((o) => (
                <span key={o.accountName} className="owner-chip">
                  {o.accountName}{o.spare > 0 ? ` ×${o.spare + 1}` : ''}
                </span>
              ))}
            </div>
          )}
          <span className="foil-modal__hint">Déplace le curseur sur la carte pour admirer le reflet</span>
        </div>
      </div>
    </div>
  );
};
