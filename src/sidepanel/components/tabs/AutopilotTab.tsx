import React, { useRef, useState } from 'react';
import type { DashboardState, AutopilotPullRecord, Rarity } from '../../../types/kyara';
import { RARITIES } from '../../../lib/analytics/constants';
import {
  resolveAdaptiveSellThresholds,
  resolvePatientRotationMinutes,
  type KyaraSettings,
  type PricingStrategy,
  type SellMode
} from '../../../types/settings';
import type { BuyHistoryItem, CumulativeStats, JournalItem } from '../../../types/journal';
import { t, formatNumber } from '../../../lib/i18n';
import { sendCommand } from '../../hooks/useDashboard';
import type { TabId } from '../Navigation';
import { PresetsBar } from '../common/PresetsBar';
import { DailyChecklistBar } from '../common/DailyChecklistBar';
import { BestPullsShowcase } from '../showcase/BestPullsShowcase';
import { AutopilotJournal } from './AutopilotJournal';
import { CollapsibleModuleCard } from '../autopilot/CollapsibleModuleCard';
import { GamesModuleCard } from '../autopilot/GamesModuleCard';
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

const getDrawerCadences = () => [
  { label: t('panelAutopilotBalanced'), seconds: 45 },
  { label: t('panelAutopilotAggressive'), seconds: 30 },
  { label: t('panelAutopilotEco'), seconds: 90 }
];

