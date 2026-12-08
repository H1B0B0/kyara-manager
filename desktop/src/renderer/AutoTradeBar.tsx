import React, { useState } from 'react';
import { ArrowLeftRight, History, Play, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { AccountSnapshot, AutoTradeConfig, AutoTradeStatus } from '../shared/types';

interface AutoTradeBarProps {
  accounts?: AccountSnapshot[];
  config?: AutoTradeConfig;
  status?: AutoTradeStatus;
  onUpdateConfig: (patch: Partial<AutoTradeConfig>) => void;
  onRunNow: () => void;
}

const ALL_RARITIES = ['C', 'U', 'R', 'E', 'L', 'M'] as const;

function formatTime(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Transparent native strip inside Collections allowing 1-click ON/OFF automated cross-account trades & full transfer ledger. */
export const AutoTradeBar: React.FC<AutoTradeBarProps> = ({
  accounts = [],
  config,
  status,
  onUpdateConfig,
  onRunNow
}) => {
  const [showOpts, setShowOpts] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const enabled = Boolean(config?.enabled);
  const allowGifts = config?.allowGifts ?? true;
  const protectSister = config?.protectSisterDuplicates ?? true;
  const priorityAccountId = config?.priorityAccountId || '';
  const rarities = config?.rarities?.length ? config.rarities : [...ALL_RARITIES];
  const safeLimit = config?.safeGiftLimit48h ?? status?.quotaLimit48h ?? 2800;
  const used48h = status?.quotaUsed48h ?? 0;
  const quotaPct = safeLimit > 0 ? Math.min(100, Math.round((used48h / safeLimit) * 100)) : 0;

  const swapsCount = status?.pendingSwaps ?? 0;
  const giftsCount = status?.pendingGifts ?? 0;
  const running = Boolean(status?.running);
  const cardsTransferred = status?.cardsTransferredTotal ?? 0;
  const cards24h = status?.cardsTransferred24h ?? 0;
  const valueTotal = status?.valueExchangedTotal ?? 0;
  const protectedCount = status?.protectedDuplicateCount ?? 0;
  const nextFreeLabel = formatTime(status?.nextQuotaFreeAt);
  const history = status?.recentHistory ?? [];
  const raritySummary = Object.entries(status?.rarityCounts || {}).filter(([, count]) => count > 0);

  const toggleRarity = (r: string) => {
    const has = rarities.includes(r);
    const next = has ? rarities.filter((x) => x !== r) : [...rarities, r];
    if (next.length === 0) return;
    onUpdateConfig({ rarities: next });
  };

  return (
    <div className="autotrade-strip" aria-label="Échanges automatiques inter-comptes">
      <div className="autotrade-strip__top">
        <div className="autotrade-strip__left">
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            className={`master-switch ${enabled ? 'is-on' : ''}`}
            onClick={() => onUpdateConfig({ enabled: !enabled })}
          >
            <span className="master-switch__track" aria-hidden="true">
              <span className="master-switch__thumb" />
            </span>
            <span>Échanges auto : {enabled ? 'Actif' : 'Désactivé'}</span>
          </button>

          <span className="autotrade-meta mono-num">
            <ArrowLeftRight size={12} aria-hidden="true" />
            {swapsCount} 1-pour-1 · {giftsCount} don(s) (1 ◆)
          </span>

          <div className="autotrade-quota" title="Limite de dons Kyara sur 48h glissantes (max 3 000 ◆)">
            <span className="mono-num">
              Quota 48h : {used48h.toLocaleString('fr-FR')} / {safeLimit.toLocaleString('fr-FR')} ◆
              {nextFreeLabel ? ` (libération ${nextFreeLabel})` : ''}
            </span>
            <div className="autotrade-quota__bar">
              <div className="autotrade-quota__fill" style={{ width: `${quotaPct}%` }} />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn--sm ${showHistory ? 'btn--primary' : 'btn--ghost'}`}
            aria-expanded={showHistory}
            onClick={() => setShowHistory((v) => !v)}
          >
            <History size={12} aria-hidden="true" /> Historique ({history.length})
          </button>
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            aria-expanded={showOpts}
            onClick={() => setShowOpts((v) => !v)}
          >
            <SlidersHorizontal size={12} aria-hidden="true" /> Options
          </button>
          <button
            type="button"
            className="btn btn--sm btn--primary"
            disabled={running}
            onClick={onRunNow}
          >
            <Play size={11} aria-hidden="true" /> {running ? 'En cours…' : 'Exécuter'}
          </button>
        </div>
      </div>

      <div className="autotrade-kpi-row">
        <span className="autotrade-kpi mono-num">
          <b>{cardsTransferred}</b> carte(s) transférée(s)
          {cards24h > 0 && <small> · +{cards24h} / 24h</small>}
        </span>
        <span className="autotrade-kpi mono-num">
          Valeur : <b style={{ color: 'var(--gold)' }}>{valueTotal.toLocaleString('fr-FR')} ◆</b>
        </span>
        <span className="autotrade-kpi mono-num" title="Doublons réservés contre la vente et le recyclage tant qu'un autre compte n'a pas la carte">
          <ShieldCheck size={12} color={protectSister ? 'var(--ok)' : 'var(--dim)'} aria-hidden="true" />
          Bouclier : <b>{protectSister ? `${protectedCount} protégée(s)` : 'OFF'}</b>
        </span>
        {raritySummary.length > 0 && (
          <span className="autotrade-kpi mono-num">
            {raritySummary.map(([r, count]) => `${count}${r}`).join(' · ')}
          </span>
        )}
      </div>

      {status?.lastMessage && (
        <div className="autotrade-status-line">
          <span>{status.lastMessage}</span>
          {(status.deferredByQuota ?? 0) > 0 && (
            <span style={{ color: 'var(--warn)' }}>
              {status.deferredByQuota} en attente (plafond 48h)
            </span>
          )}
        </div>
      )}

      {showHistory && (
        <div className="autotrade-history">
          {history.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--mut)', padding: '4px 0' }}>
              Aucun transfert enregistré pour l’instant.
            </div>
          ) : (
            history.slice(0, 30).map((item) => (
              <div key={item.id} className="autotrade-history__row">
                <span className={`tag tag--${item.cardRarity}`}>{item.cardRarity}</span>
                <span className="autotrade-history__cards">
                  {item.kind === 'swap' ? (
                    <>
                      <b>{item.cardName}</b> ⇄ <b>{item.receivedCardName}</b>
                    </>
                  ) : (
                    <b>{item.cardName}</b>
                  )}
                </span>
                <span className="autotrade-history__route">
                  {item.fromAccountName} {item.kind === 'swap' ? '⇄' : '→'} {item.toAccountName}
                </span>
                <span className="pill" style={{ fontSize: 10 }}>
                  {item.kind === 'swap' ? '1-pour-1' : `Don ${item.counterChakra} ◆`}
                </span>
                <span className="mono-num" style={{ color: 'var(--gold)', fontSize: 11 }}>
                  {item.estimatedValue} ◆
                </span>
                <span className="mono-num" style={{ color: 'var(--mut)', fontSize: 10.5 }}>
                  {formatDateTime(item.ts)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {showOpts && (
        <div className="autotrade-opts">
          <label className="autotrade-check">
            <input
              type="checkbox"
              checked={allowGifts}
              onChange={(e) => onUpdateConfig({ allowGifts: e.target.checked })}
            />
            <span>Autoriser les dons ciblés (contre-offre 1 ◆)</span>
          </label>

          <label className="autotrade-check">
            <input
              type="checkbox"
              checked={protectSister}
              onChange={(e) => onUpdateConfig({ protectSisterDuplicates: e.target.checked })}
            />
            <span>Bouclier doublons (anti-vente / anti-recyclage)</span>
          </label>

          {accounts.length >= 2 && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--mut)' }}>
              <span>Mode :</span>
              <select
                className="cockpit-drawer__select"
                value={priorityAccountId}
                onChange={(e) => onUpdateConfig({ priorityAccountId: e.target.value || null })}
              >
                <option value="">Parallèle (équilibré)</option>
                {accounts.map((a) => (
                  <option key={a.account.id} value={a.account.id}>
                    Priorité : {a.account.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--mut)' }}>Raretés :</span>
            <div className="segmented-control">
              {ALL_RARITIES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={rarities.includes(r)}
                  className={`seg-btn ${rarities.includes(r) ? 'is-active' : ''}`}
                  onClick={() => toggleRarity(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--mut)' }}>
            <span>Plafond 48h :</span>
            <input
              type="number"
              min={100}
              max={3000}
              step={100}
              className="cockpit-drawer__select mono-num"
              style={{ width: 82 }}
              value={safeLimit}
              onChange={(e) => onUpdateConfig({ safeGiftLimit48h: Number(e.target.value) || 2800 })}
            />
            <span>◆</span>
          </label>
        </div>
      )}
    </div>
  );
};
