import React, { useMemo } from 'react';
import { ArrowLeftRight, Gamepad2, Gift, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import type { AccountSnapshot, AutoTradeStatus, SharedHubStats } from '../shared/types';
import {
  aggregateMetrics,
  extractAccountMetrics,
  MYTHIC_PITY_CAP,
  normalizeKyaraAssetUrl
} from './dashboard-metrics';

interface MultiAccountSummaryProps {
  accounts: AccountSnapshot[];
  scopeAccountId?: string | null;
  sharedHub?: SharedHubStats;
  autoTradeStatus?: AutoTradeStatus;
  onOpenReadyBoosters?: () => void;
  onSyncScope?: () => void;
  onRunAutoTrades?: () => void;
  onOpenSynergyDetails?: () => void;
}

const PITY_RING_CIRCUMFERENCE = 2 * Math.PI * 30; // 188.50

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #FF4D2E, #8F1D14)',
  'linear-gradient(135deg, #2563EB, #0EA5E9)'
];

/** 10/10 Open-Canvas Monumental Chakra Hero + 3-Tile Frosted Bento Grid (adapts to all-accounts or single-account scope). */
export const MultiAccountSummary: React.FC<MultiAccountSummaryProps> = ({
  accounts,
  scopeAccountId,
  sharedHub,
  autoTradeStatus,
  onOpenReadyBoosters,
  onSyncScope,
  onRunAutoTrades,
  onOpenSynergyDetails
}) => {
  const scopedAccounts = useMemo(() => {
    if (scopeAccountId && accounts.length >= 2) {
      const found = accounts.find((a) => a.account.id === scopeAccountId);
      if (found) return [found];
    }
    return accounts;
  }, [accounts, scopeAccountId]);

  const totals = useMemo(() => aggregateMetrics(scopedAccounts), [scopedAccounts]);
  const isAllMulti = accounts.length >= 2 && scopedAccounts.length >= 2;
  const activeCount = scopedAccounts.filter(
    (a) => a.settings?.masterEnabled && a.account.mode !== 'manual'
  ).length;

  const boosterPct = totals.totalFreeMax > 0
    ? Math.min(100, Math.max(0, Math.round((totals.totalFreePacks / totals.totalFreeMax) * 100)))
    : 0;

  const pityPct = Math.min(100, Math.max(0, Math.round((totals.maxPity / MYTHIC_PITY_CAP) * 100)));
  const pityOffset = (PITY_RING_CIRCUMFERENCE * (1 - pityPct / 100)).toFixed(2);
  const pityRemaining = Math.max(0, MYTHIC_PITY_CAP - totals.maxPity);

  const nextFreeLabel = useMemo(() => {
    for (const snap of scopedAccounts) {
      const lbl = extractAccountMetrics(snap).nextFreeLabel;
      if (lbl) return lbl;
    }
    return null;
  }, [scopedAccounts]);

  const firstTwo = accounts.slice(0, 2);
  const transferredCount = autoTradeStatus?.cardsTransferredTotal ?? autoTradeStatus?.completedTotal ?? 0;
  const protectedCount = autoTradeStatus?.protectedDuplicateCount ?? 0;

  const deltaLabel =
    totals.totalGenerated > 0
      ? `+${totals.totalGenerated.toLocaleString('fr-FR')} ◆ générés`
      : totals.totalChakraHeld > 0
        ? `+${totals.totalChakraHeld.toLocaleString('fr-FR')} ◆ en vente`
        : `${totals.totalSold} ventes · ${totals.totalRecycled} recyclés`;

  const scopeSub = isAllMulti
    ? `Solde cumulé synchronisé · ${activeCount}/${scopedAccounts.length} comptes actifs`
    : scopedAccounts[0]
      ? `${scopedAccounts[0].account.name} · Pilote ${scopedAccounts[0].settings?.masterEnabled ? 'actif' : 'en pause'}`
      : 'En attente de synchronisation';

  if (accounts.length === 0) return null;

  return (
    <div className="overview-stack">
      {/* Open-Canvas Monumental Hero */}
      <div className="hero-overview">
        <div>
          <div className="hero-overview__chakra-row">
            <span className="hero-overview__chakra">{totals.totalChakra.toLocaleString('fr-FR')}</span>
            <svg
              className="hero-overview__diamond"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M12 3 19 12 12 21 5 12 12 3Z" fill="currentColor" fillOpacity="0.26" />
            </svg>
          </div>
          <div className="hero-overview__subrow">
            <span className="hero-delta-pill">{deltaLabel}</span>
            <span className="hero-subtext">{scopeSub}</span>
          </div>
          {isAllMulti && (
            <div className="hero-overview__subrow hero-subtext">
              <span>{totals.totalChakraHeld.toLocaleString('fr-FR')} ◆ en vente</span>
              <span>{totals.totalSold} ventes · {totals.totalRecycled} recyclés</span>
              <span>{totals.totalTickets} tickets Arcade · Jour {totals.totalTicketsToday}/{totals.totalTicketsDayCap || 60}</span>
            </div>
          )}
        </div>

        <div className="hero-overview__actions">
          <button
            type="button"
            className="btn btn--pill btn--primary"
            onClick={onOpenReadyBoosters}
            disabled={totals.syncedCount === 0 || totals.totalFreePacks + totals.totalBonusPacks === 0}
            title="Ouvrir les boosters gratuits recommandés"
          >
            <Sparkles size={13.5} aria-hidden="true" />
            <span>Ouvrir boosters prêts</span>
          </button>
          <button
            type="button"
            className="btn btn--pill"
            onClick={onSyncScope}
            title="Actualiser les données et les cours Kyara"
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Synchroniser</span>
          </button>
        </div>
      </div>

      {/* 3-Column Bento Grid */}
      <div className="bento-grid">
        {/* Tile 1 — Boosters prêts */}
        <div className="bento-tile bento-tile--boosters">
          <div className="bento-tile__top">
            <div className="bento-icon-badge" aria-hidden="true">
              <Gift size={19} />
            </div>
            <span className="bento-chip">
              {nextFreeLabel ? `Prochain · ${nextFreeLabel}` : totals.totalFreePacks > 0 ? 'Boosters prêts' : 'Arcade · ' + totals.totalTickets}
            </span>
          </div>

          <div>
            <div className="bento-label">Boosters prêts</div>
            <div className="bento-value-row">
              <span className="bento-value">
                {totals.syncedCount > 0 ? totals.totalFreePacks : '—'}
              </span>
              <span className="bento-value-max">
                / {totals.syncedCount > 0 ? totals.totalFreeMax : 10}
                {totals.totalBonusPacks > 0 ? ` (+${totals.totalBonusPacks})` : ''}
              </span>
            </div>
            <div
              className="bento-progress-track"
              role="progressbar"
              aria-label="Boosters gratuits prêts"
              aria-valuenow={totals.totalFreePacks}
              aria-valuemin={0}
              aria-valuemax={Math.max(1, totals.totalFreeMax)}
            >
              <div className="bento-progress-fill" style={{ width: `${boosterPct}%` }} />
            </div>
          </div>

          <div className={`bento-foot ${totals.goldenReadyAccounts > 0 || totals.totalBonusPacks > 0 ? 'bento-foot--gold' : ''}`}>
            {totals.goldenReadyAccounts > 0
              ? `${totals.goldenReadyAccounts} Pack Doré prêt !`
              : totals.totalBonusPacks > 0
                ? `+${totals.totalBonusPacks} packs bonus cumulés`
                : `${totals.totalTickets} tickets Arcade disponibles`}
          </div>
        </div>

        {/* Tile 2 — Pitié Mythique */}
        <div className="bento-tile bento-tile--row">
          <div className="bento-pity-col">
            <div>
              <div className="bento-label">
                {isAllMulti ? 'Pitié Mythique max' : 'Pitié Mythique'}
              </div>
              <div className="bento-value-row" style={{ marginTop: 8 }}>
                <span className="bento-value">
                  {totals.syncedCount > 0 ? totals.maxPity : '—'}
                </span>
                <span className="bento-value-max">/ {MYTHIC_PITY_CAP}</span>
              </div>
            </div>
            <div className="bento-foot bento-foot--gold">
              {totals.syncedCount > 0
                ? `${pityRemaining} avant garantie${isAllMulti && totals.closestPityAccountName ? ` · ${totals.closestPityAccountName}` : ''}`
                : 'En attente de synchro'}
            </div>
          </div>

          <div className="bento-ring-wrap" aria-label={`Pitié Mythique ${pityPct}%`}>
            <svg width="74" height="74" viewBox="0 0 74 74" className="bento-ring-svg" aria-hidden="true">
              <circle cx="37" cy="37" r="30" className="bento-ring-track" />
              <circle
                cx="37"
                cy="37"
                r="30"
                className="bento-ring-value"
                strokeDasharray={PITY_RING_CIRCUMFERENCE.toFixed(1)}
                strokeDashoffset={pityOffset}
              />
            </svg>
            <span className="bento-ring-pct">{totals.syncedCount > 0 ? `${pityPct}%` : '—'}</span>
          </div>
        </div>

        {/* Tile 3 — Synergie Inter-Comptes (multi) OR Arcade & Activité (single) */}
        {accounts.length >= 2 ? (
          <div className="bento-tile">
            <div className="bento-tile__top">
              <div className="bento-synergy-pair" aria-hidden="true">
                {firstTwo.map((snap, idx) => {
                  const av = normalizeKyaraAssetUrl(
                    snap.dashboard?.me?.avatar ||
                      (snap.dashboard?.me as any)?.avatarUrl ||
                      snap.dashboard?.me?.discord?.avatar
                  );
                  const init = (snap.account.name || 'K').trim().charAt(0).toUpperCase();
                  return (
                    <React.Fragment key={snap.account.id}>
                      {idx === 1 && (
                        <ArrowLeftRight size={14} style={{ color: 'var(--fg2)', flexShrink: 0 }} />
                      )}
                      <span
                        className="rail-avatar rail-avatar--sm"
                        style={av ? undefined : { background: AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length] }}
                      >
                        {av ? <img src={av} alt="" className="rail-avatar__img" /> : init}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>
              <button type="button" className="bento-link-btn" onClick={onOpenSynergyDetails}>
                Détails →
              </button>
            </div>

            <div>
              <div className="bento-label bento-label--strong">Synergie Inter-Comptes</div>
              <div className="bento-foot" style={{ marginTop: 4 }}>
                {transferredCount} transférée(s) · {protectedCount} doublon(s) protégé(s)
              </div>
              <div className="bento-foot" style={{ marginTop: 3, color: 'var(--mut)', fontSize: 11.5 }}>
                <ShieldCheck size={12} style={{ verticalAlign: '-2px', marginRight: 4, color: 'var(--ok-ink)' }} />
                {sharedHub?.hits ?? 0} économie(s) marché partagé
              </div>
              <div className="bento-foot">
                {sharedHub?.selfUndercutPrevented ?? 0} annonce(s) protégée(s) de l’auto-concurrence
              </div>
            </div>

            <button
              type="button"
              className="bento-cta-tonal"
              disabled={Boolean(autoTradeStatus?.running)}
              onClick={onRunAutoTrades}
            >
              {autoTradeStatus?.running ? 'Échanges en cours…' : 'Lancer échange auto'}
            </button>
          </div>
        ) : (
          <div className="bento-tile">
            <div className="bento-tile__top">
              <div className="bento-icon-badge bento-icon-badge--gold" aria-hidden="true">
                <Gamepad2 size={19} />
              </div>
              <span className="bento-chip">
                Jour {totals.totalTicketsToday}/{totals.totalTicketsDayCap || 60}
              </span>
            </div>

            <div>
              <div className="bento-label">Tickets Arcade &amp; Bilan</div>
              <div className="bento-value-row">
                <span className="bento-value">{totals.totalTickets}</span>
                <span className="bento-value-max">tickets</span>
              </div>
              <div className="bento-foot" style={{ marginTop: 4 }}>
                {totals.totalSold} ventes · {totals.totalRecycled} recyclés
              </div>
            </div>

            <button type="button" className="bento-cta-tonal" onClick={onOpenSynergyDetails}>
              Voir ma collection →
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
