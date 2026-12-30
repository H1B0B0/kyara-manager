import { BoosterPolicy } from '../../../src/sidepanel/components/common/BoosterPolicy';
import { accountBoosterState } from './account-boosters';
import { useDesktopLocale } from './locale';
import React, { useId, useState } from 'react';
import {
  ChevronDown,
  Disc3,
  ExternalLink,
  Flame,
  Gamepad2,
  Gem,
  Gift,
  LogIn,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Tag,
  TrendingUp
} from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import { accountAvatarColor, extractAccountMetrics, MYTHIC_PITY_CAP } from './dashboard-metrics';
import { detectAccountPreset, getPresetPatch, type SelectablePresetId } from './account-presets';
import { useAnimatedNumber, useLiveCountdown, useProgressPulse } from './useGameFeel';
import { useReducedMotion } from './motion';

interface AccountCardProps {
  snap: AccountSnapshot;
  staggerIndex?: number;
  isSelected: boolean;
  isSettingsOpen: boolean;
  onSelect: (id: string) => void;
  onPatchSettings: (id: string, patch: Record<string, any>) => void;
  onSendCommand: (id: string, command: Record<string, any>) => void;
  onOpenSettings: (id: string) => void;
  onOpenCockpit: (id: string) => void;
  onConnect: (id: string) => void;
}

function isAdventSeason(now = Date.now()): boolean {
  return now < Date.UTC(2026, 11, 31, 23, 0, 0) && new Date(now).getUTCMonth() === 11;
}

function buildActiveSummary(settings: Record<string, any>, t: ReturnType<typeof useDesktopLocale>['t']): string {
  const parts: string[] = [];
  if (settings.autoBoosterEnabled ?? true) parts.push(t('content.account.freePacksLower'));
  if (settings.autoSellEnabled ?? true) parts.push(t('content.account.duplicateSalesLower'));
  if (settings.autoMarketEnabled) parts.push(t('content.account.flippingLower'));
  if (settings.autoGamesEnabled ?? true) parts.push(t('content.account.arcadeTicketsLower'));
  if (isAdventSeason() && (settings.autoClaimAdventEnabled ?? true)) parts.push(t('content.account.advent'));
  return parts.length > 0 ? t('content.account.summary', { modules: parts.join(', ') }) : t('content.account.summaryEmpty');
}

