import React, { useState } from 'react';
import type { DashboardState, AutopilotPullRecord, Rarity } from '../../../types/kyara';
import { RARITIES } from '../../../lib/analytics/constants';
import { resolveListingLimit } from '../../../lib/analytics/limits';
import {
  resolveAdaptiveSellThresholds,
  resolvePatientRotationMinutes,
  type KyaraGameId,
  type KyaraSettings,
  type PricingStrategy,
  type SellMode
} from '../../../types/settings';
import type { BuyHistoryItem, CumulativeStats, JournalItem } from '../../../types/journal';
import { t, formatNumber } from '../../../lib/i18n';
import { sendCommand } from '../../hooks/useDashboard';
import { useProgressPulse } from '../../hooks/useProgressPulse';
import type { TabId } from '../Navigation';
import { planBoosterOpening } from '../../../lib/booster-selection';
import { BoosterPolicy, currentBoosterDashboard } from '../common/BoosterPolicy';
import { PresetsBar } from '../common/PresetsBar';
import { DailyChecklistBar } from '../common/DailyChecklistBar';
import { BestPullsShowcase } from '../showcase/BestPullsShowcase';
import { AutopilotJournal } from './AutopilotJournal';
import { RoiDashboardCard } from '../autopilot/RoiDashboardCard';

export interface AutopilotTabProps {
  dashboard: DashboardState | null;
  settings: KyaraSettings;
  stats: CumulativeStats;
  journal: JournalItem[];
  buyHistory?: BuyHistoryItem[];
  bestPulls: AutopilotPullRecord[];
  drawer?: boolean;
  pinnedCount?: number;
  onUpdateSettings: (partial: Partial<KyaraSettings>) => void;
  onResetRoi: () => void;
  onClearJournal: () => void;
  onClearBuyHistory?: () => void;
  onClearBestPulls: () => void;
  onNavigateTab?: (tab: TabId) => void;
  onToast: (msg: string) => void;
}

const getRhythmModes = (): Array<{ key: SellMode; label: string }> => [
  { key: 'adaptive', label: t('panelAutopilotAdaptive') },
  { key: 'fast', label: t('panelAutopilotFast') },
  { key: 'normal', label: t('panelAutopilotStandard') },
  { key: 'patient', label: t('panelAutopilotPatient') }
];

const getGameOptions = (): Array<{ id: KyaraGameId; label: string }> => [
  { id: 'all', label: t('panelGamesModuleAllGamesAutoRotation') },
  { id: 'main-du-jour', label: t('panelGamesModuleDailyHandDailyPoker') },
  { id: 'raid-du-jour', label: t('panelGamesModuleDailyRaidDailyTeamBattle') },
  { id: 'expedition', label: t('panelGamesModuleTheExpeditionTacticalDungeon') },
  { id: 'trois-arcs', label: t('panelGamesModuleTheThreeArcsThreeLaneDuel') },
  { id: 'main-kyara', label: t('panelGamesModuleKyaraHandSoloPoker') },
  { id: 'raid', label: t('panelGamesModuleKyaraRaidTeamBattle') },
  { id: 'kyara-21', label: t('panelGamesModuleKyara21AiBlackjack') },
  { id: 'qui-est-ce', label: t('panelGamesModuleWhoIsIt4Choices') },
  { id: 'serie-express', label: t('panelGamesModuleSeriesExpress4Choices') },
  { id: 'blind-test', label: t('panelGamesModuleBlindTestAnimeMusic') },
  { id: 'memoire', label: t('panelGamesModuleMemory8Pairs') },
  { id: 'plus-aime', label: t('panelGamesModuleMostLikedRankQuick') }
];

