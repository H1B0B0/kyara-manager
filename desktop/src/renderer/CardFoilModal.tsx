import { useDesktopLocale } from './locale';
import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import { useDialogA11y } from './useUiPolish';
import { useFoilTilt } from './useGameFeel';

export interface InspectableCard {
  name: string;
  rarity: 'M' | 'L' | 'E' | 'R';
  image?: string | null;
  medianPrice?: number | null;
  packName?: string | null;
  series?: string | null;
  accountName?: string | null;
  owners?: Array<{ accountName: string; spare: number }>;
}

interface CardFoilModalProps {
  card: InspectableCard | null;
  gallery?: InspectableCard[];
  onSelectCard?: (card: InspectableCard) => void;
  onClose: () => void;
}

function findGalleryIndex(gallery: InspectableCard[], card: InspectableCard | null): number {
  if (!card || gallery.length === 0) return -1;
  const exact = gallery.findIndex(
    (item) =>
      item.name === card.name &&
      item.rarity === card.rarity &&
      (item.accountName || '') === (card.accountName || '')
  );
  if (exact >= 0) return exact;
  return gallery.findIndex((item) => item.name === card.name && item.rarity === card.rarity);
}

/** Floating frameless 3D holographic card inspection stage with keyboard gallery navigation. */
export const CardFoilModal: React.FC<CardFoilModalProps> = ({
  card,
  gallery = [],
  onSelectCard,
  onClose
}) => {
  const { t, locale } = useDesktopLocale();
  const modalRef = useDialogA11y(onClose, Boolean(card));
  const tilt = useFoilTilt<HTMLDivElement>({ maxDeg: 14, enabled: Boolean(card) });
  const [sheenBurst, setSheenBurst] = useState(false);

  const currentIdx = findGalleryIndex(gallery, card);
  const hasGallery = gallery.length > 1 && currentIdx >= 0 && Boolean(onSelectCard);

  const stepCard = (delta: -1 | 1) => {
    if (!hasGallery || !onSelectCard) return;
    const nextIdx = (currentIdx + delta + gallery.length) % gallery.length;
    setSheenBurst(true);
    onSelectCard(gallery[nextIdx]);
  };

  useEffect(() => {
    if (!card) return;
    setSheenBurst(true);
  }, [card?.name, card?.rarity, card?.accountName]);

  useEffect(() => {
    if (!sheenBurst) return;
    const t = window.setTimeout(() => setSheenBurst(false), 920);
    return () => window.clearTimeout(t);
  }, [sheenBurst]);

  useEffect(() => {
    if (!card || !hasGallery || !onSelectCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (currentIdx - 1 + gallery.length) % gallery.length;
        setSheenBurst(true);
        onSelectCard(gallery[nextIdx]);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextIdx = (currentIdx + 1) % gallery.length;
        setSheenBurst(true);
        onSelectCard(gallery[nextIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [card, currentIdx, gallery, hasGallery, onSelectCard]);

  if (!card) return null;

  const rarityPillClass =
    card.rarity === 'M'
      ? 'shiny-pill--mythic'
      : card.rarity === 'L'
        ? 'shiny-pill--legendary'
        : card.rarity === 'E'
          ? 'shiny-pill--epic'
          : 'shiny-pill--rare';
  const sceneRarityClass =
    card.rarity === 'M'
      ? 'foil-scene--mythic'
      : card.rarity === 'L'
        ? 'foil-scene--legendary'
        : card.rarity === 'E'
          ? 'foil-scene--epic'
          : 'foil-scene--rare';
  const rarityLabel =
    card.rarity === 'M'
      ? t('content.foil.mythic')
      : card.rarity === 'L'
        ? t('content.foil.legendary')
        : card.rarity === 'E'
          ? t('content.foil.epic')
          : t('content.foil.rare');

  return (
    <div className="foil-backdrop modal-backdrop" onClick={onClose}>
      <button
        type="button"
        className="foil-close-float"
        onClick={onClose}
        aria-label={t('content.foil.close')}
      >
        <X size={16} aria-hidden="true" />
      </button>

      <div
        ref={modalRef}
        className={`foil-scene ${sceneRarityClass}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="foil-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="foil-stage-wrap">
          {hasGallery && (
            <button
              type="button"
              className="foil-nav-btn"
              onClick={() => stepCard(-1)}
              aria-label={t('content.foil.previous')}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
          )}

          <div className="foil-stage-aura-host">
            <div className={`foil-aura foil-aura--${card.rarity}`} aria-hidden="true">
              {card.rarity === 'M' ? (
                <>
                  <span className="foil-aura__orb foil-aura__orb--warm" />
                  <span className="foil-aura__orb foil-aura__orb--cool" />
                </>
              ) : (
                <span className="foil-aura__glow" />
              )}
            </div>

            <div
              ref={tilt.ref}
              className={`foil-stage ${sheenBurst ? 'is-sheen-burst' : ''}`}
              onPointerMove={tilt.onPointerMove}
              onPointerLeave={tilt.onPointerLeave}
              onClick={() => setSheenBurst(true)}
              title={t('content.foil.reflect')}
            >
              <div className="foil-stage__fallback" aria-hidden="true">{card.rarity}</div>
              {card.image && (
                <img key={card.image} className="foil-stage__img" src={card.image} alt={card.name} draggable={false}
                  onError={(event) => { event.currentTarget.hidden = true; }} />
              )}
              <div className="foil-stage__scrim-top" aria-hidden="true" />
              <div className="foil-stage__scrim-bottom" aria-hidden="true" />
              <div className="foil-stage__hud-top">
                <span className="foil-stage__hud-name">{card.name}</span>
                <span className={`trophy-card__gem trophy-card__gem--${card.rarity}`}>{card.rarity}</span>
              </div>
              <div className="foil-stage__hud-bottom">
                <span className="foil-stage__hud-series">{card.series || card.packName || 'Kyara'}</span>
                {card.medianPrice ? (
                  <span className="foil-stage__hud-price mono-num">~{card.medianPrice.toLocaleString(locale)} ◆</span>
                ) : null}
              </div>
              <div className="foil-stage__holo" aria-hidden="true" />
              <div className="foil-stage__sheen" aria-hidden="true" />
              <div className="foil-stage__glare" aria-hidden="true" />
            </div>
          </div>

          {hasGallery && (
            <button
              type="button"
              className="foil-nav-btn"
              onClick={() => stepCard(1)}
              aria-label={t('content.foil.next')}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="foil-caption">
          <div className="foil-caption__badges">
            <span className={`shiny-pill ${rarityPillClass}`}>
              <Sparkles size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} aria-hidden="true" />
              {rarityLabel}
            </span>
            {hasGallery && (
              <span className="foil-caption__counter mono-num">
                {currentIdx + 1} / {gallery.length}
              </span>
            )}
          </div>

          <h3 id="foil-modal-title" className="foil-modal__name">{card.name}</h3>

          <div className="foil-modal__meta">
            {card.medianPrice ? (
              <b className="mono-num" style={{ color: 'var(--gold)' }}>{card.medianPrice.toLocaleString(locale)} ◆</b>
            ) : null}
            {card.packName && card.packName !== card.series && <span>{card.packName}</span>}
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

          <span className="foil-modal__hint">
            {hasGallery
              ? t('content.foil.galleryHint')
              : t('content.foil.cardHint')}
          </span>
        </div>
      </div>
    </div>
  );
};
