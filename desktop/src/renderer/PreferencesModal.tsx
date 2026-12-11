import { useDesktopLocale, type DesktopLanguagePreference } from './locale';
import React, { useState } from 'react';
import { Download, MessageSquareHeart, Moon, Power, QrCode, RefreshCw, X } from 'lucide-react';
import type { AccountSnapshot, DesktopConfig, UpdaterStatus } from '../shared/types';
import { useDialogA11y } from './useUiPolish';
import { getUpdateStatusMessage } from './UpdateOverlay';

interface PreferencesModalProps {
  appVersion: string;
  config: DesktopConfig;
  accounts: AccountSnapshot[];
  updater: UpdaterStatus;
  onTogglePreventSleep: (next: boolean) => void;
  onToggleLaunchAtLogin: (next: boolean) => void;
  onToggleMinimizeToTray: (next: boolean) => void;
  onImportExtensionConfig: (accountId: string, rawJson: string) => Promise<{ ok: boolean; message: string }>;
  onOpenDiscord: () => void;
  onOpenMobileTransfer: () => void;
  onCheckUpdates: () => void;
  onClose: () => void;
}

/** Centralized preferences dialog (Anti-Sleep, Login Launch, Extension Migration, Discord & Updates). */
export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  appVersion,
  config,
  accounts,
  updater,
  onTogglePreventSleep,
  onToggleLaunchAtLogin,
  onToggleMinimizeToTray,
  onImportExtensionConfig,
  onOpenDiscord,
  onOpenMobileTransfer,
  onCheckUpdates,
  onClose
}) => {
  const { t, preference, setPreference } = useDesktopLocale();
  const dialogRef = useDialogA11y(onClose);
  const [targetAccountId, setTargetAccountId] = useState<string>(
    config.selectedAccountId || accounts[0]?.account.id || ''
  );
  const [rawJson, setRawJson] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [importing, setImporting] = useState(false);

  const handleImport = async () => {
    if (!targetAccountId) return;
    setImporting(true);
    try {
      const res = await onImportExtensionConfig(targetAccountId, rawJson);
      setImportFeedback(res);
      if (res.ok) setRawJson('');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card prefs-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prefs-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel__head">
          <h3 id="prefs-modal-title">{t('prefs.title')}</h3>
          <button type="button" className="btn btn--sm" onClick={onClose} aria-label={t('prefs.close')}>
            <X size={13} aria-hidden="true" />
          </button>
        </div>

        <div className="prefs-row">
          <label className="prefs-row__copy" htmlFor="desktop-language">
            <b>{t('common.appLanguage')}</b>
          </label>
          <select
            id="desktop-language"
            className="cockpit-drawer__select"
            value={preference}
            onChange={(event) => setPreference(event.target.value as DesktopLanguagePreference)}
          >
            <option value="system">{t('common.systemLanguage')}</option>
            <option value="fr" lang="fr">Français</option>
            <option value="en" lang="en">English</option>
            <option value="es" lang="es">Español</option>
          </select>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b><Moon size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />{t('prefs.wake')}</b>
            <span>{t('prefs.wakeHelp')}</span>
          </div>
          <button
            type="button"
            aria-pressed={Boolean(config.preventSleep)}
            className={`pill ${config.preventSleep ? 'pill--ok' : ''}`}
            onClick={() => onTogglePreventSleep(!config.preventSleep)}
          >
            {config.preventSleep ? t('common.active') : t('common.disabled')}
          </button>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b><Power size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />{t('prefs.launch')}</b>
            <span>{t('prefs.launchHelp')}</span>
          </div>
          <button
            type="button"
            aria-pressed={Boolean(config.launchAtLogin)}
            className={`pill ${config.launchAtLogin ? 'pill--ok' : ''}`}
            onClick={() => onToggleLaunchAtLogin(!config.launchAtLogin)}
          >
            {config.launchAtLogin ? t('common.active') : t('common.disabled')}
          </button>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b>{t('prefs.tray')}</b>
            <span>{t('prefs.trayHelp')}</span>
          </div>
          <button
            type="button"
            aria-pressed={Boolean(config.minimizeToTray)}
            className={`pill ${config.minimizeToTray ? 'pill--ok' : ''}`}
            onClick={() => onToggleMinimizeToTray(!config.minimizeToTray)}
          >
            {config.minimizeToTray ? t('common.active') : t('common.disabled')}
          </button>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b><MessageSquareHeart size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />{t('prefs.discord')}</b>
            <span>
              {config.discord?.enabled
                ? t('prefs.discordOn')
                : t('prefs.discordOff')}
            </span>
          </div>
          <button type="button" className="btn btn--sm" onClick={onOpenDiscord}>
            {t('prefs.configure')}
          </button>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b><QrCode size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />{t('prefs.mobile')}</b>
            <span>{t('prefs.mobileHelp')}</span>
          </div>
          <button type="button" className="btn btn--sm" onClick={onOpenMobileTransfer}>
            {t('prefs.showQr')}
          </button>
        </div>

        <div className="prefs-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <div className="prefs-row__copy">
            <b><Download size={13} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 5 }} />{t('prefs.importChrome')}</b>
            <span>{t('prefs.importHelp')}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {accounts.length >= 2 && (
              <select
                className="cockpit-drawer__select"
                value={targetAccountId}
                onChange={(e) => setTargetAccountId(e.target.value)}
                aria-label={t('prefs.target')}
              >
                {accounts.map((a) => (
                  <option key={a.account.id} value={a.account.id}>{a.account.name}</option>
                ))}
              </select>
            )}
            <textarea
              className="input discord-textarea"
              rows={2}
              aria-label={t('prefs.importJson')}
              placeholder='{"format":"km-extension-migration-v1",...}'
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 11, color: importFeedback ? (importFeedback.ok ? 'var(--ok)' : 'var(--danger)') : 'var(--mut)' }}>
              {importFeedback ? importFeedback.message : t('prefs.retrieve')}
            </span>
            <button
              type="button"
              className="btn btn--sm btn--primary"
              disabled={importing || !rawJson.trim()}
              onClick={() => void handleImport()}
            >
              {importing ? t('prefs.importing') : t('prefs.import')}
            </button>
          </div>
        </div>

        <div className="prefs-row">
          <div className="prefs-row__copy">
            <b>{t('prefs.updates')} <span className="topbar__badge" style={{ marginLeft: 6 }}>v{appVersion}</span></b>
            <span>{getUpdateStatusMessage(updater, t)}</span>
          </div>
          <button type="button" className="btn btn--sm" onClick={onCheckUpdates}>
            <RefreshCw size={12} aria-hidden="true" /> {t('prefs.check')}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--primary" onClick={onClose}>{t('common.close')}</button>
        </div>
      </div>
    </div>
  );
};
