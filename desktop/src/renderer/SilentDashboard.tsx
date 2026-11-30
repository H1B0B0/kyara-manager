import React, { useMemo, useState } from 'react';
import { Coins, Sparkles, Package, Gamepad2, Flame, Store } from 'lucide-react';
import type { AccountMode, AccountSnapshot, SharedHubStats } from '../shared/types';
import { aggregateMetrics, MYTHIC_PITY_CAP } from './dashboard-metrics';
import { AccountCard } from './AccountCard';
import { SynergyPanel } from './SynergyPanel';

interface Props {
  accounts: AccountSnapshot[];
  selectedAccountId: string | null;
  sharedHub?: SharedHubStats;
  onSelectAccount: (id: string) => void;
  onChangeMode: (id: string, mode: AccountMode) => void;
  onPatchSettings: (id: string, patch: Record<string, any>) => void;
  onSendCommand: (id: string, command: Record<string, any>) => void;
  onOpenTrades: (accountId: string) => void;
}

type RarityFilter = 'ALL' | 'M' | 'L' | 'E';

const rarRank: Record<string, number> = { M: 6, L: 5, E: 4, R: 3, U: 2, C: 1 };

export const SilentDashboard: React.FC<Props> = ({
  accounts,
  selectedAccountId,
  sharedHub,
  onSelectAccount,
  onChangeMode,
  onPatchSettings,
  onSendCommand,
  onOpenTrades
}) => {
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('ALL');

  const scoped = useMemo(() => {
    if (scope === 'selected' && selectedAccountId) {
      return accounts.filter((a) => a.account.id === selectedAccountId);
    }
    return accounts;
  }, [accounts, scope, selectedAccountId]);

  const totals = useMemo(() => aggregateMetrics(scoped), [scoped]);

  const bestPulls = useMemo(() => {
    const merged: Array<any & { accountName: string }> = [];
    for (const s of scoped) {
      const pulls = s.bestPulls.length ? s.bestPulls : s.dashboard?.bestPulls || [];
      for (const p of pulls) {
        merged.push({ ...p, accountName: s.account.name });
      }
    }
    return merged
      .filter((p) => rarityFilter === 'ALL' || p.rarity === rarityFilter)
      .sort((a, b) => (rarRank[b.rarity] || 0) - (rarRank[a.rarity] || 0) || Number(b.pulledAt || 0) - Number(a.pulledAt || 0))
      .slice(0, 30);
  }, [scoped, rarityFilter]);

  const journal = useMemo(() => {
    const rows: Array<any & { accountName: string }> = [];
    for (const s of scoped) {
      for (const entry of s.journal || []) {
        rows.push({ ...entry, accountName: s.account.name });
      }
    }
    return rows.sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0)).slice(0, 35);
  }, [scoped]);

  return (
    <div className="silent-scroll">
      <div className="panel__head">
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`pill ${scope === 'all' ? 'pill--acc' : ''}`}
            onClick={() => setScope('all')}
          >
            Tous les comptes ({accounts.length})
          </button>
          <button
            className={`pill ${scope === 'selected' ? 'pill--acc' : ''}`}
            onClick={() => setScope('selected')}
          >
            Compte sélectionné uniquement
          </button>
        </div>
        <span style={{ fontSize: 11, color: 'var(--muted)' }}>
          {totals.syncedCount}/{scoped.length} compte(s) synchronisé(s)
        </span>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-card__label"><Coins size={12} /> Chakra total</span>
          <span className="kpi-card__value" style={{ color: 'var(--gold)' }}>{totals.totalChakra.toLocaleString('fr-FR')} ◆</span>
          <span className="kpi-card__sub">
            {totals.totalChakraHeld > 0 ? `+${totals.totalChakraHeld.toLocaleString('fr-FR')} ◆ en vente` : 'Soldes cumulés en direct'}
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label"><Sparkles size={12} /> Chakra générés (ROI)</span>
          <span className="kpi-card__value" style={{ color: 'var(--green)' }}>+{totals.totalGenerated.toLocaleString('fr-FR')} ◆</span>
          <span className="kpi-card__sub">{totals.totalSold} vente(s) · {totals.totalRecycled} recyclage(s)</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label"><Package size={12} /> Boosters gratuits prêts</span>
          <span className="kpi-card__value" style={{ color: totals.goldenReadyAccounts > 0 ? 'var(--gold)' : 'var(--cyan)' }}>
            {totals.syncedCount > 0 ? `${totals.totalFreePacks} / ${totals.totalFreeMax}` : '—'}
            {totals.totalBonusPacks > 0 ? ` +${totals.totalBonusPacks}` : ''}
          </span>
          <span className="kpi-card__sub">
            {totals.goldenReadyAccounts > 0
              ? `${totals.goldenReadyAccounts} pack(s) doré(s) prêt(s) !`
              : 'Désactivable par compte ci-dessous'}
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label"><Flame size={12} /> Pitié Mythique max</span>
          <span className="kpi-card__value" style={{ color: totals.pityNearAccounts > 0 ? 'var(--gold)' : '#d8b4fe' }}>
            {totals.syncedCount > 0 ? `${totals.maxPity} / ${MYTHIC_PITY_CAP}` : '—'}
          </span>
          <span className="kpi-card__sub">
            {totals.closestPityAccountName
              ? `${totals.closestPityAccountName} · reste ${totals.maxPityRemaining}`
              : 'En attente de synchro'}
          </span>
          <div className="pity-bar" aria-hidden="true">
            <div className={`pity-bar__fill ${totals.pityNearAccounts > 0 ? 'is-near' : ''}`} style={{ width: `${totals.maxPityPct}%` }} />
          </div>
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label"><Store size={12} /> Marché & Doublons</span>
          <span className="kpi-card__value">{totals.syncedCount > 0 ? `${totals.totalListingsUsed} / ${totals.totalListingsMax}` : '—'}</span>
          <span className="kpi-card__sub">
            {totals.totalSellableCount > 0
              ? `${totals.totalSellableCount} vendables (+${totals.totalSellableNet} ◆) · ${totals.totalDealsCount} deal(s)`
              : `${totals.totalDealsCount} deal(s) repéré(s)`}
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-card__label"><Gamepad2 size={12} /> Tickets & Missions</span>
          <span className="kpi-card__value" style={{ color: 'var(--purple)' }}>{totals.totalTickets}</span>
          <span className="kpi-card__sub">
            Jour {totals.totalTicketsToday}/{totals.totalTicketsDayCap || 60}
            {totals.totalClaimableMissions > 0 ? ` · ${totals.totalClaimableMissions} mission(s)` : ' · Anti-veille actif'}
          </span>
        </div>
      </div>

      <section className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Pilotes multi-comptes (Mode Silencieux)</h2>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>
            Chaque compte a sa session isolée, sa jauge de Pitié Mythique et ses réglages indépendants.
          </span>
        </div>
        <div className="accounts-grid">
          {accounts.map((snap) => (
            <AccountCard
              key={snap.account.id}
              snap={snap}
              isSelected={snap.account.id === selectedAccountId}
              onSelect={onSelectAccount}
              onChangeMode={onChangeMode}
              onPatchSettings={onPatchSettings}
              onSendCommand={onSendCommand}
            />
          ))}
        </div>
      </section>

      <SynergyPanel accounts={accounts} sharedHub={sharedHub} onOpenTrades={onOpenTrades} />

      <div className="split-2">
        <section className="panel">
          <div className="panel__head">
            <h2 className="panel__title"><Sparkles size={14} color="#f5c518" /> Meilleurs Drops (Butin)</h2>
            <div style={{ display: 'flex', gap: 4 }}>
              {(['ALL', 'M', 'L', 'E'] as RarityFilter[]).map((r) => (
                <button
                  key={r}
                  className={`btn btn--sm ${rarityFilter === r ? 'btn--primary' : ''}`}
                  onClick={() => setRarityFilter(r)}
                >
                  {r === 'ALL' ? 'Tous' : r}
                </button>
              ))}
            </div>
          </div>
          {bestPulls.length === 0 ? (
            <div style={{ color: 'var(--muted)', padding: '16px 0' }}>Aucun drop enregistré pour le moment.</div>
          ) : (
            <div className="pulls-grid">
              {bestPulls.map((p, idx) => (
                <div key={`${p.characterId}-${p.pulledAt}-${idx}`} className="pull-card">
                  {p.image ? <img src={p.image} alt={p.name} /> : <div style={{ width: 38, height: 52, borderRadius: 6, background: '#262335' }} />}
                  <div className="pull-card__info">
                    <div className="pull-card__name">{p.name}</div>
                    <div className="pull-card__sub">
                      <span className={`tag tag--${p.rarity}`}>{p.rarity}</span> · {p.accountName}
                    </div>
                    <div className="pull-card__sub">
                      {p.medianPrice ? `${p.medianPrice} ◆` : 'Prix N/A'} · {p.packName || 'Booster'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Journal live multi-comptes</h2>
          </div>
          {journal.length === 0 ? (
            <div style={{ color: 'var(--muted)', padding: '16px 0' }}>En attente d'événements…</div>
          ) : (
            <div className="journal-list">
              {journal.map((entry, idx) => (
                <div key={`${entry.ts}-${idx}`} className="journal-row">
                  <span><b style={{ color: 'var(--gold)' }}>[{entry.accountName}]</b> {entry.message}</span>
                  <span style={{ color: 'var(--muted)', flexShrink: 0 }}>
                    {entry.ts ? new Date(entry.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
