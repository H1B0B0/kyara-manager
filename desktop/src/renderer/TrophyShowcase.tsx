import { useDesktopLocale } from './locale';
import React, { useMemo } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import type { InspectableCard } from './CardFoilModal';
import { normalizeKyaraAssetUrl } from './dashboard-metrics';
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
  const rarityClass = item.rarity === 'M' ? 'pull-card--mythic'
    : item.rarity === 'L' ? 'pull-card--legendary km-foil-card--legendary' : '';
  const { t, locale } = useDesktopLocale();
  const tilt = useFoilTilt<HTMLButtonElement>({ maxDeg: 7 });

  return (
    <button
      ref={tilt.ref}
      type="button"
      className={`trophy-card trophy-card--${item.rarity} km-stagger-item km-foil-card ${rarityClass}`}
      style={{
        '--stagger-i': index,
        '--shiny-delay': `${(index % 4) * 1.05}s`
      } as React.CSSProperties}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      onClick={() => onInspectCard(item)}
      title={t('content.trophies.inspect', { name: item.name })}
    >
      <div className="trophy-card__placeholder" aria-hidden="true">◇</div>
      {item.image && <img key={item.image} className="trophy-card__art" src={item.image} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />}
      <span className="trophy-card__scrim-top" aria-hidden="true" />
      <span className="trophy-card__scrim-bottom" aria-hidden="true" />

      <span className="trophy-card__top">
        <span className="trophy-card__name">{item.name}</span>
        <span className={`trophy-card__gem trophy-card__gem--${item.rarity}`} aria-label={item.rarity}>
          {item.rarity}
        </span>
      </span>

      <span className="trophy-card__bottom">
        <span className="trophy-card__pack">
          {item.series || item.packName || 'Kyara'}
          {isMulti && item.accountName ? ` · ${item.accountName}` : ''}
        </span>
        {item.medianPrice ? (
          <span className="trophy-card__meta">~{Math.round(item.medianPrice).toLocaleString(locale)} ◆</span>
        ) : null}
      </span>
    </button>
  );
};

/** Shows up to four rare pulls for the selected account or the combined view. */
export const TrophyShowcase: React.FC<TrophyShowcaseProps> = ({ accounts, onInspectCard, onOpenActivity }) => {
  const { t } = useDesktopLocale();
  const isMulti = accounts.length >= 2;

  const trophies = useMemo<RarePullItem[]>(() => {
    const merged: RarePullItem[] = [];
    for (const snap of accounts) {
      const pulls = snap.bestPulls.length ? snap.bestPulls : snap.dashboard?.bestPulls || [];
      for (const p of pulls) {
        if (p?.rarity !== 'M' && p?.rarity !== 'L' && p?.rarity !== 'E' && p?.rarity !== 'R') continue;
        merged.push({
          key: `${snap.account.id}-${p.characterId}-${p.pulledAt}`,
          name: String(p.name || t('content.trophies.fallback')),
          rarity: p.rarity,
          image: normalizeKyaraAssetUrl(p.image),
          medianPrice: typeof p.medianPrice === 'number' ? p.medianPrice : null,
          packName: p.packName || null,
          series: p.series || null,
          accountName: isMulti ? snap.account.name : null,
          pulledAt: Number(p.pulledAt || 0)
        });
      }
    }
    const rarityOrder = { M: 0, L: 1, E: 2, R: 3 };
    const sorted = merged.sort((a, b) => rarityOrder[a.rarity] - rarityOrder[b.rarity] || b.pulledAt - a.pulledAt);
    const featured = sorted.filter((card, index) => sorted.findIndex((other) => other.rarity === card.rarity) === index);
    return [...featured, ...sorted.filter((card) => !featured.includes(card))].slice(0, 4);
  }, [accounts, isMulti, t]);

  if (trophies.length === 0) return null;

  return (
    <section className="trophy-showcase" aria-label={t('content.trophies.label')}>
      <div className="trophy-showcase__head">
        <div className="trophy-showcase__title-wrap">
          <h2 className="trophy-showcase__title">
            <Sparkles size={15} color="var(--gold)" aria-hidden="true" />
            {t('content.trophies.title')}
          </h2>
          <span className="trophy-showcase__hint">{t('content.trophies.hint')}</span>
        </div>
        <button type="button" className="bento-link-btn" onClick={onOpenActivity} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          {t('content.trophies.all')} <ArrowRight size={13} aria-hidden="true" />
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
