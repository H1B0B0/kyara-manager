import { useDesktopLocale } from './locale';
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
  const { t, locale } = useDesktopLocale();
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
          <ArrowLeftRight size={14} color="#38bdf8" /> {t('content.synergy.title')}
        </h2>
        <div className="synergy-strip">
          <span className="pill pill--ok" title={t('content.synergy.cacheTip')}>
            <Zap size={12} /> {t('content.synergy.cache', { count: (sharedHub?.hits ?? 0).toLocaleString(locale), entries: (sharedHub?.entries ?? 0).toLocaleString(locale) })}
          </span>
          <span className="pill" title={t('content.synergy.shieldTip')}>
            <ShieldCheck size={12} color="#86efac" /> {t('content.synergy.shield', { count: (sharedHub?.sisterListingsTracked ?? 0).toLocaleString(locale), protected: (sharedHub?.selfUndercutPrevented ?? 0).toLocaleString(locale) })}
          </span>
        </div>
      </div>

      <div className="panel__head">
        <div style={{ display: 'flex', gap: 6 }}>
          <button className={`btn btn--sm ${view === 'swaps' ? 'btn--primary' : ''}`} onClick={() => setView('swaps')}>
            {t('content.synergy.swaps', { count: report.swaps.length })}
          </button>
          <button className={`btn btn--sm ${view === 'needs' ? 'btn--primary' : ''}`} onClick={() => setView('needs')}>
            {t('content.synergy.needs', { count: report.needs.length })}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {(['ALL', 'M', 'L', 'E', 'R', 'U', 'C'] as RarityFilter[]).map((r) => (
            <button key={r} className={`btn btn--sm ${rarity === r ? 'btn--primary' : ''}`} onClick={() => setRarity(r)}>
              {r === 'ALL' ? t('content.synergy.all') : r}
            </button>
          ))}
        </div>
      </div>

      {report.syncedAccountsCount < 2 ? (
        <div style={{ color: 'var(--muted)', fontSize: 12 }}>
          {t('content.synergy.sync')}
        </div>
      ) : view === 'swaps' ? (
        filteredSwaps.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: 12 }}>
            {t('content.synergy.noSwaps')}
          </div>
        ) : (
          <div className="swap-list">
            {filteredSwaps.map((s, idx) => (
              <div key={`${s.accountAId}-${s.cardFromA.characterId}-${s.accountBId}-${s.cardFromB.characterId}-${idx}`} className="swap-row">
                <div className="swap-side">
                  <span className={`tag tag--${s.rarity}`}>{s.rarity}</span>
                  <span>
                    <b>{s.accountAName}</b> {t('content.synergy.gives')} <b>{s.cardFromA.name}</b>
                    {s.cardFromA.medianPrice > 0 ? ` (${s.cardFromA.medianPrice.toLocaleString(locale)} ◆)` : ''}
                  </span>
                </div>
                <span className="swap-arrow">⇄</span>
                <div className="swap-side">
                  <span>
                    <b>{s.accountBName}</b> {t('content.synergy.gives')} <b>{s.cardFromB.name}</b>
                    {s.cardFromB.medianPrice > 0 ? ` (${s.cardFromB.medianPrice.toLocaleString(locale)} ◆)` : ''}
                  </span>
                </div>
                <div className="swap-actions">
                  <button className="btn btn--sm" onClick={() => onOpenTrades(s.accountAId)} title={t('content.synergy.openTrades', { name: s.accountAName })}>
                    <ExternalLink size={11} /> {s.accountAName}
                  </button>
                  <button className="btn btn--sm" onClick={() => onOpenTrades(s.accountBId)} title={t('content.synergy.openTrades', { name: s.accountBName })}>
                    <ExternalLink size={11} /> {s.accountBName}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredNeeds.length === 0 ? (
        <div style={{ color: 'var(--muted)', fontSize: 12 }}>{t('content.synergy.noNeeds')}</div>
      ) : (
        <div className="swap-list">
          {filteredNeeds.map((n, idx) => (
            <div key={`${n.fromAccountId}-${n.toAccountId}-${n.card.characterId}-${idx}`} className="swap-row">
              <div className="swap-side">
                <span className={`tag tag--${n.card.rarity}`}>{n.card.rarity}</span>
                <span>
                  <b>{n.fromAccountName}</b> {t('content.synergy.has')} <b>{n.card.name}</b> {t('content.synergy.available', { count: n.card.spare })}
                  {n.card.medianPrice > 0 ? ` · ${n.card.medianPrice.toLocaleString(locale)} ◆` : ''}) → {t('content.synergy.neededBy')} <b>{n.toAccountName}</b>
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
