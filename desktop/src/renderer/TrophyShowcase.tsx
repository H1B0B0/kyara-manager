import { useMemo, type CSSProperties } from 'react';
import { ArrowRight } from 'lucide-react';
import { CardThumbnail } from './CardThumbnail';
import type { AccountSnapshot } from '../shared/types';
import type { InspectableCard } from './CardFoilModal';
import { normalizeKyaraAssetUrl } from './dashboard-metrics';
import { useDesktopLocale } from './locale';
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

const tierNames = { M: 'mythic', L: 'legendary', E: 'epic', R: 'rare' };

function TrophyCard({ item, index, onInspectCard }: {
  item: RarePullItem;
  index: number;
  onInspectCard: (card: InspectableCard) => void;
}) {
  const { t, locale } = useDesktopLocale();
  const tilt = useFoilTilt({ maxDeg: 5 });
  const tier = t('content.foil.' + tierNames[item.rarity]).toLocaleLowerCase(locale);
  const source = item.series || item.packName;
  return (
    <button
      {...tilt}
      type="button"
      className="trophy-card km-stagger-item km-foil-card"
      style={{ '--stagger-i': index } as CSSProperties}
      title={[t('content.trophies.inspect', { name: item.name }), source, item.accountName].filter(Boolean).join(' · ')}
      onClick={() => onInspectCard(item)}
    >
      <CardThumbnail name={item.name} image={item.image} />
      <span className="trophy-card__copy">
        <b>{item.name}</b>
        {(item.accountName || source) && <small>{item.accountName || source}</small>}
        <small>
          <span className="trophy-card__tier">{tier.charAt(0).toLocaleUpperCase(locale) + tier.slice(1)}</span>
          {item.medianPrice ? ` · ~${Math.round(item.medianPrice).toLocaleString(locale)} ◆` : ''}
        </small>
      </span>
    </button>
  );
}

export function TrophyShowcase({ accounts, onInspectCard, onOpenActivity }: TrophyShowcaseProps) {
  const { t } = useDesktopLocale();
  const trophies = useMemo(() => {
    const merged: RarePullItem[] = [];
    for (const snap of accounts) {
      const pulls = snap.bestPulls.length ? snap.bestPulls : snap.dashboard?.bestPulls || [];
      for (const p of pulls) {
        if (!Object.hasOwn(tierNames, p?.rarity)) continue;
        merged.push({
          key: `${snap.account.id}-${p.characterId ?? p.name}-${p.pullId ?? p.pulledAt}-${p.occurrenceIndex ?? 0}`,
          name: String(p.name || t('content.trophies.fallback')),
          rarity: p.rarity,
          image: normalizeKyaraAssetUrl(p.image),
          medianPrice: typeof p.medianPrice === 'number' ? p.medianPrice : null,
          packName: p.packName || null,
          series: p.series || null,
          accountName: accounts.length > 1 ? snap.account.name : null,
          pulledAt: Number(p.pulledAt || 0)
        });
      }
    }
    return merged.sort((a, b) => b.pulledAt - a.pulledAt).slice(0, 4);
  }, [accounts, t]);

  if (!trophies.length) return null;
  return (
    <section className="trophy-showcase" aria-label={t('content.trophies.title')}>
      <div className="trophy-showcase__head">
        <h2>{t('content.trophies.title')}</h2>
        <button type="button" className="dashboard-link" onClick={onOpenActivity}>
          {t('content.trophies.all')} <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="trophy-strip">
        {trophies.map((item, index) => (
          <TrophyCard key={item.key} item={item} index={index} onInspectCard={onInspectCard} />
        ))}
      </div>
    </section>
  );
}
