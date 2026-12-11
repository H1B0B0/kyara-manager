import React from 'react';
import { t } from '../../../lib/i18n';
import type { KyaraSettings } from '../../../types/settings';
import { UpdateNotice } from '../UpdateNotice';
import { DesktopPromoBanner } from '../DesktopPromoBanner';
import { getReleaseNotesLabels } from '../../../lib/release-notes';

export interface SettingsSystemSectionProps {
  form: KyaraSettings;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onChange: <K extends keyof KyaraSettings>(key: K, value: KyaraSettings[K]) => void;
  onExportBackup: () => void;
  onImportBackup: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenReleaseNotes?: () => void;
  releaseNotesLanguage?: string;
  sectionHidden?: boolean;
}

export const SettingsSystemSection: React.FC<SettingsSystemSectionProps> = ({
  form,
  fileInputRef,
  onChange,
  onExportBackup,
  onImportBackup,
  onOpenReleaseNotes,
  releaseNotesLanguage,
  sectionHidden = false
}) => (
  <>
    <div className="card card--compact" hidden={sectionHidden}>
      <h3 className="card__title">{t('shellSimulationSettings')}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
        <label className="check-row check-row--switch">
          <input
            type="checkbox"
            role="switch"
            className="switch switch--sm"
            checked={Boolean(form.dryRun)}
            onChange={(e) => onChange('dryRun', e.target.checked)}
          />
          <span>{t('shellDryRunSetting')}</span>
        </label>

        <label className="check-row check-row--switch">
          <input
            type="checkbox"
            role="switch"
            className="switch switch--sm"
            checked={form.notificationsEnabled !== false}
            onChange={(e) => onChange('notificationsEnabled', e.target.checked)}
          />
          <span>{t('shellNotificationSetting')}</span>
        </label>

        <label className="check-row check-row--switch">
          <input
            type="checkbox"
            role="switch"
            className="switch switch--sm"
            checked={Boolean(form.multiAccountSafeMode)}
            onChange={(e) => onChange('multiAccountSafeMode', e.target.checked)}
          />
          <span>{t('shellMultiAccountSetting')}</span>
        </label>

        <div className="field-row">
          <label htmlFor="km-set-loop" className="form-label">{t('shellCycleSeconds')}</label>
          <input
            id="km-set-loop"
            type="number"
            min={30}
            max={3600}
            value={form.loopIntervalSec ?? 60}
            onChange={(e) => onChange('loopIntervalSec', Number(e.target.value))}
            className="input input--num"
          />
        </div>
      </div>
    </div>

    <fieldset className="settings-group" hidden={sectionHidden}>
      <legend className="settings-group__legend" lang={getReleaseNotesLabels(releaseNotesLanguage).language}>
        {getReleaseNotesLabels(releaseNotesLanguage).settingsGroup}
      </legend>
      <UpdateNotice alwaysShow onOpenReleaseNotes={onOpenReleaseNotes} releaseNotesLanguage={releaseNotesLanguage} />
    </fieldset>

    <fieldset className="settings-group" hidden={sectionHidden}>
      <legend className="settings-group__legend">{t('shellBackupGroup')}</legend>
      <p className="form-hint" style={{ margin: 0 }}>
        {t('shellBackupDescription')}
      </p>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button type="button" onClick={onExportBackup} className="btn btn--ghost" style={{ flex: 1 }}>
          {t('shellBackupExport')}
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="btn btn--ghost"
          style={{ flex: 1 }}
        >
          {t('shellBackupImport')}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          style={{ display: 'none' }}
          aria-label={t('shellBackupChoose')}
          onChange={onImportBackup}
        />
      </div>
    </fieldset>

    {!sectionHidden && <DesktopPromoBanner />}
  </>
);