/** Flat hairline-separated command sheet per account with clean typographic hierarchy. */
export const AccountCard: React.FC<AccountCardProps> = ({
  snap,
  staggerIndex = 0,
  isSelected,
  isSettingsOpen,
  onSelect,
  onPatchSettings,
  onSendCommand,
  onOpenSettings,
  onOpenCockpit,
  onConnect
}) => {
  const { t, locale } = useDesktopLocale();
  const PRESETS: Array<{ id: SelectablePresetId; label: string; hint: string }> = [
    { id: 'prudent', label: t('content.account.prudent'), hint: t('content.account.prudentHint') },
    { id: 'complet', label: t('content.account.complete'), hint: t('content.account.completeHint') },
    { id: 'observation', label: t('content.account.simulation'), hint: t('content.account.observationHint') }
  ];
  const { account, settings } = snap;
  const m = extractAccountMetrics(snap);
  const needsInitialLogin = snap.needsLogin && !m.synced;
  const storageKey = `km_card_expanded_${account.id}`;

  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const [spin, setSpin] = useState(0);
  const reduced = useReducedMotion();
  const detailsId = useId();

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      try { localStorage.setItem(storageKey, next ? '1' : '0'); } catch {}
      return next;
    });
  };

  const activePreset = detectAccountPreset(settings);
  const isManual = account.mode === 'manual';
  const isMasterOn = !isManual && Boolean(settings.masterEnabled);
  const isDryRun = Boolean(settings.dryRun);
  const chakraAnim = useAnimatedNumber(m.synced ? m.chakra : null);
  const pityPulsing = useProgressPulse(m.synced ? m.pity : 0, Boolean(snap.busy));
  const liveCountdown = useLiveCountdown(m.nextFreeAt, t('content.radar.ready'));
  const nextPackDisplay = liveCountdown;
  const syncLabel = m.updatedAt
    ? t('content.account.lastSync', { time: new Date(m.updatedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })
    : t('content.account.refreshNow');

  const boosterValue = m.synced ? `${m.freePacks} / ${m.freePacksMax}${m.bonusPacks > 0 ? ` +${m.bonusPacks}` : ''}` : '—';
  const boosterSub = !m.synced
    ? t('content.account.waiting')
    : m.isGoldenReady
      ? t('content.account.goldenReady')
      : nextPackDisplay
        ? t('content.account.next', { time: nextPackDisplay })
        : t('content.account.packsOpened', { count: m.boostersOpened.toLocaleString(locale) });

  const avatarInitial = (account.name || 'K').trim().charAt(0).toUpperCase();

  return (
    <section
      className={`acc-card km-stagger-item ${isSelected && !needsInitialLogin ? 'is-selected' : ''} ${needsInitialLogin ? 'acc-card--needs-login' : ''}`}
      style={{ '--stagger-i': staggerIndex } as React.CSSProperties}
      aria-label={t('content.account.accountName', { name: account.name })}
    >
      <div className="card-head">
        <button
          type="button"
          className="acc-card__title-btn"
          aria-pressed={isSelected}
          onClick={() => (needsInitialLogin ? onConnect(account.id) : onSelect(account.id))}
        >
          <span
            className={`acc-avatar ${(m.isPityNear || m.isGoldenReady) && !needsInitialLogin ? 'acc-avatar--prestige' : ''}`}
            style={m.avatar ? undefined : { background: accountAvatarColor(account.name) }}
          >
            {m.avatar ? <img src={m.avatar} alt="" onError={(e) => { e.currentTarget.hidden = true; }} /> : avatarInitial}
          </span>
          <span className="acc-title-stack">
            <span className="acc-title-top">
              <span className={`status-dot ${snap.needsLogin ? 'login' : isMasterOn ? 'on' : ''}`} />
              <span className="acc-card__name">{account.name}</span>
              {m.renaissanceCount > 0 && (
                <span className="acc-rebirth-pill" title={t('content.account.rebirth', { count: m.renaissanceCount.toLocaleString(locale) })}>
                  ✦ R{m.renaissanceCount}
                </span>
              )}
            </span>
            {(m.pseudo || m.synced) && (
              <span className="acc-card__meta-line">
                {m.pseudo && <span>@{m.pseudo}</span>}
                {m.pseudo && m.synced && <span>·</span>}
                {m.synced && <span className="acc-card__album-tag">{t('content.account.albumPercent', { count: m.completionPct.toLocaleString(locale) })}</span>}
              </span>
            )}
          </span>
        </button>

        <div style={{ display: 'flex', gap: 5 }}>
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            title={syncLabel}
            aria-label={t('content.account.refresh', { name: account.name })}
            onClick={() => {
              if (!reduced) setSpin((value) => value + 1);
              onSendCommand(account.id, { type: 'km:cmd:refresh' });
            }}
          >
            <RefreshCw
              key={spin}
              size={12}
              aria-hidden="true"
              className={spin ? 'km-spin-once' : undefined}
              onAnimationEnd={() => setSpin(0)}
            />
          </button>
          <button
            type="button" className="btn btn--sm"
            title={t('content.cockpit.expand')}
            onClick={() => onOpenCockpit(account.id)}
          >
            {t('cockpit.title')}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${isSettingsOpen ? 'btn--primary' : ''}`}
            aria-pressed={isSettingsOpen}
            title={t('content.account.openSettings')}
            aria-label={t('content.account.openSettings')}
            onClick={() => {
              onSelect(account.id);
              onOpenSettings(account.id);
            }}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn--sm"
            title={t('content.account.openKyaraHint')}
            aria-label={snap.needsLogin ? t('content.account.signIn') : t('content.account.openKyara')}
            onClick={() => onConnect(account.id)}
          >
            <ExternalLink size={13} aria-hidden="true" />
            <span className="acc-game-label">{snap.needsLogin ? t('content.account.signIn') : t('content.account.openKyara')}</span>
          </button>
        </div>
      </div>

      {needsInitialLogin ? (
        <div className="acc-login-cta">
          <div className="acc-login-cta__text">
            <b>{t('content.account.notConnected')}</b>{' '}{t('content.account.loginHintBefore')} <b>{account.name}</b> {t('content.account.loginHintAfter')}
          </div>
          <button type="button" className="btn btn--primary" onClick={() => onConnect(account.id)}>
            <LogIn size={13} aria-hidden="true" /> {t('content.account.connectCTA')}
          </button>
        </div>
      ) : (
        <>
          {snap.lastError && (
            <div className="sim-notice-bar">
              <span><ShieldAlert size={12} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />{t('content.account.loadError', { error: snap.lastError })}</span>
              <button type="button" className="btn btn--sm" onClick={() => onSendCommand(account.id, { type: 'km:cmd:refresh' })}>
                {t('common.refresh')}
              </button>
            </div>
          )}

          {snap.needsLogin && (
            <div className="sim-notice-bar">
              <span><ShieldAlert size={12} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />{t('content.account.expired')}</span>
              <button type="button" className="btn btn--sm btn--primary" onClick={() => onConnect(account.id)}>
                {t('content.account.reconnect')}
              </button>
            </div>
          )}

          {/* Open Typographic 3-Column Metrics Strip */}
          <div className="metrics-strip">
            <div className="stat-col">
              <span className="stat-col__lbl">
                <span className="stat-col__lbl-left">
                  <Gem size={11} color="var(--gold)" aria-hidden="true" /> Chakra
                </span>
              </span>
              <span className="km-delta-wrap">
                <b className={`stat-col__val ${chakraAnim.isFlashing ? 'km-delta-flash' : ''}`} style={{ color: 'var(--gold)' }}>
                  {m.synced ? `${chakraAnim.display.toLocaleString(locale)} ◆` : '—'}
                </b>
                {chakraAnim.delta && m.synced && (
                  <span key={`${m.chakra}-${chakraAnim.delta}`} className="km-delta-pop">
                    +{chakraAnim.delta.toLocaleString(locale)} ◆
                  </span>
                )}
              </span>
              <small className="stat-col__sub">{m.chakraHeld > 0 ? t('content.account.chakraHeld', { count: m.chakraHeld.toLocaleString(locale) }) : t('content.account.available')}</small>
            </div>

            <div className="stat-col">
              <span className="stat-col__lbl">
                <span className="stat-col__lbl-left">
                  <Gift size={11} color="var(--cyan)" aria-hidden="true" /> {t('content.account.freePacks')}
                </span>
              </span>
              <b className={`stat-col__val ${m.synced && m.freePacks > 0 ? 'stat-col__val--ready' : ''}`}>{boosterValue}</b>
              <small className={`stat-col__sub ${m.isGoldenReady ? 'is-golden-ready' : ''}`}>{boosterSub}</small>
            </div>

            <div className="stat-col">
              <div className="stat-col__lbl">
                <span className="stat-col__lbl-left" title={t('content.account.pityHint')}>
                  <Flame size={11} color={m.isPityNear ? 'var(--gold)' : 'var(--purple)'} aria-hidden="true" /> {t('account.mythic')}
                </span>
                <span className="mono-num" style={{ color: m.isPityNear ? 'var(--gold)' : 'var(--fg2)', fontWeight: 600 }}>
                  {m.synced ? `${m.pity}/${MYTHIC_PITY_CAP}` : '—'}
                </span>
              </div>
              <div
                className={`pity-bar${pityPulsing ? ' is-progressing' : ''}`}
                role="progressbar"
                aria-label={t('content.account.pityAccount', { name: account.name })}
                aria-valuenow={m.synced ? m.pity : 0}
                aria-valuemin={0}
                aria-valuemax={MYTHIC_PITY_CAP}
              >
                <div
                  className={`pity-bar__fill is-${m.pityHeat}`}
                  style={{ '--pity-scale': m.synced ? m.pityPct / 100 : 0 } as React.CSSProperties}
                />
              </div>
              <small className="stat-col__sub">
                {m.synced ? (m.isPityNear ? t('content.account.imminent') : t('content.account.pityRemaining', { count: m.pityRemaining.toLocaleString(locale) })) : t('content.account.waiting')}
              </small>
            </div>
          </div>

          {m.synced && !snap.needsLogin && snap.dashboard?.sounds && (
            <button type="button" className="acc-records" disabled={snap.busy}
              title={t('game.records')}
              onClick={() => {
                onConnect(account.id);
                void window.kyaraDesktop.navigateAccount(account.id, 'https://kyara.games/sons');
              }}>
              <Disc3 size={18} aria-hidden="true" />
              <b>Kyara Records</b>
              <span title={t('game.sounds')}>
                {snap.dashboard.sounds.owned.toLocaleString(locale)} / {snap.dashboard.sounds.total.toLocaleString(locale)}
              </span>
              <strong>{snap.dashboard.sounds.notes.toLocaleString(locale)} ♪</strong>
              <ExternalLink size={12} aria-hidden="true" />
            </button>
          )}

          {/* Master Pilot Row */}
          <div className={`pilot-row ${isMasterOn && !isDryRun ? 'is-active' : ''}`}>
            <div className="pilot-row__info">
              <div className="pilot-row__title">
                <span>{isMasterOn && isDryRun ? t('content.account.autopilotSimulated') : t('account.automation')}</span>
              </div>
              <span className="pilot-row__sub" id={detailsId + '-pilot'}>
                {isManual ? t('account.manualPause') : !isMasterOn
                  ? t('content.account.autopilotHint')
                  : isDryRun
                    ? t('content.account.simulationHint')
                    : buildActiveSummary(settings, t)}
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-label={t('account.automation') + ' · ' + account.name}
              aria-describedby={detailsId + '-pilot'}
              disabled={isManual}
              aria-checked={isMasterOn}
              className={`master-switch ${isMasterOn ? 'is-on' : ''}`}
              onClick={() => onPatchSettings(account.id, { masterEnabled: !isMasterOn })}
            >
              <span className="master-switch__track" aria-hidden="true">
                <span className="master-switch__thumb" />
              </span>
              <span>{isMasterOn ? t('content.account.active') : t('content.account.paused')}</span>
            </button>
          </div>

          {isMasterOn && isDryRun && (
            <div className="sim-notice-bar">
              <span>{t('content.account.simulationNotice')}</span>
              <button type="button" className="btn btn--sm btn--primary" onClick={() => onPatchSettings(account.id, { dryRun: false })}>
                {t('content.account.goLive')}
              </button>
            </div>
          )}

          {/* Collapsible Details & Modules */}
          <button
            type="button"
            className="card-accordion__trigger"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={toggleExpanded}
          >
            <span>{t('account.options')} · {PRESETS.find((p) => p.id === activePreset)?.label ?? t('content.account.custom')}</span>
            <ChevronDown size={14} className={`acc-chevron ${expanded ? 'is-open' : ''}`} aria-hidden="true" />
          </button>

          <div className="card-accordion" id={detailsId} inert={!expanded}>
            <div className="card-accordion__body">
              {/* Segmented Behavior Control */}
              <div className="presets-row-bar">
                <span className="presets-label">
                  {t('content.account.profile')} {activePreset === 'custom' ? <b style={{ color: 'var(--fg)' }}>{t('content.account.custom')}</b> : PRESETS.find((p) => p.id === activePreset)?.hint}
                </span>
                <div className="segmented-control" role="group" aria-label={t('content.account.profileA11y')}>
                  {PRESETS.map((p) => {
                    const isOn = activePreset === p.id;
                    const activeCls = isOn
                      ? p.id === 'observation'
                        ? 'is-active-obs'
                        : p.id === 'complet'
                          ? 'is-active-complet'
                          : 'is-active-prudent'
                      : '';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={isOn}
                        title={p.hint}
                        className={`seg-btn ${activeCls}`}
                        onClick={() => onPatchSettings(account.id, getPresetPatch(p.id))}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <BoosterPolicy {...accountBoosterState(snap)} t={t}
                onUpdateSettings={patch => onPatchSettings(account.id, patch)} />
              <div className="module-list">
                {[
                  { key: 'autoBoosterEnabled', label: t('content.account.freePacks'), sub: t('content.account.openFreePacks'), risk: false, val: Boolean(settings.autoBoosterEnabled ?? true), Icon: Gift, color: 'var(--cyan)' },
                  { key: 'autoSellEnabled', label: t('content.account.duplicateSales'), sub: t('content.account.listDuplicates'), risk: false, val: Boolean(settings.autoSellEnabled ?? true), Icon: Tag, color: 'var(--gold)' },
                  { key: 'autoMarketEnabled', label: t('content.account.flipping'), sub: t('content.account.findDeals'), risk: true, val: Boolean(settings.autoMarketEnabled), Icon: TrendingUp, color: 'var(--acc2)' },
                  { key: 'autoGamesEnabled', label: t('content.account.gameRoom'), sub: t('content.account.getTickets'), risk: false, val: Boolean(settings.autoGamesEnabled ?? true), Icon: Gamepad2, color: 'var(--purple)' },
                  ...(isAdventSeason()
                    ? [{ key: 'autoClaimAdventEnabled', label: t('content.account.adventCalendar'), sub: t('content.account.adventHint'), risk: false, val: Boolean(settings.autoClaimAdventEnabled ?? true), Icon: Gift, color: 'var(--ok)' }]
                    : [])
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={item.val}
                    className={`module-row ${item.val ? 'is-on' : ''}`}
                    onClick={() => onPatchSettings(account.id, { [item.key]: !item.val })}
                  >
                    <div className="module-row__info">
                      <b>
                        <item.Icon size={12} color={item.val ? item.color : 'var(--dim)'} aria-hidden="true" />
                        {item.label}
                        {item.risk && <span className="module-risk-tag">{t('content.account.costsChakra')}</span>}
                      </b>
                      <span>{item.sub}</span>
                    </div>
                    <span className="module-pill">{item.val ? t('content.account.on') : t('content.account.off')}</span>
                  </button>
                ))}
              </div>

              <div className="secondary-stats-row">
                <span>{t('content.account.market')} <b>{m.synced ? `${m.listingsUsed}/${m.listingsMax}` : '—'}</b> {t('content.account.sellable', { count: m.sellableCount.toLocaleString(locale) })}</span>
                <span>{t('content.account.album')} <b>{m.synced ? `${m.completionPct.toLocaleString(locale)}%` : '—'}</b> ({m.uniqueOwned.toLocaleString(locale)}/{m.catalogSize.toLocaleString(locale)})</span>
                <span>{t('content.account.arcade')} <b>{m.ticketsBalance.toLocaleString(locale)}</b> {t('content.account.tickets')}</span>
                <span>{t('content.account.gains')} <b style={{ color: 'var(--ok)' }}>+{m.chakraGenerated.toLocaleString(locale)} ◆</b> {t('content.account.sales', { count: m.cardsSold.toLocaleString(locale) })}</span>
              </div>

              <div className="accordion-footer-row">
                <button
                  type="button"
                  aria-pressed={isDryRun}
                  className={`pill ${isDryRun ? 'pill--warn' : ''}`}
                  onClick={() => onPatchSettings(account.id, { dryRun: !isDryRun })}
                >
                  {t('content.account.dryRun')} {isDryRun ? t('content.account.on') : t('content.account.off')}
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={Boolean(snap.busy)}
                  onClick={() => onSendCommand(account.id, { type: 'km:cmd:run-games-farm', manual: true })}
                >
                  {snap.gamesTabOpen ? t('content.account.roomRunning') : t('content.account.runRoom')}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
