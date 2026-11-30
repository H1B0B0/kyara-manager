import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, ShieldCheck, Zap, ExternalLink } from 'lucide-react';
import type { AccountSnapshot, SharedHubStats } from '../shared/types';
import { computeCrossAccountTrades } from './cross-account-trades';

interface Props {
  accounts: AccountSnapshot[];
  sharedHub?: SharedHubStats;
  onOpenTrades: (accountId: string) => void;
}

type RarityFilter = 'ALL' | 'M' | 'L' | 'E' | 'R' | 'U' | 'C';

export const SynergyPanel: React.FC<Props> = ({ accounts, sharedHub, onOpenTrades }) => {
  const [view, setView] = useState<'swaps' | 'needs'>('swaps');
  const [rarity, setRarity] = useState<RarityFilter>('ALL');

  const report = useMemo(() => computeCrossAccountTrades(accounts), [accounts]);

  const filteredSwaps = useMemo(
    () => report.swaps.filter((s) => rarity === 'ALL' || s.rarity === rarity).slice(0, 20),
    [report.swaps, rarity]
  );

  const filteredNeeds = useMemo(
    () => report.needs.filter((n) => rarity === 'ALL' || n.card.rarity === rarity).slice(0, 24),
    [report.needs, rarity]
  );

  return (
    <section className="panel">
      <div className="panel__head">
        <h2 className="panel__title">
          <ArrowLeftRight size={14} color="#38bdf8" /> Synergie Multi-Comptes &amp; Échanges Inter-Comptes
        </h2>
        <div className="synergy-strip">
          <span className="pill pill--ok" title="Appels marché/prix économisés via le cache partagé Electron">
            <Zap size={12} /> Cache partagé : {sharedHub?.hits ?? 0} hit(s) ({sharedHub?.entries ?? 0} entrées)
          </span>
          <span className="pill" title="Annonces de tes autres comptes détectées et exclues de l'auto-undercut">
            <ShieldCheck size={12} color="#86efac" /> Anti auto-concurrence : {sharedHub?.sisterListingsTracked ?? 0} annonce(s) · {sharedHub?.selfUndercutPrevented ?? 0} protégée(s)
          </span>
        </div>
      </div>

      <div className="panel__head">
        <div style={{ display: 'flex', gap: 6 }}>
          <button className={`btn btn--sm ${view === 'swaps' ? 'btn--primary' : ''}`} onClick={() => setView('swaps')}>
            Échanges 1-pour-1 ({report.swaps.length})
          </button>
          <button className={`btn btn--sm ${view === 'needs' ? 'btn--primary' : ''}`} onClick={() => setView('needs')}>
            Besoins directs ({report.needs.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {(['ALL', 'M', 'L', 'E', 'R', 'U', 'C'] as RarityFilter[]).map((r) => (
            <button key={r} className={`btn btn--sm ${rarity === r ? 'btn--primary' : ''}`} onClick={() => setRarity(r)}>
              {r === 'ALL' ? 'Toutes' : r}
            </button>
          ))}
        </div>
      </div>

      {report.syncedAccountsCount < 2 ? (
        <div style={{ color: 'var(--muted)', fontSize: 12 }}>
          Synchronise au moins 2 comptes connectés pour calculer automatiquement les échanges possibles entre tes comptes.
        </div>
      ) : view === 'swaps' ? (
        filteredSwaps.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: 12 }}>
            Aucun échange mutuel 1-pour-1 trouvé pour ce filtre (regarde « Besoins directs » pour les dons à sens unique).
          </div>
        ) : (
          <div className="swap-list">
            {filteredSwaps.map((s, idx) => (
              <div key={`${s.accountAId}-${s.cardFromA.characterId}-${s.accountBId}-${s.cardFromB.characterId}-${idx}`} className="swap-row">
                <div className="swap-side">
                  <span className={`tag tag--${s.rarity}`}>{s.rarity}</span>
                  <span>
                    <b>{s.accountAName}</b> donne <b>{s.cardFromA.name}</b>
                    {s.cardFromA.medianPrice > 0 ? ` (${s.cardFromA.medianPrice} ◆)` : ''}
                  </span>
                </div>
                <span className="swap-arrow">⇄</span>
                <div className="swap-side">
                  <span>
                    <b>{s.accountBName}</b> donne <b>{s.cardFromB.name}</b>
                    {s.cardFromB.medianPrice > 0 ? ` (${s.cardFromB.medianPrice} ◆)` : ''}
                  </span>
                </div>
                <div className="swap-actions">
                  <button className="btn btn--sm" onClick={() => onOpenTrades(s.accountAId)} title={`Ouvrir ${s.accountAName} sur Échanges`}>
                    <ExternalLink size={11} /> {s.accountAName}
                  </button>
                  <button className="btn btn--sm" onClick={() => onOpenTrades(s.accountBId)} title={`Ouvrir ${s.accountBName} sur Échanges`}>
                    <ExternalLink size={11} /> {s.accountBName}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredNeeds.length === 0 ? (
        <div style={{ color: 'var(--muted)', fontSize: 12 }}>Aucun doublon disponible manquant à un autre compte pour ce filtre.</div>
      ) : (
        <div className="swap-list">
          {filteredNeeds.map((n, idx) => (
            <div key={`${n.fromAccountId}-${n.toAccountId}-${n.card.characterId}-${idx}`} className="swap-row">
              <div className="swap-side">
                <span className={`tag tag--${n.card.rarity}`}>{n.card.rarity}</span>
                <span>
                  <b>{n.fromAccountName}</b> a <b>{n.card.name}</b> (×{n.card.spare} dispo
                  {n.card.medianPrice > 0 ? ` · ${n.card.medianPrice} ◆` : ''}) → manque à <b>{n.toAccountName}</b>
                </span>
              </div>
              <div className="swap-actions">
                <button className="btn btn--sm" onClick={() => onOpenTrades(n.fromAccountId)}>
                  <ExternalLink size={11} /> {n.fromAccountName}
                </button>
                <button className="btn btn--sm" onClick={() => onOpenTrades(n.toAccountId)}>
                  <ExternalLink size={11} /> {n.toAccountName}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
