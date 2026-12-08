import React, { useEffect, useMemo, useState } from 'react';
import { Layers, RefreshCw, Search } from 'lucide-react';
import type { AccountSnapshot, AutoTradeConfig, AutoTradeStatus, CatalogCard, CatalogPayload } from '../shared/types';
import { buildMultiAccountCollections } from './collections-aggregator';
import { CollectionDetailPane } from './CollectionDetailPane';
import { AutoTradeBar } from './AutoTradeBar';
import type { InspectableCard } from './CardFoilModal';

interface CollectionsPanelProps {
  accounts: AccountSnapshot[];
  selectedAccountId: string | null;
  autoTradeConfig?: AutoTradeConfig;
  autoTradeStatus?: AutoTradeStatus;
  onLoadCatalog: () => Promise<CatalogPayload>;
  onUpdateAutoTrade: (patch: Partial<AutoTradeConfig>) => void;
  onRunAutoTrades: () => void;
  onInspectCard?: (card: InspectableCard) => void;
}

type StatusFilter = 'all' | 'complete' | 'near' | 'incomplete';
type SortMode = 'pct' | 'near' | 'name';
type CardFilter = 'all' | 'owned' | 'missing';

/** Quiet, scannable collection explorer across single or multiple Kyara accounts. */
export const CollectionsPanel: React.FC<CollectionsPanelProps> = ({
  accounts,
  selectedAccountId,
  autoTradeConfig,
  autoTradeStatus,
  onLoadCatalog,
  onUpdateAutoTrade,
  onRunAutoTrades,
  onInspectCard
}) => {
  const [catalog, setCatalog] = useState<CatalogCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [includedIds, setIncludedIds] = useState<string[]>(() => accounts.map((a) => a.account.id));
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('near');
  const [selectedSeries, setSelectedSeries] = useState<string | null>(null);
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [showLimit, setShowLimit] = useState(80);

  const syncedAccountsKey = accounts.map((a) => `${a.account.id}:${a.ownedIds?.length ?? 0}`).join(',');

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const payload = await onLoadCatalog();
      setCatalog(Array.isArray(payload?.items) ? payload.items : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, [syncedAccountsKey]);

  useEffect(() => {
    setIncludedIds((prev) => {
      const existing = new Set(prev);
      const valid = accounts.map((a) => a.account.id).filter((id) => existing.has(id));
      const newOnes = accounts.map((a) => a.account.id).filter((id) => !existing.has(id));
      const merged = [...valid, ...newOnes];
      return merged.length > 0 ? merged : accounts.map((a) => a.account.id);
    });
  }, [accounts.length]);

  const primaryAccountId = selectedAccountId || accounts[0]?.account.id || null;
  const isMultiAccount = accounts.length >= 2;

  const report = useMemo(
    () => buildMultiAccountCollections(catalog, accounts, includedIds, primaryAccountId),
    [catalog, accounts, includedIds, primaryAccountId]
  );

  const filteredCollections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = report.collections.filter((col) => {
      if (statusFilter === 'complete' && !col.isComplete) return false;
      if (statusFilter === 'near' && (col.isComplete || col.completionPct < 80)) return false;
      if (statusFilter === 'incomplete' && col.isComplete) return false;
      if (!q) return true;
      if (col.series.toLowerCase().includes(q)) return true;
      return col.cards.some((c) => c.name.toLowerCase().includes(q));
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'name') return a.series.localeCompare(b.series, 'fr');
      if (sortMode === 'near') {
        if (a.isComplete !== b.isComplete) return b.isComplete ? 1 : -1;
        return b.completionPct - a.completionPct || (a.total - a.combinedOwned) - (b.total - a.combinedOwned);
      }
      if (a.isComplete !== b.isComplete) return a.isComplete ? -1 : 1;
      return b.completionPct - a.completionPct || b.total - a.total;
    });
  }, [report.collections, search, statusFilter, sortMode]);

  const activeCollection = useMemo(() => {
    if (filteredCollections.length === 0) return null;
    if (selectedSeries) {
      const found = filteredCollections.find((c) => c.series === selectedSeries);
      if (found) return found;
    }
    return filteredCollections[0];
  }, [filteredCollections, selectedSeries]);

  const toggleAccount = (id: string) => {
    setIncludedIds((prev) => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      return [...prev, id];
    });
  };

  if (loading && catalog.length === 0) {
    return <section className="panel" style={{ marginTop: 14 }}><div style={{ color: 'var(--mut)' }}>Chargement du catalogue Kyara…</div></section>;
  }

  if (catalog.length === 0) {
    return (
      <section className="panel" style={{ marginTop: 14 }}>
        <div className="panel__head">
          <h2 className="panel__title"><Layers size={15} aria-hidden="true" /> Collections</h2>
          <button type="button" className="btn btn--sm" onClick={() => void loadCatalog()}>
            <RefreshCw size={12} aria-hidden="true" /> Réessayer
          </button>
        </div>
        <p style={{ margin: 0, color: 'var(--mut)', fontSize: 12.5 }}>Synchronise ton compte Kyara pour charger le catalogue des collections.</p>
      </section>
    );
  }

  const primaryName = accounts.find((a) => a.account.id === primaryAccountId)?.account.name || 'Compte principal';

  return (
    <div className="collections-fullheight">
      <div className="collections-summary-strip">
        <button
          type="button"
          className={`summary-link-btn ${statusFilter === 'complete' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'complete'}
          onClick={() => setStatusFilter((s) => (s === 'complete' ? 'all' : 'complete'))}
        >
          Complètes : <b>{report.summary.completedSeriesCount}/{report.summary.totalSeries}</b>
        </button>
        <button
          type="button"
          className={`summary-link-btn ${statusFilter === 'near' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'near'}
          onClick={() => setStatusFilter((s) => (s === 'near' ? 'all' : 'near'))}
        >
          Presque finies (≥ 80 %) : <b>{report.summary.nearCompleteSeriesCount}</b>
        </button>
        <span>
          Cartes : <b className="mono-num" style={{ color: 'var(--fg)' }}>{report.summary.combinedUniqueCards.toLocaleString('fr-FR')}/{report.summary.totalCards.toLocaleString('fr-FR')}</b>
        </span>
        {isMultiAccount && (
          <span>
            Apport autres comptes : <b className="mono-num" style={{ color: '#d0bfff' }}>+{report.summary.bonusFromOtherAccounts}</b>
          </span>
        )}
      </div>

      <section className="panel collections-panel-main">
        {isMultiAccount && (
          <AutoTradeBar
            accounts={accounts}
            config={autoTradeConfig}
            status={autoTradeStatus}
            onUpdateConfig={onUpdateAutoTrade}
            onRunNow={onRunAutoTrades}
          />
        )}

        <div className="panel__head">
          <h2 className="panel__title">
            {isMultiAccount ? 'Collections (tous comptes)' : 'Ma collection par série'}
          </h2>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => void loadCatalog()}>
            <RefreshCw size={12} aria-hidden="true" /> Actualiser
          </button>
        </div>

        <div className="collections-toolbar">
          {isMultiAccount && (
            <div className="collections-accounts-bar">
              <span style={{ fontSize: 11, color: 'var(--mut)', fontWeight: 600 }}>Comptes :</span>
              {accounts.map((snap) => {
                const active = includedIds.includes(snap.account.id);
                return (
                  <button
                    key={snap.account.id}
                    type="button"
                    aria-pressed={active}
                    className={`pill ${active ? 'pill--ok' : ''}`}
                    onClick={() => toggleAccount(snap.account.id)}
                  >
                    {snap.account.name} ({snap.ownedIds?.length ?? 0})
                  </button>
                );
              })}
            </div>
          )}

          <div className="collections-filters-row">
            <div className="collections-search-wrap">
              <Search size={13} color="var(--mut)" aria-hidden="true" />
              <input
                className="collections-search"
                placeholder="Rechercher une série ou une carte…"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setShowLimit(80); }}
              />
            </div>

            <div className="segmented-control">
              {(
                [
                  ['all', 'Toutes'],
                  ['complete', 'Complètes'],
                  ['near', '≥ 80 %'],
                  ['incomplete', 'En cours']
                ] as Array<[StatusFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={statusFilter === key}
                  className={`seg-btn ${statusFilter === key ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              className="cockpit-drawer__select"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Trier les collections"
            >
              <option value="near">Presque finies d'abord</option>
              <option value="pct">Complètes puis %</option>
              <option value="name">Nom A → Z</option>
            </select>
          </div>

          {isMultiAccount && (
            <div className="collections-legend">
              <span><i className="legend-dot legend-dot--primary" />{primaryName}</span>
              <span><i className="legend-dot legend-dot--other" />Autres comptes</span>
            </div>
          )}
        </div>

        <div className="collections-layout">
          <div className="collections-list">
            {filteredCollections.length === 0 ? (
              <div style={{ color: 'var(--mut)', padding: 12, fontSize: 12 }}>Aucune collection trouvée.</div>
            ) : (
              <>
                {filteredCollections.slice(0, showLimit).map((col) => {
                  const isSel = activeCollection?.series === col.series;
                  const missing = col.total - col.combinedOwned;
                  const primaryPct = col.total > 0 ? Math.min(100, (col.primaryOwned / col.total) * 100) : 0;
                  const bonusPct = col.total > 0 ? Math.min(100 - primaryPct, (col.addedByOtherAccounts / col.total) * 100) : 0;
                  return (
                    <button
                      key={col.series}
                      type="button"
                      className={`collection-row ${isSel ? 'is-selected' : ''} ${col.isComplete ? 'is-complete' : ''}`}
                      onClick={() => setSelectedSeries(col.series)}
                    >
                      <div className="collection-row__top">
                        <span className="collection-row__name">{col.series}</span>
                        <div className="collection-row__badges">
                          {!col.isComplete && missing > 0 && missing <= 3 && (
                            <span className="collection-row__missing-chip">-{missing}</span>
                          )}
                          <span className="collection-row__badge">{col.isComplete ? '100 %' : `${col.completionPct}%`}</span>
                        </div>
                      </div>
                      <div
                        className="collection-bar"
                        role="progressbar"
                        aria-label={`Complétion ${col.series}`}
                        aria-valuenow={col.completionPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div className="collection-bar__primary" style={{ width: `${primaryPct}%` }} />
                        <div className="collection-bar__bonus" style={{ width: `${bonusPct}%` }} />
                      </div>
                      <div className="collection-row__meta">
                        <span>{col.combinedOwned} / {col.total}</span>
                        {isMultiAccount && col.addedByOtherAccounts > 0 && (
                          <span style={{ color: '#d0bfff' }}>+{col.addedByOtherAccounts} autres comptes</span>
                        )}
                      </div>
                    </button>
                  );
                })}
                {filteredCollections.length > showLimit && (
                  <button type="button" className="btn btn--sm" onClick={() => setShowLimit((n) => n + 80)}>
                    Voir plus ({filteredCollections.length - showLimit})
                  </button>
                )}
              </>
            )}
          </div>

          <CollectionDetailPane
            collection={activeCollection}
            primaryAccountId={primaryAccountId}
            isMultiAccount={isMultiAccount}
            cardFilter={cardFilter}
            onChangeCardFilter={setCardFilter}
            onInspectCard={onInspectCard}
          />
        </div>
      </section>
    </div>
  );
};
