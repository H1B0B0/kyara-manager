import React, { useState } from 'react';
import type { AutopilotPullRecord } from '../../../types/kyara';
import { t, formatNumber } from '../../../lib/i18n';

export interface BestPullsShowcaseProps {
  pulls: AutopilotPullRecord[];
  onClear: () => void;
  compact?: boolean;
  onExpand?: () => void;
  detailsRef?: React.Ref<HTMLDivElement>;
}

const StarIcon: React.FC = () => (
  <svg
    width="10"
    height="10"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    style={{ marginRight: 4, display: 'inline-block', verticalAlign: '-1px' }}
  >
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

export const BestPullsShowcase: React.FC<BestPullsShowcaseProps> = ({ pulls, onClear, compact = false, onExpand, detailsRef }) => {
  const [filter, setFilter] = useState<'all' | 'M' | 'L' | 'E' | 'new'>('all');

  const filteredPulls = compact ? pulls.filter((p) => ['M', 'L', 'E', 'R'].includes(p.rarity))
    .sort((a, b) => b.pulledAt - a.pulledAt).slice(0, 8) : pulls.filter((p) => {
    if (filter === 'all') return true;
    if (filter === 'new') return Boolean(p.isNew);
    return p.rarity === filter;
  });

  const openWiki = (cid: number) => {
    chrome.tabs.create({ url: `https://kyara.games/wiki/${cid}` });
  };

  if (pulls.length === 0) {
    return null;
  }

  return (
    <div ref={detailsRef} tabIndex={detailsRef ? -1 : undefined} className={`card card--best-pulls${compact ? ' card--best-pulls-compact' : ''}`}>
      {compact ? <div className="drawer-pulls-heading">
        <h3>{t('panelBestPullsRecentRarePulls')}</h3>
        <button type="button" className="drawer-text-button" onClick={onExpand}>{t('panelBestPullsSeeAll')}</button>
      </div> : <>
      <div className="card__header">
        <div className="best-pulls-title-wrap">
          <span className="kanji-box kanji-box--gold" aria-hidden="true">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </span>
          <div>
            <h3 className="card__title">
              {t('bestPullsTitle')}
              {pulls.length > 0 && <span className="counter-pill">{pulls.length}</span>}
            </h3>
            <p className="card__subtitle">{t('bestPullsSubtitle')}</p>
          </div>
        </div>
        {pulls.length > 0 && (
          <button type="button" onClick={onClear} className="btn btn--ghost btn--xs">
            {t('bestPullsClear')}
          </button>
        )}
      </div>

      {/* Filter Chips */}
      {pulls.length > 0 && (
        <div className="best-pulls-filters" role="group" aria-label={t('panelBestPullsFilterPulls')}>
          <button
            type="button"
            className={`chip-filter ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            {t('bestPullsFilterAll')} ({pulls.length})
          </button>
          <button
            type="button"
            className={`chip-filter chip-filter--M ${filter === 'M' ? 'is-active' : ''}`}
            onClick={() => setFilter('M')}
          >
            <StarIcon />
            {t('bestPullsFilterMythic')} ({pulls.filter((p) => p.rarity === 'M').length})
          </button>
          <button
            type="button"
            className={`chip-filter chip-filter--L ${filter === 'L' ? 'is-active' : ''}`}
            onClick={() => setFilter('L')}
          >
            <StarIcon />
            {t('bestPullsFilterLegendary')} ({pulls.filter((p) => p.rarity === 'L').length})
          </button>
          <button
            type="button"
            className={`chip-filter chip-filter--E ${filter === 'E' ? 'is-active' : ''}`}
            onClick={() => setFilter('E')}
          >
            <StarIcon />
            {t('bestPullsFilterEpic')} ({pulls.filter((p) => p.rarity === 'E').length})
          </button>
        </div>
      )}
      </>}

      {/* Grid of Full-Bleed Kyara TCG Character Cards */}
      {filteredPulls.length === 0 ? (
        <div className="best-pulls-empty">
          <p>{t('bestPullsEmpty')}</p>
        </div>
      ) : (
        <div className="best-pulls-grid">
          {filteredPulls.map((pull, idx) => (
            <button
              type="button"
              key={`${pull.characterId}-${pull.pulledAt}-${idx}`}
              className={`pull-card pull-card--${pull.rarity}`}
              onClick={() => openWiki(pull.characterId)}
              title={t('panelBestPullsOpenOnKyara', { p1: pull.name, p2: pull.series || 'Kyara' })}
            >
              <div className="pull-card__img-placeholder" aria-hidden="true">{pull.rarity}</div>
              {pull.image && (
                <img
                  key={pull.image}
                  src={pull.image}
                  alt={pull.name}
                  className="pull-card__img"
                  loading="lazy"
                  onError={(e) => { e.currentTarget.hidden = true; }}
                />
              )}
              <span className="pull-card__scrim-top" aria-hidden="true" />
              <span className="pull-card__scrim-bottom" aria-hidden="true" />

              <span className="pull-card__top">
                <strong className="pull-card__name">{pull.name}</strong>
                <span className="pull-card__badges">
                  {!compact && pull.isNew && <span className="pull-card__new-tag">{t('bestPullsNewBadge')}</span>}
                  <span className={`pull-card__gem pull-card__gem--${pull.rarity}`} aria-label={pull.rarity}>
                    {pull.rarity}
                  </span>
                </span>
              </span>

              <span className="pull-card__bottom">
                <span className="pull-card__series">{pull.series || 'Kyara'}</span>
                {Number.isFinite(Number(pull.medianPrice)) && Number(pull.medianPrice) > 0 && (
                  <span className="pull-card__val">~{formatNumber(Math.round(Number(pull.medianPrice)))} ◆</span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
