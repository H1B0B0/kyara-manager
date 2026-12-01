import React, { useMemo } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import type { InspectableCard } from './CardFoilModal';
import { useFoilTilt } from './useGameFeel';

interface TrophyShowcaseProps {
  accounts: AccountSnapshot[];
  onInspectCard: (card: InspectableCard) => void;
  onOpenActivity: () => void;
}

interface RarePullItem extends InspectableCard {
  key: string;
  pulledAt: number;
}

const TrophyCardButton: React.FC<{
  item: RarePullItem;
  index: number;
  isMulti: boolean;
  onInspectCard: (card: InspectableCard) => void;
}> = ({ item, index, isMulti, onInspectCard }) => {
  const isMythic = item.rarity === 'M';
  const tilt = useFoilTilt<HTMLButtonElement>({ maxDeg: 6 });

  return (
    <button
      ref={tilt.ref}
      type="button"
      className={`trophy-card km-stagger-item km-foil-card ${isMythic ? 'pull-card--mythic' : 'pull-card--legendary km-foil-card--legendary'}`}
      style={{
        '--stagger-i': index,
        ...(isMythic ? { '--shiny-delay': `${(index % 6) * 1.05}s` } : {})
      } as React.CSSProperties}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      onClick={() => onInspectCard(item)}
      title={`Inspecter ${item.name}`}
    >
      {item.image ? (
        <img className="trophy-card__art" src={item.image} alt={item.name} width={44} height={62} loading="lazy" />
      ) : (
        <div className="trophy-card__placeholder">{item.rarity}</div>
      )}
      <div className="trophy-card__body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
          <span className={`rarity-dot rarity-dot--${item.rarity}`} aria-hidden="true" />
          <span className="trophy-card__name">{item.name}</span>
        </div>
        <span className="trophy-card__meta">
          {item.medianPrice ? `${item.medianPrice.toLocaleString('fr-FR')} ◆` : isMythic ? 'Mythique' : 'Légendaire'}
        </span>
        <span className="trophy-card__pack">
          {item.packName || 'Booster'}
          {isMulti && item.accountName ? ` · ${item.accountName}` : ''}
        </span>
      </div>
    </button>
  );
};

/** Stage-lit vault strip showcasing the latest Mythic & Legendary pulls across accounts. */
export const TrophyShowcase: React.FC<TrophyShowcaseProps> = ({ accounts, onInspectCard, onOpenActivity }) => {
  const isMulti = accounts.length >= 2;

  const trophies = useMemo<RarePullItem[]>(() => {
    const merged: RarePullItem[] = [];
    for (const snap of accounts) {
      const pulls = snap.bestPulls.length ? snap.bestPulls : snap.dashboard?.bestPulls || [];
      for (const p of pulls) {
        if (p?.rarity !== 'M' && p?.rarity !== 'L') continue;
        merged.push({
          key: `${snap.account.id}-${p.characterId}-${p.pulledAt}`,
          name: String(p.name || 'Carte rare'),
          rarity: p.rarity,
          image: p.image || null,
          medianPrice: typeof p.medianPrice === 'number' ? p.medianPrice : null,
          packName: p.packName || null,
          accountName: snap.account.name,
          pulledAt: Number(p.pulledAt || 0)
        });
      }
    }
    return merged
      .sort((a, b) => (a.rarity === b.rarity ? b.pulledAt - a.pulledAt : a.rarity === 'M' ? -1 : 1))
      .slice(0, 6);
  }, [accounts]);

  if (trophies.length === 0) return null;

  return (
    <section className="trophy-showcase" aria-label="Vitrine des derniers gros drops">
      <div className="trophy-showcase__head">
        <h2 className="trophy-showcase__title">
          <Sparkles size={14} color="var(--gold)" aria-hidden="true" />
          Vitrine des Trophées
        </h2>
        <button type="button" className="btn btn--sm btn--ghost" onClick={onOpenActivity}>
          Voir tous les drops <ArrowRight size={12} aria-hidden="true" />
        </button>
      </div>
      <div className="trophy-strip">
        {trophies.map((item, idx) => (
          <TrophyCardButton
            key={item.key}
            item={item}
            index={idx}
            isMulti={isMulti}
            onInspectCard={onInspectCard}
          />
        ))}
      </div>
    </section>
  );
};