const ChevronIcon: React.FC<{ open?: boolean }> = ({ open }) => (
  <svg
    width="10"
    height="10"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 0.18s ease' }}
  >
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

export const AutopilotTab: React.FC<AutopilotTabProps> = ({
  dashboard, settings, stats, journal, buyHistory = [], bestPulls, pinnedCount = 0,
  onUpdateSettings, onResetRoi, onClearJournal, onClearBuyHistory, onClearBestPulls, onNavigateTab, onToast
}) => {
  const [runningCycle, setRunningCycle] = useState(false);
  const [actingSell, setActingSell] = useState(false);
  const [actingRecycle, setActingRecycle] = useState(false);
  const [actingOpen, setActingOpen] = useState(false);
  const [actingWatch, setActingWatch] = useState(false);
  const [farmingGames, setFarmingGames] = useState(false);
  const [expandedModule, setExpandedModule] = useState<string | null>(null);

  const toggleModule = (id: string) => setExpandedModule((cur) => (cur === id ? null : id));

  const me = dashboard?.me as any;
  const collStats = dashboard?.collectionStats;
  const chakraFmt = me?.chakra !== undefined ? formatNumber(me.chakra) : '—';
  const chakraHeld = typeof me?.chakraHeld === 'number' ? me.chakraHeld : 0;
  const dupsCount = dashboard?.duplicates?.length ?? 0;
  const completionPct = collStats?.completionPct ?? 0;

  const freePacks = me?.freePacks ?? 0;
  const freeMax = me?.freePacksMax ?? 10;
  const bonusPacks = me?.bonusPacks ?? 0;
  const boosterPct = freeMax > 0 ? Math.min(100, Math.max(0, Math.round((freePacks / freeMax) * 100))) : 0;

  const listingsCount = dashboard?.activeListings?.length ?? 0;
  const listingsMax = resolveListingLimit(settings, me);
  const sellNet = collStats?.sellableNetTotal ?? 0;
  const sellCount = collStats?.sellableDuplicatesCount ?? 0;
  const recTotal = collStats?.recyclableChakraTotal ?? 0;
  const recCount = collStats?.recyclableDuplicatesCount ?? 0;
  const boosterDashboard = currentBoosterDashboard(dashboard);
  const plan = planBoosterOpening(boosterDashboard, settings);
  const recPack = plan.target;
  const dailyPack = boosterDashboard?.boosters?.all?.find((p) => p.packId === 'daily');
  const canOpen = Boolean(recPack?.canOpenNow && (recPack?.openableFreeCount ?? me?.freePacks ?? 0) > 0);
  const dealsCount = dashboard?.deals?.length ?? 0;
  const tradesCount = dashboard?.trades?.length ?? 0;
  const pity = me?.pity ?? 0;
  const pityPct = Math.min(100, Math.max(0, Math.round((pity / 250) * 100)));
  const pityRemaining = Math.max(0, 250 - pity);
  const isPityNear = Boolean(dashboard?.boosters?.isPityNear || pity >= 240);
  const pityTargetPack = boosterDashboard?.boosters?.recommendedPity?.name || t('panelAutopilotPackWithTheMostMythics');

  const arcade = dashboard?.arcade;
  const arcadeToday = arcade?.today ?? 0;
  const arcadeCap = arcade?.dayCap ?? 60;
  const arcadeBalance = arcade?.balance ?? 0;
  const arcadeWeek = arcade?.week ?? 0;
  const arcadeWeekCap = arcade?.weekCap ?? 300;
  const dedicatedGamesTab = settings.autoGamesDedicatedTab !== false;

  const totalRoiChakra = (stats.chakraFromSales || 0) + (stats.chakraFromRecycle || 0);
  const hourlyHistory = Array.isArray(stats.hourlyHistory) ? stats.hourlyHistory : [];
  const elapsedHours = Math.max(1, (Date.now() - (stats.startedAt || Date.now())) / 3600000);
  const hourlyRate = hourlyHistory.length > 0
    ? Math.round(hourlyHistory.reduce((sum, b) => sum + (b.totalChakra || 0), 0) / hourlyHistory.length)
    : Math.round(totalRoiChakra / elapsedHours);

  const pityPulsing = useProgressPulse(pity);

  const activeSellMode: SellMode = settings.autoSellMode || 'adaptive';
  const activeRhythmLabel = getRhythmModes().find((m) => m.key === activeSellMode)?.label || t('panelAutopilotAdaptive');
  const { cheapBelow, premiumAbove } = resolveAdaptiveSellThresholds(settings);
  const patientMinutes = resolvePatientRotationMinutes(settings);
  const patientHint = patientMinutes > 0
    ? t('panelAutopilotRotateAfterMinWhenAllSlotsAre', { p1: patientMinutes })
    : t('panelAutopilotKeepListingUntilItExpires');
  const rhythmExplanations: Record<SellMode, string> = {
    adaptive: t('panelAutopilotFastBelowStandardFromToPatientFrom', { p1: cheapBelow, p2: cheapBelow, p3: premiumAbove - 1, p4: premiumAbove }),
    fast: t('panelAutopilotRotateAfter20MinReducePriceBy'),
    normal: t('panelAutopilotRotateAfter45MinCheckForLower'),
    patient: patientHint
  };

  const handleRunCycle = async () => {
    setRunningCycle(true);
    onToast(t('panelAutopilotAutopilotCycleInProgress'));
    const res = await sendCommand({ type: 'km:cmd:run-cycle' });
    setRunningCycle(false);
    if (res?.ok && res.summary) {
      const s = res.summary;
      onToast(t('panelAutopilotCycleCompleteBoostersRecycledListedPurchased', { p1: s.opened, p2: s.recycledCopies, p3: s.listed, p4: s.repriced ? t('panelAutopilotCycleRepriced', { count: s.repriced }) : '', p5: s.bought }));
    } else if (res?.error) onToast(res.error);
  };

  const handleSellNow = async (mode?: SellMode) => {
    setActingSell(true);
    onToast(mode === 'fast' ? t('panelAutopilotSellingDuplicatesQuickly') : t('panelAutopilotListingDuplicates'));
    const res = await sendCommand({ type: 'km:cmd:sell-now', mode });
    setActingSell(false);
    if (res?.ok) {
      const { listedCount = 0, repriced = 0, recycledCopies = 0 } = res.sellRes ?? {};
      onToast(t('panelAutopilotListingsCreated', { p1: listedCount, p2: repriced ? t('panelAutopilotSellRepriced', { count: repriced }) : '', p3: recycledCopies ? t('panelAutopilotSellRecycled', { count: recycledCopies }) : '' }));
    } else if (res?.error) onToast(res.error);
  };

  const handleRecycleNow = async () => {
    setActingRecycle(true);
    onToast(t('panelAutopilotRecyclingDuplicates'));
    const res = await sendCommand({ type: 'km:cmd:recycle-now' });
    setActingRecycle(false);
    if (res?.ok) onToast(t('panelAutopilotCopiesRecycled', { p1: res.recRes?.recycledCopies ?? 0, p2: res.recRes?.chakraGained ?? 0 }));
    else if (res?.error) onToast(res.error);
  };

  const openPackLive = async (packId: string, packName: string) => {
    setActingOpen(true);
    onToast(t('panelAutopilotOpeningLive', { p1: packName }));
    const res = await sendCommand({ type: 'km:cmd:open-pack', packId, packName, count: 1 });
    setActingOpen(false);
    if (res?.ok) onToast(t('panelAutopilotOpenedLive', { p1: packName }));
    else onToast(res?.error || t('panelAutopilotCouldNotOpenPack'));
  };

  const handleOpenLive = () => {
    if (!recPack) return onToast(t('panelAutopilotNoRecommendedPackAvailable'));
    return openPackLive(recPack.packId, recPack.name);
  };

  const handleOpenDailyPack = () => openPackLive(dailyPack?.packId || 'daily', dailyPack?.name || t('panelDailyChecklistDailyPack'));

  const handleRunMarketWatch = async () => {
    setActingWatch(true);
    onToast(t('panelAutopilotMonitoringTheMarketAndBuying'));
    const res = await (sendCommand({ type: 'km:cmd:run-market-watch' } as any) as Promise<any>);
    setActingWatch(false);
    if (res?.ok) {
      const bought = res.boughtCount ?? 0;
      const found = res.dealsFound ?? dealsCount;
      onToast(t('panelAutopilotMarketRadarDealsCheckedPurchases', { p1: found, p2: bought }));
    } else if (res?.error) onToast(res.error);
  };

  const handleFocusGamesTab = async () => {
    await sendCommand({ type: 'km:cmd:focus-games-tab' } as any);
  };

  const handleCloseGamesTab = async () => {
    const res = await (sendCommand({ type: 'km:cmd:close-games-tab' } as any) as Promise<any>);
    onToast(res?.closed ? t('panelGamesModuleDedicatedGameRoomTabClosed') : t('panelGamesModuleNoDedicatedGameRoomTabIsOpen'));
  };

  const handleFarmGames = async () => {
    setFarmingGames(true);
    onToast(t('panelGamesModulePlayingInTheGameRoom'));
    const res = await (sendCommand({ type: 'km:cmd:run-games-farm', gameId: settings.autoGamesTargetGame || 'all' } as any) as Promise<any>);
    setFarmingGames(false);
    if (res?.ok) {
      const played = res.playedGames ?? 0;
      const earned = res.ticketsEarned ?? 0;
      onToast(t('panelGamesModuleGameRoomGames', { p1: played, p2: earned > 0 ? `, +${earned}` : '' }));
    } else if (res?.error) {
      onToast(res.error);
    }
  };

  const mw = (dashboard as any)?.marketWatch;
  const radarDeals = typeof mw?.dealsFound === 'number' ? mw.dealsFound : dealsCount;
  const marketEnabled = Boolean(
    settings.autoMarketEnabled ||
    settings.autoBuyFlipEnabled ||
    settings.autoBuyMissingEnabled ||
    settings.wishlistAutoBuyEnabled ||
    settings.renaissanceFocusEnabled
  );
  const marketModes = [
    settings.autoMarketEnabled && t('panelMarketFlips'),
    settings.autoBuyMissingEnabled && t('panelMarketMissing'),
    settings.wishlistAutoBuyEnabled && t('panelMarketWishlist'),
    settings.renaissanceFocusEnabled && t('panelBuyOrdersRebirth')
  ].filter(Boolean);

  const drawerCadence = Math.max(30, Number(settings.loopIntervalSec) || 60);
  const ready = Boolean(dashboard?.authenticated);
  const pityCirc = 2 * Math.PI * 18;
  const pityDashOffset = pityCirc * (1 - pityPct / 100);
  const showAdvent = new Date().getMonth() === 11 || settings.autoClaimAdventEnabled === false;

  return (
    <section className="tab-panel is-active">
      {/* Narrow/Drawer Open-Canvas Hero + Checklist + Bento */}
      <div className="v3-mobile-hero-band">
        <section className="v3-hero-canvas" aria-label={t('kpiChakra')}>
          <div>
            <span className="v3-hero-label">{t('shellKpiBalance')}</span>
            <div className="v3-hero-chakra">
              <strong className="v3-hero-chakra__val">{chakraFmt}</strong>
              <span className="v3-hero-chakra__gem" aria-hidden="true">◆</span>
            </div>
            <div className="v3-hero-sub">
              {chakraHeld > 0 && <span>{t('shellKpiHeld', { amount: formatNumber(chakraHeld) })}</span>}
              {chakraHeld > 0 && <span aria-hidden="true">·</span>}
              <span><strong>{formatNumber(dupsCount)}</strong> {t('tabDuplicates').toLowerCase()}</span>
            </div>
          </div>
          <div className="v3-hero-right">
            <span className="v3-yield-chip">+{formatNumber(hourlyRate)} ◆/h · ROI</span>
            <span className="v3-album-chip">{formatNumber(completionPct, { maximumFractionDigits: 1 })} %</span>
          </div>
        </section>

        <section className="v3-bento-grid" aria-label={t('shellKpiLabel')}>
          <div className="v3-bento-card v3-bento-card--tall">
            <div className="v3-bento-card__top">
              <span className="v3-bento-title">{t('kpiBoosters')}</span>
              {bonusPacks > 0 && <span className="v3-bento-tag">+{bonusPacks}</span>}
            </div>
            <div>
              <div className="v3-bento-big">{freePacks} <small>/ {freeMax}</small></div>
              <div className="v3-bento-note">
                {recPack?.name || (plan.strict ? t('packChoose') : t('tabBoosters'))}
                {me?.goldenIn !== null && me?.goldenIn !== undefined && (
                  <span>{me.goldenIn <= 1 ? t('shellKpiGolden') : t('shellKpiGoldenIn', { count: me.goldenIn })}</span>
                )}
              </div>
            </div>
            <div className="kpi-progress" aria-hidden="true">
              <div className="kpi-progress__bar kpi-progress__bar--packs" style={{ width: `${boosterPct}%` }} />
            </div>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              style={{ width: '100%' }}
              disabled={actingOpen || !canOpen}
              onClick={handleOpenLive}
            >
              {actingOpen ? t('panelAutopilotOpening') : t('shellOpenOnePack')}
            </button>
          </div>

          <div className="v3-bento-right">
            <div className={`v3-bento-card${isPityNear ? ' v3-bento-card--pity' : ''}`}>
              <div className="v3-pity-row">
                <div className="v3-pity-row__copy">
                  <span className="v3-bento-title" style={isPityNear ? { color: 'var(--purple)' } : undefined}>{t('shellPityTitle')}</span>
                  <div className="v3-bento-big v3-bento-big--sm">{pity} <small>/ 250</small></div>
                  <div className="v3-bento-note">
                    {isPityNear ? `${t('shellKpiPitySoon')} (${pityRemaining})` : t('shellRemaining', { count: pityRemaining })}
                  </div>
                </div>
                <div className={`bento-ring-wrap${pityPulsing ? ' is-progressing' : ''}`} aria-label={`${pityPct}%`}>
                  <svg className="bento-ring-svg" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
                    <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="4.5" />
                    <circle
                      className="bento-ring-value"
                      cx="22" cy="22" r="18" fill="none" stroke="var(--purple)" strokeWidth="4.5"
                      strokeDasharray={pityCirc.toFixed(1)} strokeDashoffset={pityDashOffset.toFixed(1)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="v3-ring-pct">{pityPct}%</span>
                </div>
              </div>
            </div>

            <div className="v3-bento-card">
              <div className="v3-split-tile">
                <button type="button" className="v3-split-cell" onClick={() => onNavigateTab?.('market')}>
                  <span className="v3-bento-title">{t('tabMarket')}</span>
                  <span className="v3-split-val">{listingsCount} / {listingsMax}</span>
                  <span className="v3-split-sub">{t('panelMarketOffersCount', { count: dealsCount })}</span>
                </button>
                <button type="button" className="v3-split-cell" onClick={() => toggleModule('games')}>
                  <span className="v3-bento-title">{t('shellArcadeTitle')}</span>
                  <span className="v3-split-val">{arcadeToday} / {arcadeCap}</span>
                  <span className="v3-split-sub">{formatNumber(arcadeBalance)} tck</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Desktop + Narrow Unified Cockpit */}
      <DailyChecklistBar
        dashboard={dashboard}
        onNavigateTab={(tab) => onNavigateTab?.(tab)}
        onOpenDailyPack={handleOpenDailyPack}
        onClaimMissions={handleRunCycle}
      />

      <div className="autopilot-cockpit-grid">
        <div className="cockpit-col cockpit-col--main">
          {isPityNear && (
            <div className="pity-banner pity-banner--desktop-only">
              <span className="kanji-box kanji-box--acc" aria-hidden="true">神</span>
              <div className="pity-banner__content">
                <strong className="pity-banner__title">{t('panelAutopilotMythicPityImminent')}{pity}/250) !</strong>
                <p className="pity-banner__desc">{t('packSoon')} · <strong style={{ color: 'var(--gold)' }}>{pityTargetPack}</strong></p>
              </div>
            </div>
          )}

          {/* Unified Master Pilot + Presets + Dual CTAs */}
          <section className="card v3-pilot-card" aria-label={t('panelAutopilotAutopilot')}>
            <div className="v3-pilot-head">
              <div>
                <h2 className="v3-pilot-title">{settings.masterEnabled ? t('panelAutopilotAutopilotActive') : t('panelAutopilotAutopilotPaused')}</h2>
                <p className="v3-pilot-sub">{t('shellPilotContinu', { sec: drawerCadence })}</p>
              </div>
              <input
                id="sw-master"
                type="checkbox"
                role="switch"
                className="switch switch--lg"
                aria-label={t('panelAutopilotEnableGlobalAutopilot')}
                checked={settings.masterEnabled}
                onChange={(event) => onUpdateSettings({ masterEnabled: event.target.checked })}
              />
            </div>

            <PresetsBar settings={settings} onUpdateSettings={onUpdateSettings} onToast={onToast} />

            <div className="hero-actions-dual">
              <button
                type="button"
                onClick={handleRunCycle}
                disabled={runningCycle || !ready}
                className="btn btn--primary btn--hero-primary"
              >
                <span>{runningCycle ? t('panelAutopilotCycleRunning') : t('panelAutopilotRunCycle')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSellNow('fast')}
                disabled={actingSell || sellCount === 0}
                className="btn btn--secondary btn--hero-secondary"
                title={t('panelAutopilotSellStockFasterAtTheMostCompetitive')}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
                <span>{actingSell ? t('panelAutopilotSellingQuickly') : t('panelAutopilotSellQuickly', { p1: sellCount })}</span>
              </button>
            </div>
          </section>

          {/* 2x3 Direct Automation Matrix (All 6 modules visible!) */}
          <div className="v3-sec-head">
            <span className="v3-sec-title">{t('shellModulesTitle')}</span>
            <span className="v3-sec-hint">{t('shellModulesHint')}</span>
          </div>

          <section className="v3-module-matrix" aria-label={t('shellModulesTitle')}>
            {/* Row 1: Sell + Recycle */}
            <div
              className={`v3-mod-tile${expandedModule === 'sell' ? ' is-expanded' : ''}`}
              onClick={() => toggleModule('sell')}
            >
              <div className="v3-mod-tile__head">
                <button type="button" className="v3-mod-tile__trigger" aria-expanded={expandedModule === 'sell'} onClick={(e) => { e.stopPropagation(); toggleModule('sell'); }}>
                  <span className="v3-mod-dot" style={{ background: 'var(--ok)' }} aria-hidden="true" />
                  <span className="v3-mod-name">{t('shellModSell')}</span>
                </button>
                <input
                  type="checkbox" role="switch" id="sw-autosell" aria-label={t('modSellTitle')}
                  className="switch switch--sm" checked={settings.autoSellEnabled}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateSettings({ autoSellEnabled: e.target.checked })}
                />
              </div>
              <div className="v3-mod-metric">{sellCount} · +{formatNumber(sellNet)} ◆</div>
              <div className="v3-mod-foot">
                <span>{activeRhythmLabel}</span>
                <span className="v3-mod-chevron">{t('panelCollapsibleModuleOptions')} <ChevronIcon open={expandedModule === 'sell'} /></span>
              </div>
            </div>

            <div
              className={`v3-mod-tile${expandedModule === 'recycle' ? ' is-expanded' : ''}`}
              onClick={() => toggleModule('recycle')}
            >
              <div className="v3-mod-tile__head">
                <button type="button" className="v3-mod-tile__trigger" aria-expanded={expandedModule === 'recycle'} onClick={(e) => { e.stopPropagation(); toggleModule('recycle'); }}>
                  <span className="v3-mod-dot" style={{ background: 'var(--gold)' }} aria-hidden="true" />
                  <span className="v3-mod-name">{t('shellModRecycle')}</span>
                </button>
                <input
                  type="checkbox" role="switch" id="sw-autorecycle" aria-label={t('modRecycleTitle')}
                  className="switch switch--sm" checked={settings.autoRecycleEnabled}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateSettings({ autoRecycleEnabled: e.target.checked })}
                />
              </div>
              <div className="v3-mod-metric">{recCount} · +{formatNumber(recTotal)} ◆</div>
              <div className="v3-mod-foot">
                <span>{(settings.autoRecycleRarities || ['C', 'U', 'R']).join(' / ')}</span>
                <span className="v3-mod-chevron">{t('panelCollapsibleModuleOptions')} <ChevronIcon open={expandedModule === 'recycle'} /></span>
              </div>
            </div>

            {expandedModule === 'sell' && (
              <div className="v3-mod-drawer">
                <div className="v3-mod-drawer__top">
                  <span className="v3-mod-drawer__title">{t('modSellTitle')}</span>
                  <button type="button" onClick={() => handleSellNow()} disabled={actingSell || sellCount === 0} className="btn btn--xs btn--ghost">
                    {actingSell ? t('panelAutopilotWorking') : t('sellNow')}
                  </button>
                </div>
                <p className="module-card__desc">{t('modSellDesc')}</p>
                <div className="kyara-segmented" role="radiogroup" aria-label={t('panelAutopilotPaceForSellingStock')}>
                  {getRhythmModes().map(({ key, label }) => (
                    <button
                      key={key} type="button" role="radio" aria-checked={activeSellMode === key}
                      className={`kyara-segmented__pill ${activeSellMode === key ? 'is-active' : ''}`}
                      onClick={() => onUpdateSettings({ autoSellMode: key })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="mono-stat rhythm-hint">{rhythmExplanations[activeSellMode]}</div>
                <div className="strategy-selector-row">
                  <label htmlFor="sel-pricing-strat" className="strategy-selector-label">{t('panelAutopilotStandardStrategy')}</label>
                  <select
                    id="sel-pricing-strat" value={settings.autoSellStrategy || 'recent20_median'}
                    onChange={(e) => onUpdateSettings({ autoSellStrategy: e.target.value as PricingStrategy })}
                    className="select select--xs"
                  >
                    <option value="recent20_median">{t('panelAutopilotMedianOf20OffersCrashProtection')}</option>
                    <option value="recent20_avg">{t('panelAutopilotAverageOf20OffersReactive')}</option>
                    <option value="quick">{t('panelAutopilotFastSaleUndercutBy1')}</option>
                    <option value="balanced">{t('panelAutopilot7DayMedianHistorical')}</option>
                  </select>
                </div>
                <div className="rarity-checks">
                  <span className="rarity-checks__label">{t('panelAutopilotRaritiesToSell')}</span>
                  {(RARITIES as Rarity[]).map((r) => {
                    const list = settings.autoSellRarities || ['C', 'U', 'R', 'E'];
                    const checked = r === 'L' ? Boolean(settings.autoSellIncludeL) : r === 'M' ? Boolean(settings.autoSellIncludeM) : list.includes(r);
                    return (
                      <label key={r} className="chip-check" title={t('panelAutopilotIncludeInAutoSelling', { p1: r })}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked ? [...new Set([...list, r])] : list.filter((x) => x !== r);
                            onUpdateSettings({
                              autoSellRarities: next,
                              ...(r === 'L' ? { autoSellIncludeL: e.target.checked } : {}),
                              ...(r === 'M' ? { autoSellIncludeM: e.target.checked } : {})
                            });
                          }}
                        />
                        <span>{r}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {expandedModule === 'recycle' && (
              <div className="v3-mod-drawer">
                <div className="v3-mod-drawer__top">
                  <span className="v3-mod-drawer__title">{t('modRecycleTitle')}</span>
                  <button type="button" onClick={handleRecycleNow} disabled={actingRecycle || recCount === 0} className="btn btn--xs btn--ghost">
                    {actingRecycle ? t('panelAutopilotWorking') : t('recycleNow')}
                  </button>
                </div>
                <p className="module-card__desc">{t('modRecycleDesc')}</p>
                <div className="mono-stat">{t('copiesCount', { n: recCount })} · +{formatNumber(recTotal)} ◆</div>
              </div>
            )}

            {/* Row 2: Boosters + Market */}
            <div
              className={`v3-mod-tile${expandedModule === 'boosters' ? ' is-expanded' : ''}`}
              onClick={() => toggleModule('boosters')}
            >
              <div className="v3-mod-tile__head">
                <button type="button" className="v3-mod-tile__trigger" aria-expanded={expandedModule === 'boosters'} onClick={(e) => { e.stopPropagation(); toggleModule('boosters'); }}>
                  <span className="v3-mod-dot" style={{ background: 'var(--acc)' }} aria-hidden="true" />
                  <span className="v3-mod-name">{t('shellModBoosters')}</span>
                </button>
                <input
                  type="checkbox" role="switch" id="sw-autobooster" aria-label={t('modBoostersTitle')}
                  className="switch switch--sm" checked={settings.autoBoosterEnabled}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateSettings({ autoBoosterEnabled: e.target.checked })}
                />
              </div>
              <div className="v3-mod-metric">{recPack?.name || t('panelAutopilotNoPacks')}</div>
              <div className="v3-mod-foot">
                <span>{plan.strict ? t('packSpecific') : t('packAuto')}</span>
                <span className="v3-mod-chevron">{t('panelCollapsibleModuleOptions')} <ChevronIcon open={expandedModule === 'boosters'} /></span>
              </div>
            </div>

            <div
              className={`v3-mod-tile${expandedModule === 'market' ? ' is-expanded' : ''}`}
              onClick={() => toggleModule('market')}
            >
              <div className="v3-mod-tile__head">
                <button type="button" className="v3-mod-tile__trigger" aria-expanded={expandedModule === 'market'} onClick={(e) => { e.stopPropagation(); toggleModule('market'); }}>
                  <span className="v3-mod-dot" style={{ background: 'var(--purple)' }} aria-hidden="true" />
                  <span className="v3-mod-name">{t('shellModMarket')}</span>
                </button>
                <input
                  type="checkbox" role="switch" id="sw-automarket" aria-label={t('modMarketTitle')}
                  className="switch switch--sm" checked={marketEnabled}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateSettings(
                    e.target.checked
                      ? { autoMarketEnabled: true, autoBuyFlipEnabled: true }
                      : {
                          autoMarketEnabled: false,
                          autoBuyFlipEnabled: false,
                          autoBuyMissingEnabled: false,
                          wishlistAutoBuyEnabled: false,
                          renaissanceFocusEnabled: false
                        }
                  )}
                />
              </div>
              <div className="v3-mod-metric">{radarDeals} · {mw?.active ? 'Radar' : t('panelAutopilotStandby')}</div>
              <div className="v3-mod-foot">
                <span title={marketModes.join(' · ')}>{marketModes.join(' · ') || t('panelAutopilotStandby')}</span>
                <span className="v3-mod-chevron">{t('panelCollapsibleModuleOptions')} <ChevronIcon open={expandedModule === 'market'} /></span>
              </div>
            </div>

            {expandedModule === 'boosters' && (
              <div className="v3-mod-drawer">
                <div className="v3-mod-drawer__top">
                  <span className="v3-mod-drawer__title">{t('modBoostersTitle')}</span>
                  <button type="button" onClick={handleOpenLive} disabled={actingOpen || !canOpen} className="btn btn--xs btn--primary">
                    {actingOpen ? t('panelAutopilotOpening') : (canOpen ? t('openLive') : t('noFreeReady'))}
                  </button>
                </div>
                <BoosterPolicy dashboard={boosterDashboard} settings={settings} onUpdateSettings={onUpdateSettings} t={t} />
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-autoopen-bonus" className="module-card__sublabel">{t('panelAutopilotUseBonusPacksAndReservedTickets')}</label>
                  <input type="checkbox" role="switch" id="sw-autoopen-bonus" className="switch switch--sm" checked={Boolean(settings.autoOpenUseBonusPacks)} onChange={(e) => onUpdateSettings({ autoOpenUseBonusPacks: e.target.checked })} />
                </div>
                <p className="form-hint" style={{ margin: 0, fontSize: '11px' }}>{t('panelAutopilotWhenDisabledKeepsBonusPacksAndTickets')}</p>
              </div>
            )}

            {expandedModule === 'market' && (
              <div className="v3-mod-drawer">
                <div className="v3-mod-drawer__top">
                  <span className="v3-mod-drawer__title">{t('modMarketTitle')}</span>
                  <button type="button" onClick={handleRunMarketWatch} disabled={actingWatch} className="btn btn--xs btn--ghost">
                    {actingWatch ? t('panelBuyOrdersScanning') : t('panelAutopilotObserveAndBuy')}
                  </button>
                </div>
                <p className="module-card__desc">{t('modMarketDesc')}</p>
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-autobuy-flip" className="module-card__sublabel">{t('panelAutopilotProfitableFlipsBuyBelowMedianAndResell')}</label>
                  <input
                    type="checkbox" role="switch" id="sw-autobuy-flip" className="switch switch--sm"
                    checked={Boolean(settings.autoMarketEnabled ?? settings.autoBuyFlipEnabled)}
                    onChange={(e) => onUpdateSettings({ autoMarketEnabled: e.target.checked, autoBuyFlipEnabled: e.target.checked })}
                  />
                </div>
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-autobuy-missing" className="module-card__sublabel">{t('panelAutopilotBuyMissingCards')}</label>
                  <input type="checkbox" role="switch" id="sw-autobuy-missing" className="switch switch--sm" checked={Boolean(settings.autoBuyMissingEnabled)} onChange={(e) => onUpdateSettings({ autoBuyMissingEnabled: e.target.checked })} />
                </div>
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-autobuy-wishlist" className="module-card__sublabel">{t('panelAutopilotBuyCardsFromMyWishlist')}</label>
                  <input type="checkbox" role="switch" id="sw-autobuy-wishlist" className="switch switch--sm" checked={Boolean(settings.wishlistAutoBuyEnabled)} onChange={(e) => onUpdateSettings({ wishlistAutoBuyEnabled: e.target.checked })} />
                </div>
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-autopilot-renaissance" className="module-card__sublabel">
                    {t('panelAutopilotRebirthFocusTargetedAutoBuy')} <span className="mono-stat">({(settings.renaissanceTargetRarities || ['C', 'U', 'R']).join(', ')})</span>
                  </label>
                  <input
                    type="checkbox" role="switch" id="sw-autopilot-renaissance" className="switch switch--sm"
                    checked={Boolean(settings.renaissanceFocusEnabled)}
                    onChange={(e) => onUpdateSettings({ renaissanceFocusEnabled: e.target.checked })}
                  />
                </div>
                {(settings.wishlistAutoBuyEnabled || settings.renaissanceFocusEnabled) && (
                  <p className="form-hint">{t('panelMarketBuyScope')}</p>
                )}
                <div className="mono-stat">{t('panelAutopilotDealAndTradeCounts', { deals: dealsCount, trades: tradesCount })}</div>
              </div>
            )}

            {/* Row 3: Games + Missions & Anti-AFK */}
            <div
              className={`v3-mod-tile${expandedModule === 'games' ? ' is-expanded' : ''}`}
              onClick={() => toggleModule('games')}
            >
              <div className="v3-mod-tile__head">
                <button type="button" className="v3-mod-tile__trigger" aria-expanded={expandedModule === 'games'} onClick={(e) => { e.stopPropagation(); toggleModule('games'); }}>
                  <span className="v3-mod-dot" style={{ background: 'var(--cyan)' }} aria-hidden="true" />
                  <span className="v3-mod-name">{t('shellModGames')}</span>
                </button>
                <input
                  type="checkbox" role="switch" id="sw-autogames" aria-label={t('panelGamesModuleGameRoomAndRewards')}
                  className="switch switch--sm" checked={Boolean(settings.autoGamesEnabled)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateSettings({ autoGamesEnabled: e.target.checked })}
                />
              </div>
              <div className="v3-mod-metric">{t('shellArcadeToday', { today: arcadeToday, cap: arcadeCap, balance: arcadeBalance })}</div>
              <div className="v3-mod-foot">
                <span>{arcade?.bestLotLabel || `${arcadeWeek}/${arcadeWeekCap}`}</span>
                <span className="v3-mod-chevron">{t('panelCollapsibleModuleOptions')} <ChevronIcon open={expandedModule === 'games'} /></span>
              </div>
            </div>

            <div
              className={`v3-mod-tile${expandedModule === 'missions' ? ' is-expanded' : ''}`}
              onClick={() => toggleModule('missions')}
            >
              <div className="v3-mod-tile__head">
                <button type="button" className="v3-mod-tile__trigger" aria-expanded={expandedModule === 'missions'} onClick={(e) => { e.stopPropagation(); toggleModule('missions'); }}>
                  <span className="v3-mod-dot" style={{ background: 'var(--ok)' }} aria-hidden="true" />
                  <span className="v3-mod-name">{t('shellModMissions')}</span>
                </button>
                <input
                  type="checkbox" role="switch" id="sw-autoclaim" aria-label={t('modMissionsTitle')}
                  className="switch switch--sm" checked={settings.autoClaimMissionsEnabled}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateSettings({ autoClaimMissionsEnabled: e.target.checked })}
                />
              </div>
              <div className="v3-mod-metric">{settings.antiAfkEnabled ? 'Anti-AFK ON' : t('modAntiAfkTitle')}</div>
              <div className="v3-mod-foot">
                <span>{pinnedCount > 0 ? t('panelAutopilotProtectedCards', { p1: pinnedCount }) : t('panelCollapsibleModuleOptions')}</span>
                <span className="v3-mod-chevron">{t('panelCollapsibleModuleOptions')} <ChevronIcon open={expandedModule === 'missions'} /></span>
              </div>
            </div>

            {expandedModule === 'games' && (
              <div className="v3-mod-drawer">
                <div className="v3-mod-drawer__top">
                  <span className="v3-mod-drawer__title">{t('panelGamesModuleGameRoomAndRewards')}</span>
                  <button
                    type="button" onClick={handleFarmGames}
                    disabled={farmingGames || arcade?.blocked === 'guest'}
                    className="btn btn--xs btn--primary"
                  >
                    {farmingGames ? t('panelGamesModulePlaying') : t('panelGamesModulePlayInTheGameRoom')}
                  </button>
                </div>
                {arcade?.blocked === 'guest' && (
                  <p className="form-hint" style={{ color: 'var(--warn)', margin: 0, fontSize: '11px' }}>
                    {t('panelGamesModuleLinkDiscordOnKyaraGamesToUnlock')}
                  </p>
                )}
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-autogames-daily" className="module-card__sublabel">{t('panelGamesModulePlayDailyHandAutomatically10Day')}</label>
                  <input type="checkbox" role="switch" id="sw-autogames-daily" className="switch switch--sm" checked={settings.autoGamesDailyEnabled !== false} onChange={(e) => onUpdateSettings({ autoGamesDailyEnabled: e.target.checked })} />
                </div>
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-autogames-solver" className="module-card__sublabel">{t('panelGamesModuleLiveVisualSolverOnJouer')}</label>
                  <input type="checkbox" role="switch" id="sw-autogames-solver" className="switch switch--sm" checked={settings.autoGamesSolverOverlay !== false} onChange={(e) => onUpdateSettings({ autoGamesSolverOverlay: e.target.checked })} />
                </div>
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-autogames-dedicated" className="module-card__sublabel">{t('panelGamesModuleDedicatedBackgroundTabKeepsKyaraResponsive')}</label>
                  <input type="checkbox" role="switch" id="sw-autogames-dedicated" className="switch switch--sm" checked={dedicatedGamesTab} onChange={(e) => onUpdateSettings({ autoGamesDedicatedTab: e.target.checked })} />
                </div>
                <div className="strategy-selector-row">
                  <label htmlFor="sel-games-target" className="strategy-selector-label">{t('panelGamesModuleMinigameToPlay')}</label>
                  <select
                    id="sel-games-target" value={settings.autoGamesTargetGame || 'all'}
                    onChange={(e) => onUpdateSettings({ autoGamesTargetGame: e.target.value as KyaraGameId })}
                    className="select select--xs"
                  >
                    {getGameOptions().map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono-stat">{t('panelGamesModuleWeek')} {arcadeWeek}/{arcadeWeekCap}</span>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    <button type="button" onClick={handleFocusGamesTab} className="btn btn--xs btn--ghost">
                      {dedicatedGamesTab ? t('panelGamesModuleShowTab') : t('panelGamesModuleOpenJouer')}
                    </button>
                    {dedicatedGamesTab && (
                      <button type="button" onClick={handleCloseGamesTab} className="btn btn--xs btn--ghost">
                        {t('panelGamesModuleClose')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {expandedModule === 'missions' && (
              <div className="v3-mod-drawer">
                <div className="v3-mod-drawer__top">
                  <span className="v3-mod-drawer__title">{t('shellModMissions')}</span>
                </div>
                <div className="switch-row switch-row--compact">
                  <label htmlFor="sw-antiafk" className="module-card__sublabel">{t('modAntiAfkTitle')}</label>
                  <input type="checkbox" role="switch" id="sw-antiafk" className="switch switch--sm" checked={settings.antiAfkEnabled} onChange={(e) => onUpdateSettings({ antiAfkEnabled: e.target.checked })} />
                </div>
                {showAdvent && (
                  <div className="switch-row switch-row--compact">
                    <label htmlFor="sw-autoadvent" className="module-card__sublabel">{t('panelAutopilotAdventCalendarChristmas')}</label>
                    <input
                      type="checkbox" role="switch" id="sw-autoadvent" className="switch switch--sm"
                      checked={settings.autoClaimAdventEnabled !== false}
                      onChange={(e) => onUpdateSettings({ autoClaimAdventEnabled: e.target.checked })}
                    />
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <div className="cockpit-col cockpit-col--aside">
          <BestPullsShowcase pulls={bestPulls} onClear={onClearBestPulls} />
          <RoiDashboardCard stats={stats} onResetRoi={onResetRoi} />
          <AutopilotJournal journal={journal} buyHistory={buyHistory} onClear={onClearJournal} onClearBuys={onClearBuyHistory} />
        </div>
      </div>
    </section>
  );
};
