import { useDesktopLocale } from './locale';
import React from 'react';
import type { AggregatedCollection, AggregatedCollectionCard } from './collections-aggregator';
import type { InspectableCard } from './CardFoilModal';
import { useFoilTilt } from './useGameFeel';

type CardFilter = 'all' | 'owned' | 'missing';

interface CollectionDetailPaneProps {
  collection: AggregatedCollection | null;
  primaryAccountId: string | null;
  isMultiAccount: boolean;
  cardFilter: CardFilter;
  onChangeCardFilter: (f: CardFilter) => void;
  onInspectCard?: (card: InspectableCard) => void;
}

const CollectionCardTile: React.FC<{
  card: AggregatedCollectionCard;
  idx: number;
  series: string;
  primaryAccountId: string | null;
  isMultiAccount: boolean;
  onInspectCard?: (card: InspectableCard) => void;
}> = ({ card, idx, series, primaryAccountId, isMultiAccount, onInspectCard }) => {
  const { t } = useDesktopLocale();
  const isRareOwned = card.isOwnedCombined && (card.rarity === 'M' || card.rarity === 'L');
  const tilt = useFoilTilt<HTMLDivElement>({ maxDeg: 5, enabled: isRareOwned });
  const tileMod =
    card.rarity === 'M'
      ? card.isOwnedCombined
        ? 'collection-card-tile--mythic km-foil-card'
        : 'collection-card-tile--mythic-missing'
      : card.rarity === 'L' && card.isOwnedCombined
        ? 'collection-card-tile--legendary km-foil-card km-foil-card--legendary'
        : '';
  const tileStyle =
    card.rarity === 'M' && card.isOwnedCombined
      ? ({ '--shiny-delay': `${(idx % 6) * 0.95}s` } as React.CSSProperties)
      : undefined;

  const inspect = () => {
    if (isRareOwned && onInspectCard) {
      onInspectCard({
        name: card.name,
        rarity: card.rarity as 'M' | 'L',
        image: card.image || null,
        series,
        owners: card.ownedBy.map((o) => ({ accountName: o.accountName, spare: o.spare }))
      });
    }
  };

  return (
    <div
      ref={tilt.ref}
      className={`collection-card-tile ${card.isOwnedCombined ? 'is-owned' : 'is-missing'} ${tileMod}`}
      style={tileStyle}
      role={isRareOwned && onInspectCard ? 'button' : undefined}
      tabIndex={isRareOwned && onInspectCard ? 0 : undefined}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      onClick={inspect}
      onKeyDown={(e) => {
        if (isRareOwned && onInspectCard && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          inspect();
        }
      }}
    >
      {card.image ? (
        <img
          className="collection-card-tile__img"
          src={card.image}
          alt={card.name}
          width={36}
          height={50}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <div className="collection-card-tile__placeholder">{card.rarity}</div>
      )}

      <div className="collection-card-tile__body">
        <div className="collection-card-tile__top">
          <span className={`rarity-dot rarity-dot--${card.rarity}`} aria-hidden="true" />
          <span className="collection-card-tile__name" title={card.name}>{card.name}</span>
          {card.rarity === 'M' && card.isOwnedCombined && (
            <span className="shiny-tag shiny-tag--mythic" title={t('content.collectionDetail.mythic')}>M</span>
          )}
        </div>
        <div className="collection-card-tile__owners">
          {card.ownedBy.length > 0 ? (
            card.ownedBy.map((o) => {
              const isOther = isMultiAccount && primaryAccountId && o.accountId !== primaryAccountId;
              return (
                <span key={o.accountId} className={`owner-chip ${isOther ? 'owner-chip--other' : ''}`}>
                  {o.accountName}{o.spare > 0 ? ` ×${o.spare + 1}` : ''}
                </span>
              );
            })
          ) : (
            <span className="missing-pill">{isMultiAccount ? t('content.collectionDetail.missingEverywhere') : t('content.collectionDetail.missing')}</span>
          )}
        </div>
      </div>
    </div>
  );
};

/** Right-hand collection grid showing clean card status and owning accounts. */
export const CollectionDetailPane: React.FC<CollectionDetailPaneProps> = ({
  collection,
  primaryAccountId,
  isMultiAccount,
  cardFilter,
  onChangeCardFilter,
  onInspectCard
}) => {
  const { t, locale } = useDesktopLocale();
  if (!collection) {
    return (
      <div className="collection-detail">
        <div style={{ color: 'var(--mut)', padding: 16 }}>
          {t('content.collectionDetail.select')}
        </div>
      </div>
    );
  }

  const missingCount = collection.total - collection.combinedOwned;
  const visibleCards = collection.cards.filter((c) => {
    if (cardFilter === 'owned') return c.isOwnedCombined;
    if (cardFilter === 'missing') return !c.isOwnedCombined;
    return true;
  });

  return (
    <div className="collection-detail">
      <div key={collection.series} className="km-panel-enter" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="panel__head">
          <div>
            <h3 className="collection-detail__title">
              {collection.series}
              <span className="tag mono-num" style={{ marginLeft: 8 }}>
                {collection.combinedOwned.toLocaleString(locale)} / {collection.total.toLocaleString(locale)} ({collection.completionPct.toLocaleString(locale)}%)
              </span>
            </h3>
            <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>
              {collection.isComplete
                ? isMultiAccount
                  ? t('content.collectionDetail.completeAll')
                  : t('content.collectionDetail.complete')
                : t('content.collectionDetail.missingSummary', { count: missingCount.toLocaleString(locale) })}
            </span>
          </div>

          <div className="segmented-control">
            {(
              [
                ['all', t('content.collectionDetail.allCount', { count: collection.total.toLocaleString(locale) })],
                ['missing', t('content.collectionDetail.missingCount', { count: missingCount.toLocaleString(locale) })],
                ['owned', t('content.collectionDetail.ownedCount', { count: collection.combinedOwned.toLocaleString(locale) })]
              ] as Array<[CardFilter, string]>
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                aria-pressed={cardFilter === k}
                className={`seg-btn ${cardFilter === k ? 'is-active' : ''}`}
                onClick={() => onChangeCardFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="collection-cards-grid">
          {visibleCards.map((card, idx) => (
            <CollectionCardTile
              key={card.id}
              card={card}
              idx={idx}
              series={collection.series}
              primaryAccountId={primaryAccountId}
              isMultiAccount={isMultiAccount}
              onInspectCard={onInspectCard}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
