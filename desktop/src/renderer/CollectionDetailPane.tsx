import React from 'react';
import type { AggregatedCollection } from './collections-aggregator';

type CardFilter = 'all' | 'owned' | 'missing';

interface CollectionDetailPaneProps {
  collection: AggregatedCollection | null;
  primaryAccountId: string | null;
  isMultiAccount: boolean;
  cardFilter: CardFilter;
  onChangeCardFilter: (f: CardFilter) => void;
}

/** Right-hand collection grid showing clean card status and owning accounts. */
export const CollectionDetailPane: React.FC<CollectionDetailPaneProps> = ({
  collection,
  primaryAccountId,
  isMultiAccount,
  cardFilter,
  onChangeCardFilter
}) => {
  if (!collection) {
    return (
      <div className="collection-detail">
        <div style={{ color: 'var(--mut)', padding: 16 }}>
          Sélectionne une collection à gauche pour voir les cartes.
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
                {collection.combinedOwned} / {collection.total} ({collection.completionPct}%)
              </span>
            </h3>
            <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>
              {collection.isComplete
                ? isMultiAccount
                  ? 'Complète à 100 % sur l’ensemble des comptes inclus.'
                  : 'Complète à 100 %.'
                : `Manque ${missingCount} carte(s).`}
            </span>
          </div>

          <div className="segmented-control">
            {(
              [
                ['all', `Toutes (${collection.total})`],
                ['missing', `Manquantes (${missingCount})`],
                ['owned', `Possédées (${collection.combinedOwned})`]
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
          {visibleCards.map((card, idx) => {
            const tileMod =
              card.rarity === 'M'
                ? card.isOwnedCombined
                  ? 'collection-card-tile--mythic'
                  : 'collection-card-tile--mythic-missing'
                : card.rarity === 'L' && card.isOwnedCombined
                  ? 'collection-card-tile--legendary'
                  : '';
            const tileStyle =
              card.rarity === 'M' && card.isOwnedCombined
                ? ({ '--shiny-delay': `${(idx % 6) * 0.95}s` } as React.CSSProperties)
                : undefined;

            return (
              <div
                key={card.id}
                className={`collection-card-tile ${card.isOwnedCombined ? 'is-owned' : 'is-missing'} ${tileMod}`}
                style={tileStyle}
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
                      <span className="shiny-tag shiny-tag--mythic" title="Carte Mythique">M</span>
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
                      <span className="missing-pill">{isMultiAccount ? 'Manquante partout' : 'Manquante'}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
