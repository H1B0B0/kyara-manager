import React, { useState } from 'react';
import type { BoosterPack, DashboardState } from '../../../types/kyara';
import { planBoosterOpening } from '../../../lib/booster-selection';
import { BoosterPolicy } from '../common/BoosterPolicy';
import { PackageOpen } from 'lucide-react';
import { RecordsPanel } from '../RecordsPanel';
import type { KyaraSettings } from '../../../types/settings';
import { formatNumber, getLanguage, t } from '../../../lib/i18n';
import { sendCommand } from '../../hooks/useDashboard';

export interface BoostersTabProps {
  dashboard: DashboardState | null;
  settings: KyaraSettings;
  onUpdateSettings: (patch: Partial<KyaraSettings>) => void;
  onToast: (msg: string) => void;
  onRefresh: () => void;
}

export const BoostersTab: React.FC<BoostersTabProps> = ({ dashboard, settings, onUpdateSettings, onToast, onRefresh }) => {
  const { boosters, sounds, soundEvent, renaissance } = dashboard || {};
  const plan = planBoosterOpening(dashboard, settings);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const [goal, setGoal] = useState<string | null>(null);
  const choices: Array<{ key: string; pack: BoosterPack }> = [];
  function addGoal(key: string, pack?: BoosterPack | null) {
    if (pack) choices.push({ key, pack });
  }
  addGoal('packPilotTarget', plan.target);
  if (boosters?.isPityNear) addGoal('packSoon', boosters.recommendedPity);
  if (boosters?.isGoldenNext) addGoal('packGold', boosters.recommendedGolden);
  if (settings?.renaissanceFocusEnabled) addGoal('packRen', boosters?.recommendedRenaissance);
  addGoal('packNew', boosters?.all?.[0] ?? boosters?.recommendedNew);
  addGoal('packRecharge', boosters?.recommendedEv);
  const selected = choices.find(c => c.key === goal) ?? choices.find(c => c.key === 'packPilotTarget');
  const pack = selected?.pack;
  const focusRarities = renaissance?.focusRarities?.length
    ? renaissance.focusRarities
    : (settings?.renaissanceTargetRarities || ['C', 'U', 'R']);

  const handleOpenPack = async (target: BoosterPack, count = 1) => {
    if (openingId || !target.canOpenNow || count > target.openableFreeCount) return;
    setOpeningId(target.packId);
    onToast(t('panelBoostersOpeningLive', { p1: target.name, p2: count }));
    try {
      const res = await sendCommand({
        type: 'km:cmd:open-pack', packId: target.packId, packName: target.name, count
      });
      if (res?.ok) {
        onToast(t('panelBoostersBoosterOpenedLive', { p1: target.name }));
        if (!res.dashboard) onRefresh();
      } else {
        onToast(res?.error || t('panelAutopilotCouldNotOpenPack'));
      }
    } finally {
      setOpeningId(null);
    }
  };

  function openButton(target: BoosterPack, count = 1, primary = false) {
    return (
      <button type="button" className={`btn ${primary ? 'btn--primary' : 'btn--ghost'}`}
        disabled={Boolean(openingId) || !target.canOpenNow || target.openableFreeCount < count}
        onClick={() => handleOpenPack(target, count)}>
        {openingId === target.packId ? t('panelAutopilotOpening')
          : !target.canOpenNow ? t('packNoFree')
          : count === 1 ? t('packSingle') : t('packMultiple', { n: count })}
      </button>
    );
  }

  return (
    <section className="booster-page" aria-label={t('tabBoosters')}>
      <BoosterPolicy dashboard={dashboard} settings={settings} onUpdateSettings={onUpdateSettings} t={t} />
      <div className="booster-highlights">
        {choices.length > 0 && (
          <section className="booster-choice" aria-label={t('packManual')}>
            <div className="booster-heading">
              <PackageOpen size={20} aria-hidden="true" />
              <h2>{t('packManual')}</h2>
              {pack?.openableFreeCount > 0 && <span>{t(pack.openableFreeCount === 1 ? 'packFreeOne' : 'packFreeCount', { n: pack.openableFreeCount })}</span>}
            </div>
            <label className="booster-goal">
              {t('packAim')}
              <select value={selected?.key ?? ''} onChange={(e) => setGoal(e.target.value)} disabled={Boolean(openingId)}>
                {!plan.target && <option value="" disabled>{t('packChoose')}</option>}
                {choices.map(({ key }) => <option key={key} value={key}>{t(key)}</option>)}
              </select>
            </label>
            {pack && <>
              <h3>{pack.name}</h3>
              <div className="booster-summary">
                <span>{t(pack.totalMissing === 1 ? 'packMissingOne' : 'packMissing', { n: formatNumber(pack.totalMissing) })}</span>
                <b>{formatNumber(pack.completionPct)} %</b>
              </div>
              <progress value={pack.completionPct} max={100} aria-label={t('thCompletion')} />
              <dl className="booster-stats">
                <div><dt>{t('packOdds')}</dt><dd>{formatNumber(pack.probAtLeastOneNewPct)} %</dd></div>
                <div><dt>{t('packRecharge')}</dt><dd>~{formatNumber(pack.expectedChakraValue)} ◆</dd></div>
              </dl>
              {selected.key === 'packRen' && <p>{t('packRen')} · {focusRarities.join('/')} · +{formatNumber(pack.expectedRenaissanceCards ?? 0)} {t('panelBoostersCards')}</p>}
              {boosters?.isGoldenNext && pack.goldenEligible !== false && <p>{t('packGoldenNote')}</p>}
              {selected.key !== 'packSoon' && boosters?.isPityNear && boosters.recommendedPity && <p>{t('packSoon')} · {boosters.recommendedPity.name}</p>}
              <div className="booster-actions">
                {openButton(pack, 1, true)}
                {pack.canOpenNow && pack.openableFreeCount > 1 && selected.key !== 'packGold' && selected.key !== 'packSoon' &&
                  !(selected.key === 'packPilotTarget' && (boosters?.isGoldenNext || boosters?.isPityNear)) &&
                  openButton(pack, Math.min(10, pack.openableFreeCount))}
              </div>
            </>}
          </section>
        )}
        <RecordsPanel sounds={sounds} event={soundEvent} onToast={onToast} />
      </div>
      <div className="booster-heading">
        <h3>{t('packOverview')}</h3>
        <span>{boosters?.all?.length ?? 0}</span>
      </div>
      <div className="booster-grid">
        {(!boosters?.all || boosters.all.length === 0) && <p>{t('panelBoostersNoBoostersAvailableAtTheMoment')}</p>}
        {boosters?.all?.map((p) => (
          <article key={p.packId} className="booster-entry">
            <div className="booster-heading">
              <h4>{p.name}</h4>
              <span>{t(p.openableFreeCount === 1 ? 'packFreeOne' : 'packFreeCount', { n: p.openableFreeCount })}</span>
            </div>
            <progress aria-label={t('thCompletion')} max={100} value={p.completionPct} />
            <dl className="booster-metrics">
              <div><dt>{t('thCompletion')}</dt><dd>{formatNumber(p.completionPct)} %</dd></div>
              <div><dt>{t('packUnowned')}</dt><dd>{formatNumber(p.totalMissing)} / {formatNumber(p.totalPool)}</dd></div>
              <div><dt>{t('packOdds')}</dt><dd>{formatNumber(p.probAtLeastOneNewPct)} %</dd></div>
              <div><dt>{t('packExpected')}</dt><dd>{formatNumber(p.expectedNewCards)}</dd></div>
              <div><dt>{t('packRecharge')}</dt><dd>~{formatNumber(p.expectedChakraValue)} ◆</dd></div>
            </dl>
            {p.quotaKnown !== false && p.dailyLeft != null && <p>{t('packDailyLeft', { n: p.dailyLeft })}</p>}
            {p.schedule && <p>{t('packEnds', {
              date: new Date(p.schedule.end).toLocaleDateString(getLanguage(), { day: 'numeric', month: 'short' })
            })}</p>}
            {p.rateUp && <p>{t('packFeatured', {
              share: formatNumber(p.rateUp.share, { style: 'percent' }), tiers: p.rateUp.rarities.join('/')
            })}</p>}
            {p.featuredPity != null && <p>{t('packFeaturedPity', {
              n: p.featuredPityCount == null ? p.featuredPity : `${p.featuredPityCount} / ${p.featuredPity}`
            })}</p>}
            <div className="booster-actions">{openButton(p)}</div>
          </article>
        ))}
      </div>
    </section>
  );
};
