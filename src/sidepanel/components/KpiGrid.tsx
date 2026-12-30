import React from 'react';
import type { DashboardState } from '../../types/kyara';
import { formatNumber, t } from '../../lib/i18n';
import { useProgressPulse } from '../hooks/useProgressPulse';

export interface KpiGridProps {
  dashboard: DashboardState | null;
  maxListings: number;
  drawer?: boolean;
  isHomeTab?: boolean;
}

export const KpiGrid: React.FC<KpiGridProps> = ({ dashboard, maxListings, isHomeTab = true }) => {
  const me = dashboard?.me as any;
  const chakra = me?.chakra ?? 0;
  const chakraFmt = me?.chakra !== undefined ? formatNumber(me.chakra) : '—';
  const chakraHeld = typeof me?.chakraHeld === 'number' ? me.chakraHeld : 0;

  const freePacks = me?.freePacks ?? 0;
  const freeMax = me?.freePacksMax ?? 10;
  const bonus = me?.bonusPacks ? ` +${me.bonusPacks}` : '';
  const boosterPct = freeMax > 0 ? Math.min(100, Math.max(0, Math.round((freePacks / freeMax) * 100))) : 0;

  const listingsCount = dashboard?.activeListings?.length ?? 0;
  const listingsMax = maxListings ?? 10;
  const marketPct = listingsMax > 0 ? Math.min(100, Math.max(0, Math.round((listingsCount / listingsMax) * 100))) : 0;
  const freeSlots = Math.max(0, listingsMax - listingsCount);

  const pity = me?.pity ?? 0;
  const pityPct = Math.min(100, Math.max(0, Math.round((pity / 250) * 100)));

  const chakraPct = (chakra + chakraHeld) > 0 ? Math.min(100, Math.max(15, Math.round((chakra / (chakra + chakraHeld)) * 100))) : 100;

  const chakraPulsing = useProgressPulse(chakra);
  const packsPulsing = useProgressPulse(freePacks);
  const marketPulsing = useProgressPulse(listingsCount);
  const pityPulsing = useProgressPulse(pity);
  const dupsCount = dashboard?.duplicates?.length ?? 0;

  return (
    <>
      {/* Desktop (>= 860px) left rail KPI cards */}
      <section className="kpi-bar kpi-bar--desktop-only" aria-label={t('shellKpiLabel')}>
        <div className="kpi-card kpi-card--chakra">
          <div className="kpi-card__head">
            <span className="kpi-card__label">{t('kpiChakra')}</span>
            <span className="kpi-card__icon" aria-hidden="true">◆</span>
          </div>
          <strong className="kpi-card__value kpi-card__value--chakra">{chakraFmt} ◆</strong>
          <span className="kpi-card__sub">
            {chakraHeld > 0 ? t('shellKpiHeld', { amount: formatNumber(chakraHeld) }) : t('shellKpiBalance')}
          </span>
          <div className={`kpi-progress${chakraPulsing ? ' is-progressing' : ''}`} aria-hidden="true">
            <div className="kpi-progress__bar kpi-progress__bar--chakra" style={{ width: `${chakraPct}%` }} />
          </div>
        </div>

        <div className="kpi-card kpi-card--packs">
          <div className="kpi-card__head">
            <span className="kpi-card__label">{t('kpiBoosters')}</span>
          </div>
          <strong className="kpi-card__value">{freePacks} / {freeMax}{bonus}</strong>
          <span className={`kpi-card__sub ${me?.goldenIn !== null && me?.goldenIn !== undefined && me.goldenIn <= 1 ? 'kpi-card__sub--gold' : ''}`}>
            {me?.goldenIn !== null && me?.goldenIn !== undefined
              ? (me.goldenIn <= 1 ? t('shellKpiGolden') : t('shellKpiGoldenIn', { count: me.goldenIn }))
              : (freePacks >= freeMax ? t('shellKpiFull') : t(freePacks === 1 ? 'packFreeOne' : 'packFreeCount', { n: freePacks }))}
          </span>
          <div className={`kpi-progress${packsPulsing ? ' is-progressing' : ''}`} aria-hidden="true">
            <div className="kpi-progress__bar kpi-progress__bar--packs" style={{ width: `${boosterPct}%` }} />
          </div>
        </div>

        <div className="kpi-card kpi-card--listings">
          <div className="kpi-card__head">
            <span className="kpi-card__label">{t('kpiMarket')}</span>
          </div>
          <strong className="kpi-card__value">{listingsCount} / {listingsMax}</strong>
          <span className="kpi-card__sub">
            {t(freeSlots === 1 ? 'shellKpiFreeSlot' : 'shellKpiFreeSlots', { count: freeSlots })}
          </span>
          <div className={`kpi-progress${marketPulsing ? ' is-progressing' : ''}`} aria-hidden="true">
            <div className="kpi-progress__bar kpi-progress__bar--listings" style={{ width: `${marketPct}%` }} />
          </div>
        </div>

        <div className="kpi-card kpi-card--pity">
          <div className="kpi-card__head">
            <span className="kpi-card__label">{t('kpiPity')}</span>
          </div>
          <strong className="kpi-card__value">{pity} / 250</strong>
          <span className="kpi-card__sub">
            {pity >= 240 ? t('shellKpiPitySoon') : t('shellKpiPityGuaranteed')}
          </span>
          <div className={`kpi-progress${pityPulsing ? ' is-progressing' : ''}`} aria-hidden="true">
            <div className="kpi-progress__bar kpi-progress__bar--pity" style={{ width: `${pityPct}%` }} />
          </div>
        </div>
      </section>

      {/* Narrow (< 860px) secondary tabs: 1-line compact context strip */}
      {!isHomeTab && (
        <div className="v3-context-strip">
          <span className="v3-context-strip__chakra">
            <strong>{chakraFmt}</strong> <span aria-hidden="true">◆</span>
          </span>
          <span className="v3-context-strip__sep" aria-hidden="true">·</span>
          <span className="v3-context-strip__meta">
            {t('shellContextSummary', { listings: listingsCount, max: listingsMax, dups: formatNumber(dupsCount) })}
          </span>
        </div>
      )}
    </>
  );
};
