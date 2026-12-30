import React, { useMemo, useRef, useState } from 'react';
import { version as bundledVersion } from '../../../../manifest.json';
import type { MarketLimits, Rarity, WishlistItem } from '../../../types/kyara';
import type { KyaraSettings, Language, PricingStrategy, SellMode } from '../../../types/settings';
import { DEFAULT_SETTINGS, normalizeSettings } from '../../../types/settings';
import { getLanguage, t } from '../../../lib/i18n';
import { getHostedLanguage } from '../../hooks/useSettings';
import { RARITIES } from '../../../lib/analytics/constants';
import { readMarketLimits, resolveListingLimit } from '../../../lib/analytics/limits';
import { SettingsSystemSection } from '../settings/SettingsSystemSection';
import { AutoRecycleSettingsSection } from '../settings/AutoRecycleSettingsSection';

export interface SettingsTabProps {
  settings: KyaraSettings;
  marketLimits?: MarketLimits;
  onUpdateSettings: (partial: Partial<KyaraSettings>) => Promise<void>;
  onToast: (msg: string) => void;
  onOpenReleaseNotes?: () => void;
}

export interface KyaraConfigBackup {
  version: string;
  exportedAt: string;
  settings: KyaraSettings;
  wishlist?: WishlistItem[];
  pinnedCards?: number[];
}

type SettingsFilter = 'all' | 'general' | 'sell' | 'market' | 'system';

export function buildSettingsBackup(
  settings: KyaraSettings,
  wishlist: WishlistItem[] = [],
  pinnedCards: number[] = []
): KyaraConfigBackup {
  return {
    version: chrome.runtime?.getManifest?.()?.version || bundledVersion,
    exportedAt: new Date().toISOString(),
    settings: normalizeSettings(settings),
    wishlist,
    pinnedCards
  };
}

export function parseSettingsBackup(raw: unknown): {
  settings: KyaraSettings;
  wishlist?: WishlistItem[];
  pinnedCards?: number[];
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(t('shellBackupInvalidObject'));
  }
  const obj = raw as Record<string, unknown>;
  if (!obj.settings || typeof obj.settings !== 'object' || Array.isArray(obj.settings)) {
    throw new Error(t('shellBackupMissingSettings'));
  }
  const settings = normalizeSettings(obj.settings as Partial<KyaraSettings>);
  const wishlist = Array.isArray(obj.wishlist)
    ? obj.wishlist.filter(
        (item): item is WishlistItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as any).characterId === 'number' &&
          Number.isFinite((item as any).characterId) &&
          typeof (item as any).name === 'string'
      )
    : undefined;
  const pinnedCards = Array.isArray(obj.pinnedCards)
    ? Array.from(new Set(obj.pinnedCards.map(Number).filter((id) => Number.isFinite(id) && id > 0)))
    : undefined;
  return { settings, wishlist, pinnedCards };
}

const BoltIcon: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: 'var(--acc)', marginRight: '6px' }}>
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);

