import React, { useMemo } from 'react';
import { Flame, Gamepad2, Gem, Gift, ShieldCheck, TrendingUp, Zap } from 'lucide-react';
import type { AccountSnapshot, SharedHubStats } from '../shared/types';
import { aggregateMetrics, MYTHIC_PITY_CAP } from './dashboard-metrics';

interface MultiAccountSummaryProps {
  accounts: AccountSnapshot[];
  sharedHub?: SharedHubStats;
}

/** Warm hairline summary strip displayed automatically when managing 2+ Kyara accounts. */
export const MultiAccountSummary: React.FC<MultiAccountSummaryProps> = ({ accounts, sharedHub }) => {
  const totals = useMemo(() => aggregateMetrics(accounts), [accounts]);
  if (accounts.length < 2) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 14 }}>
      <div className="summary-strip">
        <div className="summary-cell">
          <span className="summary-cell__lbl"><Gem size={12} color="var(--gold)" aria-hidden="true" /> Chakra cumulé</span>
          <b className="summary-cell__val" style={{ color: 'var(--gold)' }}>{totals.totalChakra.toLocaleString('fr-FR')} ◆</b>
          <span className="summary-cell__sub">{totals.totalChakraHeld > 0 ? `+${totals.totalChakraHeld} ◆ en vente` : 'Tous comptes'}</span>
        </div>

        <div className="summary-cell">
          <span className="summary-cell__lbl"><TrendingUp size={12} color="var(--ok)" aria-hidden="true" /> Gains cumulés</span>
          <b className="summary-cell__val" style={{ color: 'var(--ok)' }}>+{totals.totalGenerated.toLocaleString('fr-FR')} ◆</b>
          <span className="summary-cell__sub">{totals.totalSold} ventes · {totals.totalRecycled} recyclés</span>
        </div>

        <div className="summary-cell">
          <span className="summary-cell__lbl"><Gift size={12} color="var(--cyan)" aria-hidden="true" /> Boosters prêts</span>
          <b className="summary-cell__val">{totals.syncedCount > 0 ? `${totals.totalFreePacks} / ${totals.totalFreeMax}` : '—'}{totals.totalBonusPacks > 0 ? ` +${totals.totalBonusPacks}` : ''}</b>
          <span className="summary-cell__sub">{totals.goldenReadyAccounts > 0 ? `${totals.goldenReadyAccounts} Pack Doré prêt` : 'Packs gratuits'}</span>
        </div>

        <div className="summary-cell">
          <span className="summary-cell__lbl"><Flame size={12} color="var(--purple)" aria-hidden="true" /> Pitié Mythique max</span>
          <b className="summary-cell__val" style={{ color: totals.pityNearAccounts > 0 ? 'var(--gold)' : 'var(--fg)' }}>
            {totals.syncedCount > 0 ? `${totals.maxPity} / ${MYTHIC_PITY_CAP}` : '—'}
          </b>
          <span className="summary-cell__sub">{totals.closestPityAccountName || 'En attente'}</span>
        </div>

        <div className="summary-cell">
          <span className="summary-cell__lbl"><Gamepad2 size={12} color="var(--acc2)" aria-hidden="true" /> Tickets Arcade</span>
          <b className="summary-cell__val">{totals.totalTickets}</b>
          <span className="summary-cell__sub">Jour {totals.totalTicketsToday}/{totals.totalTicketsDayCap || 60}</span>
        </div>
      </div>

      <div className="synergy-strip">
        <span className="synergy-item" title="Les prix du marché sont partagés entre tes comptes">
          <Zap size={12} color="var(--ok)" aria-hidden="true" /> Synchro partagée : {sharedHub?.hits ?? 0} économie(s)
        </span>
        <span className="synergy-item" title="Tes comptes évitent de casser leurs propres prix">
          <ShieldCheck size={12} color="var(--ok)" aria-hidden="true" /> Anti auto-concurrence : {sharedHub?.selfUndercutPrevented ?? 0} annonce(s) protégée(s)
        </span>
      </div>
    </div>
  );
};
