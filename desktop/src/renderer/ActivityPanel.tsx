import React, { useMemo, useState } from 'react';
import { History, Sparkles } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';

interface ActivityPanelProps {
  accounts: AccountSnapshot[];
}

type RarityFilter = 'ALL' | 'M' | 'L' | 'E';
type LogFilter = 'ALL' | 'IMPORTANT';

const RAR_RANK: Record<string, number> = { M: 6, L: 5, E: 4, R: 3, U: 2, C: 1 };
const RAR_FILTERS: Array<{ id: RarityFilter; label: string }> = [
  { id: 'ALL', label: 'Toutes' },
  { id: 'M', label: 'Mythique' },
  { id: 'L', label: 'Légendaire' },
  { id: 'E', label: 'Épique' }
];

function classifyJournalEvent(msg: string): 'drop' | 'sale' | 'sim' | 'err' | 'info' {
  const low = msg.toLowerCase();
  if (low.includes('simulation') || low.includes('dry-run')) return 'sim';
  if (low.includes('erreur') || low.includes('échec') || low.includes('expir')) return 'err';
  if (low.includes('mythique') || low.includes('légendaire') || low.includes('booster') || low.includes('drop')) return 'drop';
  if (low.includes('vend') || low.includes('vente') || low.includes('achat') || low.includes('recycl') || low.includes('◆')) return 'sale';
  return 'info';
}

/** Clean drops gallery and readable recent player activity list. */
export const ActivityPanel: React.FC<ActivityPanelProps> = ({ accounts }) => {
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('ALL');
  const [journalAccountId, setJournalAccountId] = useState<string>('ALL');
  const [logFilter, setLogFilter] = useState<LogFilter>('ALL');
  const isMulti = accounts.length >= 2;

  const bestPulls = useMemo(() => {
    const merged: Array<any & { accountName: string }> = [];
    for (const s of accounts) {
      const pulls = s.bestPulls.length ? s.bestPulls : s.dashboard?.bestPulls || [];
      for (const p of pulls) merged.push({ ...p, accountName: s.account.name });
    }
    return merged
      .filter((p) => rarityFilter === 'ALL' || p.rarity === rarityFilter)
      .sort((a, b) => (RAR_RANK[b.rarity] || 0) - (RAR_RANK[a.rarity] || 0) || Number(b.pulledAt || 0) - Number(a.pulledAt || 0))
      .slice(0, 40);
  }, [accounts, rarityFilter]);

  const journal = useMemo(() => {
    const rows: Array<any & { accountName: string; kind: ReturnType<typeof classifyJournalEvent> }> = [];
    for (const s of accounts) {
      if (journalAccountId !== 'ALL' && s.account.id !== journalAccountId) continue;
      for (const entry of s.journal || []) {
        const msg = String(entry?.message || '');
        const kind = classifyJournalEvent(msg);
        if (logFilter === 'IMPORTANT' && kind !== 'drop' && kind !== 'sale') continue;
        rows.push({ ...entry, accountName: s.account.name, kind });
      }
    }
    return rows.sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0)).slice(0, 70);
  }, [accounts, journalAccountId, logFilter]);

  return (
    <div className="split-2">
      <section className="panel activity-panel-col">
        <div className="panel__head">
          <h2 className="panel__title"><Sparkles size={14} color="var(--gold)" aria-hidden="true" /> Meilleurs Drops</h2>
          <div className="segmented-control">
            {RAR_FILTERS.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={rarityFilter === r.id}
                className={`seg-btn ${rarityFilter === r.id ? 'is-active' : ''}`}
                onClick={() => setRarityFilter(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        {bestPulls.length === 0 ? (
          <div style={{ color: 'var(--mut)', padding: '14px 0', fontSize: 12.5 }}>
            Aucun drop rare enregistré pour l'instant.
          </div>
        ) : (
          <div className="pulls-grid">
            {bestPulls.map((p, idx) => (
              <div key={`${p.characterId}-${p.pulledAt}-${idx}`} className="pull-card">
                {p.image ? (
                  <img src={p.image} alt={p.name} width={38} height={52} loading="lazy" decoding="async" />
                ) : (
                  <div className="collection-card-tile__placeholder">{p.rarity}</div>
                )}
                <div className="pull-card__info">
                  <div className="pull-card__name">
                    <span className={`rarity-dot rarity-dot--${p.rarity}`} aria-hidden="true" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                  </div>
                  <div className="pull-card__sub">
                    {p.medianPrice ? `${p.medianPrice} ◆` : 'Prix N/A'} · {p.packName || 'Booster'}
                    {isMulti ? ` · ${p.accountName}` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel activity-panel-col">
        <div className="panel__head">
          <h2 className="panel__title"><History size={14} color="var(--cyan)" aria-hidden="true" /> Activité récente</h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="segmented-control">
              <button type="button" aria-pressed={logFilter === 'ALL'} className={`seg-btn ${logFilter === 'ALL' ? 'is-active' : ''}`} onClick={() => setLogFilter('ALL')}>
                Tout
              </button>
              <button type="button" aria-pressed={logFilter === 'IMPORTANT'} className={`seg-btn ${logFilter === 'IMPORTANT' ? 'is-active' : ''}`} onClick={() => setLogFilter('IMPORTANT')}>
                Ventes &amp; Drops
              </button>
            </div>
            {isMulti && (
              <select
                className="cockpit-drawer__select"
                value={journalAccountId}
                onChange={(e) => setJournalAccountId(e.target.value)}
                aria-label="Filtrer l'activité par compte"
              >
                <option value="ALL">Tous les comptes</option>
                {accounts.map((a) => (
                  <option key={a.account.id} value={a.account.id}>{a.account.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>
        {journal.length === 0 ? (
          <div style={{ color: 'var(--mut)', padding: '14px 0', fontSize: 12.5 }}>En attente d'événements…</div>
        ) : (
          <div className="journal-list" role="log" aria-live="polite" aria-relevant="additions">
            {journal.map((entry, idx) => (
              <div key={`${entry.ts}-${idx}`} className="journal-row">
                <span className="journal-row__msg">
                  <span className={`journal-dot journal-dot--${entry.kind}`} aria-hidden="true" />
                  <span>
                    {isMulti && <b style={{ color: 'var(--fg)', marginRight: 5 }}>[{entry.accountName}]</b>}
                    {entry.message}
                  </span>
                </span>
                <span className="journal-row__time">
                  {entry.ts ? new Date(entry.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