export const SettingsTab: React.FC<SettingsTabProps> = ({ settings, marketLimits, onUpdateSettings, onToast, onOpenReleaseNotes }) => {
  const [form, setForm] = useState<KyaraSettings>(settings);
  const maxListings = readMarketLimits(marketLimits)?.listings ?? 10;
  const [sectionFilter, setSectionFilter] = useState<SettingsFilter>('all');
  const [dirtyCount, setDirtyCount] = useState(0);
  const edits = useRef<Partial<KyaraSettings>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    edits.current = {};
    setDirtyCount(0);
    setForm(settings);
  }, [settings]);

  const handleChange = <K extends keyof KyaraSettings>(key: K, value: KyaraSettings[K]) => {
    edits.current[key] = value;
    setDirtyCount(Object.keys(edits.current).length);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    try {
      await onUpdateSettings(edits.current);
      edits.current = {};
      setDirtyCount(0);
      onToast(t('toastSettingsSaved'));
    } catch (err: any) { onToast(err.message); }
  };

  const handleDiscardEdits = () => {
    edits.current = {};
    setDirtyCount(0);
    setForm(settings);
  };

  const handleResetDefaults = async () => {
    setForm(DEFAULT_SETTINGS);
    edits.current = {};
    setDirtyCount(0);
    try {
      await onUpdateSettings(DEFAULT_SETTINGS);
      onToast(t('toastSettingsReset'));
    } catch (err: any) { onToast(err.message); }
  };

  const handleExportBackup = async () => {
    try {
      const stored = (await chrome.storage?.local?.get?.(['kmWishlist', 'kmPinnedCards'])) || {};
      const wishlist = Array.isArray(stored.kmWishlist) ? stored.kmWishlist : [];
      const pinnedCards = Array.isArray(stored.kmPinnedCards) ? stored.kmPinnedCards : [];
      const backup = buildSettingsBackup(form, wishlist, pinnedCards);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kyara-manager-backup.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onToast(t('shellBackupExported'));
    } catch (err: any) {
      onToast(err?.message || t('shellBackupExportFailed'));
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const restored = parseSettingsBackup(parsed);
      setForm(restored.settings);
      edits.current = {};
      setDirtyCount(0);
      await onUpdateSettings(restored.settings);
      const storagePatch: Record<string, unknown> = {};
      if (restored.wishlist !== undefined) storagePatch.kmWishlist = restored.wishlist;
      if (restored.pinnedCards !== undefined) storagePatch.kmPinnedCards = restored.pinnedCards;
      if (Object.keys(storagePatch).length > 0 && chrome.storage?.local?.set) {
        await chrome.storage.local.set(storagePatch);
      }
      onToast(t('shellBackupImported'));
    } catch (err: any) {
      onToast(err?.message || t('shellBackupInvalidJson'));
    }
  };

  const isVisible = useMemo(
    () => (group: Exclude<SettingsFilter, 'all'>) => sectionFilter === 'all' || sectionFilter === group,
    [sectionFilter]
  );

  const filterOptions: Array<{ key: SettingsFilter; label: string }> = [
    { key: 'all', label: t('shellFilterAll') },
    { key: 'general', label: t('shellFilterGeneral') },
    { key: 'sell', label: t('shellFilterSell') },
    { key: 'market', label: t('shellFilterMarket') },
    { key: 'system', label: t('shellFilterSystem') }
  ];

  return (
    <section className="tab-panel is-active">
      <div className="v3-settings-head">
        <h2 className="v3-settings-title">{t('shellSettingsTitle')}</h2>
      </div>

      {/* Zero horizontal scroll section filter pills */}
      <div className="capsule-pills" style={{ marginBottom: '10px' }} role="group" aria-label={t('shellSettingsTitle')}>
        {filterOptions.map((opt) => (
          <button
            key={opt.key}
            type="button"
            className={`capsule-pill ${sectionFilter === opt.key ? 'is-active' : ''}`}
            onClick={() => setSectionFilter(opt.key)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSave} className="settings-form">
        {!getHostedLanguage() && (
          <div className="card card--compact" hidden={!isVisible('general')}>
            <div className="form-group">
              <label htmlFor="km-set-language" className="form-label">{t('optLangTitle')}</label>
              <p className="form-hint">{t('optLangDesc')}</p>
              <select
                id="km-set-language"
                value={form.language}
                onChange={(e) => handleChange('language', e.target.value as Language)}
                className="select"
              >
                <option value="auto">{t('shellAutoLanguage')}</option>
                <option value="fr">FR — Français</option>
                <option value="en">EN — English</option>
                <option value="es">ES — Español</option>
              </select>
            </div>
          </div>
        )}

        {/* Pricing Strategy */}
        <div className="card card--compact" hidden={!isVisible('sell')}>
          <h3 className="card__title">{t('shellPricingTitle')}</h3>

          <div className="form-group" style={{ marginTop: '8px' }}>
            <label className="form-label">{t('shellPricingStrategy')}</label>
            <select
              value={form.autoSellStrategy}
              onChange={(e) => handleChange('autoSellStrategy', e.target.value as PricingStrategy)}
              className="select"
            >
              <option value="recent20_median">{t('shellRecent20Median')}</option>
              <option value="recent20_avg">{t('shellRecent20Average')}</option>
              <option value="flash">{t('shellFlashSale')}</option>
              <option value="quick">{t('shellQuickSale')}</option>
              <option value="balanced">{t('shellBalancedSale')}</option>
              <option value="max">{t('shellMaxSale')}</option>
            </select>
          </div>

          <label className="check-row check-row--switch" style={{ marginTop: '8px' }}>
            <input
              type="checkbox"
              role="switch"
              className="switch switch--sm"
              checked={form.autoSellCrashProtection}
              onChange={(e) => handleChange('autoSellCrashProtection', e.target.checked)}
            />
            <span>{t('shellCrashProtection')}</span>
          </label>

          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label htmlFor="km-set-max-listings" className="form-label">{t('shellMaxListings')}</label>
              <input
                id="km-set-max-listings"
                type="number"
                min={maxListings ? 1 : 0}
                max={maxListings}
                disabled={maxListings === 0}
                value={resolveListingLimit(form, { marketLimits })}
                onChange={(e) => handleChange('autoSellMaxListings', Math.min(maxListings, Math.max(1, Math.floor(Number(e.target.value)))))}
                className="input input--num"
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label htmlFor="km-set-duration" className="form-label">{t('shellListingDuration')}</label>
              <select
                id="km-set-duration"
                value={form.autoSellDurationHours ?? 12}
                onChange={(e) => handleChange('autoSellDurationHours', Number(e.target.value) as 12 | 24 | 48)}
                className="select"
              >
                <option value={12}>{t('opt12h')}</option>
                <option value={24}>{t('opt24h')}</option>
                <option value={48}>{t('opt48h')}</option>
              </select>
            </div>
          </div>

          <div className="rarity-checks" style={{ marginTop: '8px' }}>
            <span className="rarity-checks__label">{t('shellSalesRarities')}</span>
            {(RARITIES as Rarity[]).map((r) => {
              const list = form.autoSellRarities || ['C', 'U', 'R', 'E'];
              const checked = r === 'L' ? Boolean(form.autoSellIncludeL) : r === 'M' ? Boolean(form.autoSellIncludeM) : list.includes(r);
              return (
                <label key={r} className="chip-check" title={t('shellAutoSellRarity', { rarity: r })}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked ? [...new Set([...list, r])] : list.filter((x) => x !== r);
                      handleChange('autoSellRarities', next);
                      if (r === 'L') handleChange('autoSellIncludeL', e.target.checked);
                      if (r === 'M') handleChange('autoSellIncludeM', e.target.checked);
                    }}
                  />
                  <span>{r}</span>
                </label>
              );
            })}
          </div>
          <p className="form-hint" style={{ marginTop: '4px' }}>{t('shellEpicTradingHint')}</p>
        </div>

        {/* Sell pace */}
        <div className="card card--compact" hidden={!isVisible('sell')}>
          <h3 className="card__title" style={{ display: 'flex', alignItems: 'center' }}>
            <BoltIcon /> {t('shellSellPace')}
          </h3>
          <p className="form-hint">{t('shellSellPaceHint')}</p>
          <div className="form-group" style={{ marginTop: '8px' }}>
            <label className="form-label">{t('shellSellPaceMode')}</label>
            <select
              value={form.autoSellMode}
              onChange={(e) => handleChange('autoSellMode', e.target.value as SellMode)}
              className="select"
            >
              <option value="adaptive">{t('shellModeAdaptive')}</option>
              <option value="fast">{t('shellModeFast')}</option>
              <option value="normal">{t('shellModeNormal')}</option>
              <option value="patient">{t('shellModePatient')}</option>
            </select>
          </div>
          {form.autoSellMode === 'adaptive' && (
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">{t('shellFastBelow')}</label>
                <input
                  type="number"
                  value={form.autoSellCheapBelow}
                  onChange={(e) => handleChange('autoSellCheapBelow', Number(e.target.value))}
                  min="2"
                  max="500"
                  className="input input--num"
                />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">{t('shellPatientAbove')}</label>
                <input
                  type="number"
                  value={form.autoSellPremiumAbove}
                  onChange={(e) => handleChange('autoSellPremiumAbove', Number(e.target.value))}
                  min="3"
                  max="5000"
                  className="input input--num"
                />
              </div>
            </div>
          )}
          {(form.autoSellMode === 'adaptive' || form.autoSellMode === 'patient') && (
            <div className="form-group" style={{ marginTop: '8px' }}>
              <label htmlFor="km-set-patient-rotation" className="form-label">{t('shellPatientRotation')}</label>
              <input
                id="km-set-patient-rotation"
                type="number"
                min={0}
                max={2880}
                value={form.autoSellPatientRotationMinutes}
                onChange={(e) => handleChange('autoSellPatientRotationMinutes', Number(e.target.value))}
                className="input input--num"
              />
              <p className="form-hint">{t('shellPatientRotationHint')}</p>
            </div>
          )}
          <label className="check-row check-row--switch" style={{ marginTop: '8px' }}>
            <input
              type="checkbox"
              role="switch"
              className="switch switch--sm"
              checked={form.autoSellRecycleExpired !== false}
              onChange={(e) => handleChange('autoSellRecycleExpired', e.target.checked)}
            />
            <span>{t('shellRecycleStale')}</span>
          </label>
        </div>

        {/* Turbo Liquidity */}
        <div className="card card--compact" hidden={!isVisible('sell')}>
          <h3 className="card__title" style={{ display: 'flex', alignItems: 'center' }}>
            <span className="kanji-box kanji-box--sm kanji-box--acc" style={{ marginRight: '6px' }} aria-hidden="true">速</span>
            {t('shellTurboTitle')}
          </h3>
          <p className="form-hint">{t('shellTurboHint')}</p>

          <label className="check-row check-row--switch" style={{ marginTop: '8px' }}>
            <input
              type="checkbox"
              role="switch"
              className="switch switch--sm"
              checked={form.autoSellTurboLiquidity}
              onChange={(e) => handleChange('autoSellTurboLiquidity', e.target.checked)}
            />
            <span>{t('shellTurboEnabled')}</span>
          </label>

          <div className="form-group" style={{ marginTop: '8px' }}>
            <label className="form-label">{t('shellTurboThreshold')}</label>
            <input
              type="number"
              value={form.autoSellTurboMaxNetProfit}
              onChange={(e) => handleChange('autoSellTurboMaxNetProfit', Number(e.target.value))}
              min="1"
              max="20"
              className="input input--num"
            />
          </div>
        </div>

        <div hidden={!isVisible('sell')}>
          <AutoRecycleSettingsSection form={form} onChange={handleChange} />
        </div>

        {/* Wishlist Auto-Buy & Market */}
        <div className="card card--compact" hidden={!isVisible('market')}>
          <h3 className="card__title">{t('shellMarketSettings')}</h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px' }}>
              <div className="form-group">
                <label htmlFor="km-set-reserve" className="form-label">{t('shellReserve')}</label>
                <input
                  id="km-set-reserve"
                  type="number"
                  min={0}
                  max={50000}
                  value={form.autoBuyMinChakraReserve ?? 200}
                  onChange={(e) => handleChange('autoBuyMinChakraReserve', Number(e.target.value))}
                  className="input input--num"
                  style={{ width: '100%' }}
                />
              </div>
              <div className="form-group">
                <label htmlFor="km-set-margin" className="form-label">{t('shellFlipMargin')}</label>
                <input
                  id="km-set-margin"
                  type="number"
                  min={5}
                  max={80}
                  value={form.autoMarketMinMarginPct ?? 15}
                  onChange={(e) => handleChange('autoMarketMinMarginPct', Number(e.target.value))}
                  className="input input--num"
                  style={{ width: '100%' }}
                />
              </div>
              <div className="form-group">
                <label htmlFor="km-set-profit" className="form-label">{t('shellMinimumProfit')}</label>
                <input
                  id="km-set-profit"
                  type="number"
                  min={1}
                  max={500}
                  value={form.autoMarketMinProfit ?? 5}
                  onChange={(e) => handleChange('autoMarketMinProfit', Number(e.target.value))}
                  className="input input--num"
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <label className="check-row check-row--switch">
              <input
                type="checkbox"
                role="switch"
                className="switch switch--sm"
                checked={form.wishlistAutoBuyEnabled}
                onChange={(e) => handleChange('wishlistAutoBuyEnabled', e.target.checked)}
              />
              <span>{t('shellWishlistAutoBuy')}</span>
            </label>

            <label className="check-row check-row--switch">
              <input
                type="checkbox"
                role="switch"
                className="switch switch--sm"
                checked={form.autoSellVelocityFirst}
                onChange={(e) => handleChange('autoSellVelocityFirst', e.target.checked)}
              />
              <span>{t('shellPrioritizeVelocity')}</span>
            </label>
          </div>
        </div>

        {/* Boosters */}
        <div className="card card--compact" hidden={!isVisible('general')}>
          <h3 className="card__title">{t('shellBoosterSettings')}</h3>
          <label
            className="check-row check-row--switch"
            style={{ marginTop: '8px' }}
            title={t('shellBonusPacksHint')}
          >
            <input
              type="checkbox"
              role="switch"
              className="switch switch--sm"
              checked={Boolean(form.autoOpenUseBonusPacks)}
              onChange={(e) => handleChange('autoOpenUseBonusPacks', e.target.checked)}
            />
            <span>{t('shellUseBonusPacks')}</span>
          </label>
          <p className="form-hint" style={{ marginTop: '4px' }}>
            {t('shellBonusPacksHint')}
          </p>
        </div>

        <SettingsSystemSection
          form={form}
          fileInputRef={fileInputRef}
          onChange={handleChange}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onOpenReleaseNotes={onOpenReleaseNotes}
          releaseNotesLanguage={getLanguage()}
          sectionHidden={!isVisible('system')}
        />

        {/* Inline bottom actions */}
        <div className="settings-actions" style={{ marginTop: '8px' }}>
          <button type="submit" className="btn btn--primary" style={{ flex: 1 }}>
            {t('btnSaveSettings')}
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="btn btn--ghost"
          >
            {t('btnDefaultSettings')}
          </button>
        </div>
      </form>

      {/* Floating Save/Reset Bar when unsaved edits exist */}
      {dirtyCount > 0 && (
        <div className="km-dirty-bar" role="region" aria-label={t('shellUnsavedChanges')}>
          <span className="km-dirty-bar__info">{t('shellUnsavedChanges')}</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" className="btn btn--ghost btn--xs" onClick={handleDiscardEdits}>
              {t('shellDiscard')}
            </button>
            <button type="button" className="btn btn--primary btn--xs" onClick={() => void handleSave()}>
              {t('shellSave')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
