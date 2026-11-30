import React, { useState } from 'react';
import { ArrowLeftRight, Play, SlidersHorizontal } from 'lucide-react';
import type { AutoTradeConfig, AutoTradeStatus } from '../shared/types';

interface AutoTradeBarProps {
  config?: AutoTradeConfig;
  status?: AutoTradeStatus;
  onUpdateConfig: (patch: Partial<AutoTradeConfig>) => void;
  onRunNow: () => void;
}

const ALL_RARITIES = ['C', 'U', 'R', 'E', 'L', 'M'] as const;

/** Calm, flat native strip inside Collections allowing 1-click ON/OFF automated cross-account trades. */
export const AutoTradeBar: React.FC<AutoTradeBarProps> = ({
  config,
  status,
  onUpdateConfig,
  onRunNow
}) => {
  const [showOpts, setShowOpts] = useState(false);

  const enabled = Boolean(config?.enabled);
  const allowGifts = config?.allowGifts ?? true;
  const rarities = config?.rarities?.length ? config.rarities : [...ALL_RARITIES];
  const safeLimit = config?.safeGiftLimit48h ?? status?.quotaLimit48h ?? 2800;
  const used48h = status?.quotaUsed48h ?? 0;
  const quotaPct = safeLimit > 0 ? Math.min(100, Math.round((used48h / safeLimit) * 100)) : 0;

  const swapsCount = status?.pendingSwaps ?? 0;
  const giftsCount = status?.pendingGifts ?? 0;
  const running = Boolean(status?.running);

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
            <span className="mono-num">Quota 48h : {used48h.toLocaleString('fr-FR')} / {safeLimit.toLocaleString('fr-FR')} ◆</span>
            <div className="autotrade-quota__bar">
              <div className="autotrade-quota__fill" style={{ width: `${quotaPct}%` }} />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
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

      {showOpts && (
        <div className="autotrade-opts">
          <label className="autotrade-check">
            <input
              type="checkbox"
              checked={allowGifts}
              onChange={(e) => onUpdateConfig({ allowGifts: e.target.checked })}
            />
            <span>Autoriser les dons ciblés (contre-offre obligatoire 1 ◆)</span>
          </label>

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
