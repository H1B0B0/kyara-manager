import React from 'react';
import { RARITIES, RARITY_LABELS } from '../../../lib/analytics/constants';
import type { Rarity } from '../../../types/kyara';
import type { KyaraSettings } from '../../../types/settings';

const RECYCLE_RARITIES = RARITIES.slice(0, 4) as Rarity[];
const THRESHOLD_PLACEHOLDERS: Partial<Record<Rarity, string>> = {
  C: '3',
  U: '3',
  R: '5',
  E: '—'
};

export interface AutoRecycleSettingsSectionProps {
  form: KyaraSettings;
  onChange: <K extends keyof KyaraSettings>(key: K, value: KyaraSettings[K]) => void;
}

export const AutoRecycleSettingsSection: React.FC<AutoRecycleSettingsSectionProps> = ({ form, onChange }) => {
  const recycleList = form.autoRecycleRarities || ['C', 'U', 'R'];
  const thresholds = form.autoRecycleMaxNetByRarity || {};

  const handleThresholdChange = (rarity: Rarity, rawValue: string) => {
    const next: Partial<Record<Rarity, number>> = { ...thresholds };
    if (rawValue === '') {
      delete next[rarity];
    } else {
      const parsed = Math.round(Number(rawValue));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        delete next[rarity];
      } else {
        next[rarity] = Math.max(1, Math.min(5000, parsed));
      }
    }
    onChange('autoRecycleMaxNetByRarity', next);
  };

  return (
    <div className="card card--compact">
      <h3 className="card__title">Smart Auto-Recycle</h3>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
        <div className="rarity-checks">
          <span className="rarity-checks__label">Raretés auto-recyclées :</span>
          {RECYCLE_RARITIES.map((r) => {
            const checked = recycleList.includes(r);
            return (
              <label key={r} className="chip-check" title={`Autoriser l'auto-recyclage pour [${r}] ${RARITY_LABELS[r] || r}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...new Set([...recycleList, r])]
                      : recycleList.filter((x) => x !== r);
                    onChange('autoRecycleRarities', next);
                  }}
                />
                <span>{r}</span>
              </label>
            );
          })}
        </div>

        <div className="form-group">
          <span className="form-label">Seuil de recyclage auto (gain net de vente ≤ ◆)</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px', marginTop: '4px' }}>
            {RECYCLE_RARITIES.map((r) => {
              const enabled = recycleList.includes(r);
              const val = thresholds[r];
              return (
                <div
                  key={r}
                  className="form-group"
                  style={{ opacity: enabled ? 1 : 0.5 }}
                  title={
                    enabled
                      ? `Recycler les [${r}] dont le gain net de vente est ≤ au seuil`
                      : `Cochez [${r}] dans les raretés auto-recyclées pour activer ce seuil`
                  }
                >
                  <label htmlFor={`km-set-recycle-net-${r}`} className="form-label" style={{ fontSize: '11px' }}>
                    {r} (◆ net)
                  </label>
                  <input
                    id={`km-set-recycle-net-${r}`}
                    type="number"
                    min={0}
                    max={5000}
                    disabled={!enabled}
                    placeholder={THRESHOLD_PLACEHOLDERS[r] || '0'}
                    value={val && val > 0 ? val : ''}
                    onChange={(e) => handleThresholdChange(r, e.target.value)}
                    className="input input--num"
                    style={{ width: '100%' }}
                  />
                </div>
              );
            })}
          </div>
          <p className="form-hint" style={{ marginTop: '4px' }}>
            Recycle immédiatement les doublons dont le gain net de vente est ≤ au seuil (indépendant du mode de vente et des
            créneaux). Vide ou 0 = désactivé · ex. R ≤ 5 ◆ recycle les R ≤ 7 ◆ et vend dès 8 ◆.
          </p>
        </div>

        <div className="field-row">
          <label htmlFor="km-set-keep-copies" className="form-label">Exemplaires gardés avant vente/recyclage</label>
          <input
            id="km-set-keep-copies"
            type="number"
            min={1}
            max={10}
            value={form.autoRecycleKeepCopies ?? 1}
            onChange={(e) => onChange('autoRecycleKeepCopies', Number(e.target.value))}
            className="input input--num"
          />
        </div>
      </div>
    </div>
  );
};
