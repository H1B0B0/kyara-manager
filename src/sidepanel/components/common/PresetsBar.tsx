import { t } from '../../../lib/i18n';
import React from 'react';
import { isStrictBoosterMode, selectedBoosterId } from '../../../lib/booster-selection';
import type { KyaraSettings } from '../../../types/settings';
import {
  PLAYSTYLE_PRESETS,
  detectActivePreset,
  type PlaystylePresetId
} from '../../../lib/presets';

const getShortLabels = (): Record<PlaystylePresetId, string> => ({
  farm_chakra: t('panelPresetsChakraFarming'),
  rush_renaissance: t('panelBuyOrdersRebirth'),
  zen_collector: t('panelPresetsZenMode')
});

const presetNames: Record<PlaystylePresetId, string> = {
  farm_chakra: 'panelPresetFarmName',
  rush_renaissance: 'panelPresetRebirthName',
  zen_collector: 'panelPresetZenName'
};

const presetDescriptions: Record<PlaystylePresetId, string> = {
  farm_chakra: 'panelPresetFarmDesc',
  rush_renaissance: 'panelPresetRebirthDesc',
  zen_collector: 'panelPresetZenDesc'
};

export interface PresetsBarProps {
  settings: KyaraSettings;
  onUpdateSettings: (partial: Partial<KyaraSettings>) => void;
  onToast: (msg: string) => void;
}

export const PresetsBar: React.FC<PresetsBarProps> = ({
  settings,
  onUpdateSettings,
  onToast
}) => {
  const activeId = detectActivePreset(settings);
  const activePreset = PLAYSTYLE_PRESETS.find(p => p.id === activeId && p.patch.autoBoosterStrategy === settings.autoBoosterStrategy);

  return (
    <div className="presets-bar" role="region" aria-label={t('panelPresetsQuickProfile')}>
      <div className="presets-bar__head">
        <span className="presets-bar__label">
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="4" y1="21" x2="4" y2="14" />
            <line x1="4" y1="10" x2="4" y2="3" />
            <line x1="12" y1="21" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12" y2="3" />
            <line x1="20" y1="21" x2="20" y2="16" />
            <line x1="20" y1="12" x2="20" y2="3" />
            <line x1="1" y1="14" x2="7" y2="14" />
            <line x1="9" y1="8" x2="15" y2="8" />
            <line x1="17" y1="16" x2="23" y2="16" />
          </svg>
          <span>{t('panelPresetsQuickProfile')}</span>
        </span>
        {activePreset && (
          <span className="presets-bar__badge font-mono">{t('panelPresetsActive')}</span>
        )}
      </div>

      <div className="presets-bar__pills" role="group" aria-label={t('panelPresetsPlaystylePresets')}>
        {PLAYSTYLE_PRESETS.map((preset) => {
          const isActive = preset.id === activePreset?.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isActive}
              title={t(presetNames[preset.id])}
              className={`presets-bar__pill ${isActive ? 'is-active' : ''}`}
              onClick={() => {
                onUpdateSettings(isStrictBoosterMode(settings)
                  ? { ...preset.patch, autoOpenMode: 'custom', autoOpenCustomPackId: selectedBoosterId(settings) }
                  : { ...preset.patch, autoOpenCustomPackId: '' });
                onToast(t('panelPresetsProfileApplied', { p1: t(presetNames[preset.id]) }));
              }}
            >
              {getShortLabels()[preset.id]}
            </button>
          );
        })}
      </div>

      {activePreset && (
        <p className="presets-bar__desc">
          {t(isStrictBoosterMode(settings) ? 'packPresetSpecific' : presetDescriptions[activePreset.id])}
        </p>
      )}
    </div>
  );
};
