import React, { useState } from 'react';
import type { BoosterRecommendations, BoosterPack, RenaissanceSummary } from '../../../types/kyara';
import type { KyaraSettings } from '../../../types/settings';
import { t } from '../../../lib/i18n';
import { sendCommand } from '../../hooks/useDashboard';

export interface BoostersTabProps {
  boosters?: BoosterRecommendations;
  settings?: KyaraSettings;
  renaissance?: RenaissanceSummary;
  onToast: (msg: string) => void;
  onRefresh: () => void;
}

export const BoostersTab: React.FC<BoostersTabProps> = ({ boosters, settings, renaissance, onToast, onRefresh }) => {
  const [openingId, setOpeningId] = useState<string | null>(null);

  const recNew = boosters?.recommendedNew;
  const recEv = boosters?.recommendedEv;
  const recGolden = boosters?.recommendedGolden;
  const recRen = boosters?.recommendedRenaissance;
  const isPityNear = boosters?.isPityNear;
  const isGoldenNext = Boolean(boosters?.isGoldenNext && recGolden);
  const pityTarget = boosters?.recommendedPity?.name || recNew?.name || t('panelBoostersPackWithTheMostMythics');
  const focusRarities = renaissance?.focusRarities?.length
    ? renaissance.focusRarities
    : (settings?.renaissanceTargetRarities || ['C', 'U', 'R']);

  const handleOpenPack = async (pack: BoosterPack, count = 1) => {
    setOpeningId(pack.packId);
    onToast(t('panelBoostersOpeningLive', { p1: pack.name, p2: count }));
    const res = await sendCommand({
      type: 'km:cmd:open-pack',
      packId: pack.packId,
      packName: pack.name,
      count
    });
    setOpeningId(null);
    if (res?.ok) {
      onToast(t('panelBoostersBoosterOpenedLive', { p1: pack.name }));
      onRefresh();
    } else {
      onToast(res?.error || t('panelAutopilotCouldNotOpenPack'));
    }
  };

  return (
    <section className="tab-panel is-active">
      {/* Golden Pack Sniper Banner */}
      {isGoldenNext && recGolden && (
        <div className="golden-banner" role="status">
          <span className="kanji-box kanji-box--gold" aria-hidden="true">金</span>
          <div className="golden-banner__content">
            <strong className="golden-banner__title">{t('panelBoostersGoldenPackReady')}</strong>
            <p className="golden-banner__desc">
              {recGolden.name} <span className="font-mono">{t('panelBoostersEv')}{recGolden.expectedChakraValue} ◆)</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenPack(recGolden, 1)}
            disabled={openingId === recGolden.packId || !recGolden.canOpenNow}
            className="btn btn--primary btn--xs golden-banner__btn"
          >
            {openingId === recGolden.packId ? t('panelAutopilotOpening') : t('panelBoostersOpenTheGoldenPack')}
          </button>
        </div>
      )}

      {/* Pity Sniper Alert */}
      {isPityNear && (
        <div className="pity-banner">
          <div className="pity-banner__icon">
            <span className="kanji-box kanji-box--gold" aria-hidden="true">神</span>
          </div>
          <div className="pity-banner__content">
            <strong className="pity-banner__title">{t('panelBoostersMythicPityImminent')}</strong>
            <p className="pity-banner__desc">
              {t('panelBoostersOptimizedPriorityTarget')} <strong>{pityTarget}</strong>{t('panelBoostersOpenThisPackToImproveYourChances')}
            </p>
          </div>
        </div>
      )}

      {/* Renaissance Focus Priority Pack Card */}
      {settings?.renaissanceFocusEnabled && recRen && (
        <div className="card card--renaissance-pack" style={{ marginBottom: '12px' }}>
          <div className="card__header">
            <div className="tile-head">
              <span className="kanji-box kanji-box--acc" aria-hidden="true">転</span>
              <div>
                <span className="renaissance-badge">{t('panelBoostersRebirthFocus')}</span>
                <h3 className="card__title" style={{ marginTop: '4px' }}>
                  {t('panelBoostersPriorityPack')} {recRen.name}
                </h3>
                <p className="card__desc">
                  +{recRen.expectedRenaissanceCards ?? 0} {t('panelBoostersCards')} {focusRarities.join('/')} {t('panelBoostersPack')} {recRen.completionPct}{t('panelBoostersComplete')}
                </p>
              </div>
            </div>
          </div>
          <div className="booster-progress-track">
            <div className="booster-progress-bar" style={{ width: `${Math.min(100, recRen.completionPct)}%` }} />
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
            <button
              type="button"
              onClick={() => handleOpenPack(recRen, 1)}
              disabled={openingId === recRen.packId || !recRen.canOpenNow}
              className="btn btn--primary btn--sm"
            >
              {recRen.canOpenNow ? t('panelBoostersOpen1Live') : t('rechargeNotice')}
            </button>
          </div>
        </div>
      )}

      {/* Recommended New Pack Card */}
      {recNew && (
        <div className="card card--featured">
          <div className="card__header">
            <div>
              <span className="badge badge--gold">{t('panelBoostersRecommendedForNewCards')}</span>
              <h3 className="card__title" style={{ marginTop: '4px' }}>
                {recNew.name} · {recNew.completionPct}% ({recNew.totalMissing} {t('panelBoostersMissing')}
              </h3>
              <p className="card__desc">
                {t('panelBoostersP1New')} {recNew.probAtLeastOneNewPct}{t('panelBoostersExpected')}{recNew.expectedNewCards} {t('panelBoostersNewBooster')}
              </p>
            </div>
          </div>

          {/* 3px Booster Completion Progress Bar */}
          <div className="booster-progress-track">
            <div className="booster-progress-bar" style={{ width: `${Math.min(100, recNew.completionPct)}%` }} />
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button
              type="button"
              onClick={() => handleOpenPack(recNew, 1)}
              disabled={openingId === recNew.packId || !recNew.canOpenNow}
              className="btn btn--primary btn--sm"
            >
              {recNew.canOpenNow ? t('openRec1Btn') : t('rechargeNotice')}
            </button>
            {recNew.canOpenNow && recNew.openableFreeCount > 1 && (
              <button
                type="button"
                onClick={() => handleOpenPack(recNew, Math.min(10, recNew.openableFreeCount))}
                disabled={openingId === recNew.packId}
                className="btn btn--ghost btn--sm"
              >
                {t('openRecMaxBtn', { n: Math.min(10, recNew.openableFreeCount) })}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Recommended EV Card */}
      {recEv && (
        <div className="card card--sub" style={{ marginTop: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="kanji-box kanji-box--sm kanji-box--gold" aria-hidden="true">金</span>
            <span className="badge">{t('panelBoostersRecommendedForChakra')}</span>
          </div>
          <h3 className="card__title" style={{ marginTop: '6px' }}>
            {recEv.name} {t('panelBoostersEv2')}{recEv.expectedChakraValue} {t('panelBoostersBooster')}
          </h3>
          <p className="card__desc">
            {t('panelBoostersMissing2')} {recEv.totalMissing} {t('panelBoostersP1New2')} {recEv.probAtLeastOneNewPct}%
          </p>
          {/* 3px Booster Completion Progress Bar */}
          <div className="booster-progress-track">
            <div className="booster-progress-bar" style={{ width: `${Math.min(100, recEv.completionPct)}%` }} />
          </div>
        </div>
      )}

      {/* All Packs Table */}
      <div className="card card--sub" style={{ marginTop: '16px' }}>
        <div className="card__header">
          <h3 className="card__title">{t('allPacksTitle')}</h3>
          <span className="mono-badge">{(boosters?.all || []).length}</span>
        </div>
        <div className="table-wrapper">
          {(!boosters?.all || boosters.all.length === 0) ? (
            <div className="empty-state-box">
              <span className="empty-state-box__icon">札</span>
              <p className="empty-state-box__text">{t('panelBoostersNoBoostersAvailableAtTheMoment')}</p>
            </div>
          ) : (
            <table className="data-table data-table--boosters">
              <thead>
                <tr>
                  <th>{t('thPack')}</th>
                  <th className="num">{t('thCompletion')}</th>
                  <th className="num">{t('thProbNew')}</th>
                  <th className="num">{t('thExpectedNew')}</th>
                  <th className="num">{t('thExpectedChakra')}</th>
                  <th>{t('thLive')}</th>
                </tr>
              </thead>
              <tbody>
                {boosters.all.map((p, idx) => {
                  const isTop = idx === 0 && p.totalMissing > 0;
                  return (
                    <tr key={p.packId}>
                      <td data-label={t('thPack')}>
                        <strong>{isTop ? '★ ' : ''}{p.name}</strong>
                        <span className="sub-meta">{t('panelBoostersReady')} {p.openableFreeCount}</span>
                        <div className="booster-progress-track">
                          <div className="booster-progress-bar" style={{ width: `${Math.min(100, p.completionPct)}%` }} />
                        </div>
                      </td>
                      <td data-label={t('thCompletion')} className="num">
                        <strong>{p.completionPct}%</strong>
                        <span className="sub-meta">{p.totalMissing} / {p.totalPool}</span>
                      </td>
                      <td data-label={t('thProbNew')} className="num"><strong>{p.probAtLeastOneNewPct}%</strong></td>
                      <td data-label={t('thExpectedNew')} className="num">{p.expectedNewCards}</td>
                      <td data-label={t('thExpectedChakra')} className="num">{p.expectedChakraValue} ◆</td>
                      <td data-label={t('thLive')}>
                        <button
                          type="button"
                          onClick={() => handleOpenPack(p, 1)}
                          disabled={!p.canOpenNow || openingId === p.packId}
                          className="btn btn--primary btn--xs"
                        >
                          {t('panelBoostersOpen')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
};