export const AutopilotTab: React.FC<AutopilotTabProps> = ({
  dashboard, settings, stats, journal, buyHistory = [], bestPulls, drawer = false, pinnedCount = 0,
  onUpdateSettings, onResetRoi, onClearJournal, onClearBuyHistory, onClearBestPulls, onNavigateTab, onToast
}) => {
  const [runningCycle, setRunningCycle] = useState(false);
  const [actingSell, setActingSell] = useState(false);
  const [actingRecycle, setActingRecycle] = useState(false);
  const [actingOpen, setActingOpen] = useState(false);
  const [actingWatch, setActingWatch] = useState(false);
  const [expandedModule, setExpandedModule] = useState<string | null>(null);

  const toggleModule = (id: string) => setExpandedModule((cur) => (cur === id ? null : id));

  const me = dashboard?.me;
  const collStats = dashboard?.collectionStats;
  const sellNet = collStats?.sellableNetTotal ?? 0;
  const sellCount = collStats?.sellableDuplicatesCount ?? 0;
  const recTotal = collStats?.recyclableChakraTotal ?? 0;
  const recCount = collStats?.recyclableDuplicatesCount ?? 0;
  const recPack = dashboard?.boosters?.recommendedNew;
  const dailyPack = (dashboard?.boosters?.all || []).find((p) => p.packId === 'daily');
  const canOpen = Boolean(recPack?.canOpenNow && (recPack?.openableFreeCount ?? me?.freePacks ?? 0) > 0);
  const dealsCount = dashboard?.deals?.length ?? 0;
  const tradesCount = dashboard?.trades?.length ?? 0;
  const pity = me?.pity ?? 0;
  const isPityNear = Boolean(dashboard?.boosters?.isPityNear || pity >= 240);
  const pityTargetPack = dashboard?.boosters?.recommendedPity?.name || recPack?.name || t('panelAutopilotPackWithTheMostMythics');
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

  const mw = (dashboard as any)?.marketWatch;
  const radarDeals = typeof mw?.dealsFound === 'number' ? mw.dealsFound : dealsCount;
  const sellSummary = t('panelAutopilotSellSummary', { pace: activeRhythmLabel, count: sellCount, net: sellNet });
  const recycleSummary = t('panelAutopilotToRecycle', { p1: (settings.autoRecycleRarities || ['C', 'U', 'R']).join(', '), p2: recCount });
  const boostersSummary = t('panelAutopilotBoosterSummary', { pack: recPack?.name || t('panelAutopilotNoPacks'), count: me?.freePacks ?? 0 });
  const marketModes = [
    settings.autoMarketEnabled && t('panelMarketFlips'), settings.autoBuyMissingEnabled && t('panelMarketMissing'),
    settings.wishlistAutoBuyEnabled && t('panelMarketWishlist'), settings.renaissanceFocusEnabled && t('panelBuyOrdersRebirth')
  ].filter(Boolean);
  const marketSummary = mw?.active
    ? t('panelAutopilotRadarActive6sDeals', { p1: radarDeals })
    : t('panelAutopilotMarketSummary', { modes: marketModes.join(' · ') || t('panelAutopilotStandby'), count: dealsCount });

  const [showDrawerDetails, setShowDrawerDetails] = useState(false);
  const fullShowcaseRef = useRef<HTMLDivElement>(null);
  const showFullShowcase = () => {
    setShowDrawerDetails(true);
    requestAnimationFrame(() => {
      fullShowcaseRef.current?.focus({ preventScroll: true });
      fullShowcaseRef.current?.scrollIntoView({ block: 'start' });
    });
  };
  const drawerCadence = Math.max(20, Number(settings.loopIntervalSec) || 45);
  const ready = Boolean(dashboard?.authenticated);

  return (
    <section className="tab-panel is-active">
      <div className="drawer-overview">
        <section className="drawer-card drawer-card--pilot" aria-label={t('panelAutopilotAutopilot')}>
          <div className="drawer-card__row">
            <label htmlFor="sw-master">
              <strong>{settings.masterEnabled ? t('panelAutopilotAutopilotActive') : t('panelAutopilotAutopilotPaused')}</strong>
              <small>{t('panelAutopilotCycleEvery')} {drawerCadence} s</small>
            </label>
            <input id="sw-master" type="checkbox" role="switch" className="switch switch--lg"
              aria-label={t('panelAutopilotAutopilot')} checked={settings.masterEnabled}
              onChange={(event) => onUpdateSettings({ masterEnabled: event.target.checked })} />
          </div>
          <div className="drawer-card__actions">
            <div className="drawer-segmented" role="group" aria-label={t('panelAutopilotAutopilotCadence')}>
              {getDrawerCadences().map(({ label, seconds }) => <button type="button" key={seconds}
                aria-pressed={drawerCadence === seconds} title={t('panelAutopilotOneCycleEveryS', { p1: seconds })}
                onClick={() => onUpdateSettings({ loopIntervalSec: seconds })}>{label}</button>)}
            </div>
            <button type="button" className="btn btn--primary drawer-run" disabled={runningCycle || !ready}
              onClick={handleRunCycle}>{runningCycle ? t('panelAutopilotCycleRunning') : t('panelAutopilotRunCycle')}</button>
          </div>
        </section>
        <section className="drawer-card drawer-switches" aria-label={t('panelAutopilotAutomationShortcuts')}>
          <div className="drawer-card__row">
            <label htmlFor="drawer-boosters"><strong>{t('panelAutopilotAutoBoosters')}</strong><small>{t('panelAutopilotFreeAndGoldenPacks')}</small></label>
            <input id="drawer-boosters" type="checkbox" role="switch" className="switch switch--lg" checked={settings.autoBoosterEnabled}
              onChange={(event) => onUpdateSettings({ autoBoosterEnabled: event.target.checked })} />
          </div>
          <div className="drawer-card__row">
            <label htmlFor="drawer-sale"><strong>{t('panelAutopilotSellDuplicates')}</strong><small>{pinnedCount > 0 ? t('panelAutopilotProtectedCards', { p1: pinnedCount }) : t('panelAutopilotCollectionProtection')}</small></label>
            <input id="drawer-sale" type="checkbox" role="switch" className="switch switch--lg" checked={settings.autoSellEnabled}
              onChange={(event) => onUpdateSettings({ autoSellEnabled: event.target.checked })} />
          </div>
        </section>
        <BestPullsShowcase pulls={bestPulls} onClear={onClearBestPulls} compact onExpand={showFullShowcase} />
        <div className="drawer-utilities">
          <button type="button" aria-expanded={showDrawerDetails} aria-controls="drawer-pilot-details" className="btn btn--ghost btn--xs"
            onClick={() => setShowDrawerDetails((isOpen) => !isOpen)}>{showDrawerDetails ? t('panelAutopilotHideDetails') : t('panelAutopilotAutopilotSettingsAndLog')}</button>
        </div>
      </div>
      <div id="drawer-pilot-details" hidden={!showDrawerDetails} className="autopilot-cockpit-grid">
        <div className="cockpit-col cockpit-col--main">
          {isPityNear && (
            <div className="pity-banner">
              <span className="kanji-box kanji-box--acc" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path d="M12 2.75 19.25 12 12 21.25 4.75 12 12 2.75Z" />
                </svg>
              </span>
              <div className="pity-banner__content">
                <strong className="pity-banner__title">{t('panelAutopilotMythicPityImminent')}{pity}/250) !</strong>
                <p className="pity-banner__desc">{t('panelAutopilotPriorityTarget')} <strong style={{ color: 'var(--gold)' }}>{pityTargetPack}</strong></p>
              </div>
            </div>
          )}

          <PresetsBar settings={settings} onUpdateSettings={onUpdateSettings} onToast={onToast} />
          <DailyChecklistBar
            dashboard={dashboard}
            onNavigateTab={(tab) => onNavigateTab?.(tab)}
            onOpenDailyPack={handleOpenDailyPack}
            onClaimMissions={handleRunCycle}
          />

          <div className="card card--hero">
            <div className="hero-top">
              <div className="hero-identity">
                <span className="kanji-box kanji-box--acc" aria-hidden="true">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                    <path d="M12 2.75 19.25 12 12 21.25 4.75 12 12 2.75Z" />
                  </svg>
                </span>
                <div className="hero-status">
                  <span className={`status-beacon ${settings.masterEnabled ? 'is-active' : ''}`} aria-hidden="true" />
                  <span className="hero-status-text">{settings.masterEnabled ? t('statusActive') : t('statusIdle')}</span>
                </div>
              </div>
              <input
                type="checkbox" role="switch" id="sw-master-details" className="switch switch--lg"
                aria-label={t('panelAutopilotEnableGlobalAutopilot')} checked={settings.masterEnabled}
                onChange={(e) => onUpdateSettings({ masterEnabled: e.target.checked })}
              />
            </div>
            <div className="hero-body">
              <h2 className="hero-title">{t('heroTitle')}</h2>
              <p className="hero-desc">{t('heroDesc')}</p>
            </div>
            <div className="hero-actions-dual">
              <button type="button" onClick={handleRunCycle} disabled={runningCycle} className="btn btn--primary btn--hero-primary">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                <span>{runningCycle ? t('panelAutopilotCycleRunning') : t('panelAutopilotRunACycle')}</span>
              </button>
              <button
                type="button" onClick={() => handleSellNow('fast')} disabled={actingSell || sellCount === 0}
                className="btn btn--secondary btn--hero-secondary" title={t('panelAutopilotSellStockFasterAtTheMostCompetitive')}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
                <span>{actingSell ? t('panelAutopilotSellingQuickly') : t('panelAutopilotSellQuickly', { p1: sellCount })}</span>
              </button>
            </div>
          </div>

          <div className="module-grid">
            <CollapsibleModuleCard
              id="sell" variant="sell" kanji="売" kanjiTone="gold"
              title={t('modSellTitle')} summary={sellSummary} switchId="sw-autosell"
              checked={settings.autoSellEnabled} expanded={expandedModule === 'sell'}
              onToggleExpand={toggleModule} onToggleSwitch={(v) => onUpdateSettings({ autoSellEnabled: v })}
            >
              <p className="module-card__desc">{t('modSellDesc')}</p>
              <div className="module-card__sub-config">
                <div className="rhythm-control-group">
                  <div className="rhythm-header"><span className="strategy-selector-label">{t('panelAutopilotSellingPace')}</span></div>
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
                </div>
                  <div className="strategy-selector-row">
                    <label htmlFor="sel-pricing-strat" className="strategy-selector-label">{t('panelAutopilotStandardStrategy')}</label>
                    <select
                      id="sel-pricing-strat" value={settings.autoSellStrategy || 'recent20_median'}
                      onChange={(e) => onUpdateSettings({ autoSellStrategy: e.target.value as PricingStrategy })}
                      className="select select--xs" title={t('panelAutopilotSalesPricingStrategy')}
                    >
                      <option value="recent20_median">{t('panelAutopilotMedianOf20OffersCrashProtection')}</option>
                      <option value="recent20_avg">{t('panelAutopilotAverageOf20OffersReactive')}</option>
                      <option value="quick">{t('panelAutopilotFastSaleUndercutBy1')}</option>
                      <option value="balanced">{t('panelAutopilot7DayMedianHistorical')}</option>
                    </select>
                  </div>
                  <div className="rarity-checks" style={{ marginTop: '6px' }}>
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
                              onUpdateSettings({ autoSellRarities: next });
                            }}
                          />
                          <span>{r}</span>
                        </label>
                      );
                    })}
                  </div>
              </div>
              <div className="module-card__footer">
                <span className="mono-stat">{t('copiesCount', { n: sellCount })} · +{formatNumber(sellNet)} {t('panelAutopilotNet')}</span>
                <button type="button" onClick={() => handleSellNow()} disabled={actingSell || sellCount === 0} className="btn btn--xs btn--ghost">
                  {actingSell ? t('panelAutopilotWorking') : t('sellNow')}
                </button>
              </div>
            </CollapsibleModuleCard>

            <CollapsibleModuleCard
              id="recycle" variant="recycle" kanji="転" kanjiTone="ok"
              title={t('modRecycleTitle')} summary={recycleSummary} switchId="sw-autorecycle"
              checked={settings.autoRecycleEnabled} expanded={expandedModule === 'recycle'}
              onToggleExpand={toggleModule} onToggleSwitch={(v) => onUpdateSettings({ autoRecycleEnabled: v })}
            >
              <p className="module-card__desc">{t('modRecycleDesc')}</p>
              <div className="module-card__footer">
                <span className="mono-stat">{t('copiesCount', { n: recCount })} · +{formatNumber(recTotal)} ◆</span>
                <button type="button" onClick={handleRecycleNow} disabled={actingRecycle || recCount === 0} className="btn btn--xs btn--ghost">
                  {actingRecycle ? t('panelAutopilotWorking') : t('recycleNow')}
                </button>
              </div>
            </CollapsibleModuleCard>

            <CollapsibleModuleCard
              id="boosters" variant="boosters" kanji="札" kanjiTone="acc"
              title={t('modBoostersTitle')} summary={boostersSummary} switchId="sw-autobooster"
              checked={settings.autoBoosterEnabled} expanded={expandedModule === 'boosters'}
              onToggleExpand={toggleModule} onToggleSwitch={(v) => onUpdateSettings({ autoBoosterEnabled: v })}
            >
              <p className="module-card__desc">{t('modBoostersDesc')}</p>
              <div className="switch-row switch-row--compact" title={t('panelAutopilotWhenDisabledKeepsBonusPacksAndTickets')}>
                <label htmlFor="sw-autoopen-bonus" className="module-card__sublabel">{t('panelAutopilotUseBonusPacksAndReservedTickets')}</label>
                <input type="checkbox" role="switch" id="sw-autoopen-bonus" className="switch switch--xs" checked={Boolean(settings.autoOpenUseBonusPacks)} onChange={(e) => onUpdateSettings({ autoOpenUseBonusPacks: e.target.checked })} />
              </div>
              <p className="form-hint" style={{ margin: '4px 0 0', fontSize: '11px' }}>{t('panelAutopilotWhenDisabledKeepsBonusPacksAndTickets')}</p>
              <div className="module-card__footer">
                <span className="mono-stat">{recPack ? t('panelAutopilotBoosterNewChance', { pack: recPack.name, chance: recPack.probAtLeastOneNewPct }) : t('panelAutopilotNoPackReady')}</span>
                <button type="button" onClick={handleOpenLive} disabled={actingOpen || !canOpen} className="btn btn--xs btn--ghost">
                  {actingOpen ? t('panelAutopilotOpening') : (canOpen ? t('openLive') : t('noFreeReady'))}
                </button>
              </div>
            </CollapsibleModuleCard>

            <CollapsibleModuleCard
              id="market" variant="market" kanji="市" kanjiTone="cyan"
              title={t('modMarketTitle')} summary={marketSummary} switchId="sw-automarket"
              checked={Boolean(
                settings.autoMarketEnabled ||
                settings.autoBuyFlipEnabled ||
                settings.autoBuyMissingEnabled ||
                settings.wishlistAutoBuyEnabled ||
                settings.renaissanceFocusEnabled
              )}
              expanded={expandedModule === 'market'}
              onToggleExpand={toggleModule}
              onToggleSwitch={(v) =>
                onUpdateSettings(
                  v
                    ? { autoMarketEnabled: true, autoBuyFlipEnabled: true }
                    : {
                        autoMarketEnabled: false,
                        autoBuyFlipEnabled: false,
                        autoBuyMissingEnabled: false,
                        wishlistAutoBuyEnabled: false,
                        renaissanceFocusEnabled: false
                      }
                )
              }
            >
              <p className="module-card__desc">{t('modMarketDesc')}</p>
              <div className="switch-row switch-row--compact">
                <label htmlFor="sw-autobuy-flip" className="module-card__sublabel">{t('panelAutopilotProfitableFlipsBuyBelowMedianAndResell')}</label>
                <input
                  type="checkbox"
                  role="switch"
                  id="sw-autobuy-flip"
                  className="switch switch--sm"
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
                  type="checkbox"
                  role="switch"
                  id="sw-autopilot-renaissance"
                  className="switch switch--sm"
                  checked={Boolean(settings.renaissanceFocusEnabled)}
                  onChange={(e) => onUpdateSettings({ renaissanceFocusEnabled: e.target.checked })}
                />
              </div>
              <div className="module-card__footer">
                <span className="mono-stat">{mw?.active ? t('panelAutopilotRadarActive6sDeals', { p1: radarDeals }) : t('panelAutopilotDealAndTradeCounts', { deals: dealsCount, trades: tradesCount })}</span>
                <button type="button" onClick={handleRunMarketWatch} disabled={actingWatch} className="btn btn--xs btn--ghost">
                  {actingWatch ? t('panelBuyOrdersScanning') : t('panelAutopilotObserveAndBuy')}
                </button>
              </div>
            </CollapsibleModuleCard>

            <GamesModuleCard
              dashboard={dashboard} settings={settings} expanded={expandedModule === 'games'}
              onToggleExpand={toggleModule} onUpdateSettings={onUpdateSettings} onToast={onToast}
            />

            {/* Micro-Modules: Auto-Missions & Anti-AFK */}
            <div className="module-row-pair">
              <div className="module-card module-card--compact">
                <div className="switch-row">
                  <div className="tile-head tile-head--sm">
                    <span className="kanji-box kanji-box--sm kanji-box--purple" aria-hidden="true">務</span>
                    <label htmlFor="sw-autoclaim" className="module-card__title">{t('modMissionsTitle')}</label>
                  </div>
                  <input type="checkbox" role="switch" id="sw-autoclaim" className="switch switch--sm" checked={settings.autoClaimMissionsEnabled} onChange={(e) => onUpdateSettings({ autoClaimMissionsEnabled: e.target.checked })} />
                </div>
              </div>
              <div className="module-card module-card--compact">
                <div className="switch-row">
                  <div className="tile-head tile-head--sm">
                    <span className="kanji-box kanji-box--sm kanji-box--gold" aria-hidden="true" title="Anti-AFK">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
                    </span>
                    <label htmlFor="sw-antiafk" className="module-card__title">{t('modAntiAfkTitle')}</label>
                  </div>
                  <input type="checkbox" role="switch" id="sw-antiafk" className="switch switch--sm" checked={settings.antiAfkEnabled} onChange={(e) => onUpdateSettings({ antiAfkEnabled: e.target.checked })} />
                </div>
              </div>
            </div>

            {(new Date().getMonth() === 11 || settings.autoClaimAdventEnabled === false) && (
              <div className="module-card module-card--compact">
                <div className="switch-row">
                  <div className="tile-head tile-head--sm">
                    <span className="kanji-box kanji-box--sm kanji-box--gold" aria-hidden="true" title={t('panelAutopilotAdventCalendar')}>
                      祭
                    </span>
                    <label htmlFor="sw-autoadvent" className="module-card__title">
                      {t('panelAutopilotAdventCalendarChristmas')}
                    </label>
                  </div>
                  <input
                    type="checkbox"
                    role="switch"
                    id="sw-autoadvent"
                    className="switch switch--sm"
                    checked={settings.autoClaimAdventEnabled !== false}
                    onChange={(e) => onUpdateSettings({ autoClaimAdventEnabled: e.target.checked })}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="cockpit-col cockpit-col--aside">
          <RoiDashboardCard stats={stats} onResetRoi={onResetRoi} />

          <BestPullsShowcase pulls={bestPulls} onClear={onClearBestPulls} detailsRef={drawer ? fullShowcaseRef : undefined} />
          <AutopilotJournal journal={journal} buyHistory={buyHistory} onClear={onClearJournal} onClearBuys={onClearBuyHistory} />
        </div>
      </div>
    </section>
  );
};
