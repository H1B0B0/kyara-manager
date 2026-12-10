import { useState, useEffect, useCallback, useRef } from 'react';
import type { KyaraSettings, Language } from '../../types/settings';
import { DEFAULT_SETTINGS, normalizeSettings } from '../../types/settings';
import { getLanguage, setLanguage, t } from '../../lib/i18n';
import { sendCommand } from './useDashboard';

export function getHostedLanguage(): 'fr' | 'en' | 'es' | undefined {
  if (typeof window === 'undefined') return undefined;
  const { protocol, origin, search } = window.location;
  if (protocol !== 'km-ext:' && origin !== 'https://appassets.androidplatform.net') return undefined;
  const language = new URLSearchParams(search).get('uiLang');
  return language === 'fr' || language === 'en' || language === 'es' ? language : undefined;
}

export function useSettings() {
  const [settings, setSettings] = useState<KyaraSettings>(DEFAULT_SETTINGS);
  const [language, setResolvedLanguage] = useState(getLanguage);
  const preference = useRef<Language>(DEFAULT_SETTINGS.language);

  const applyLanguage = useCallback((next: Language) => {
    preference.current = next;
    setLanguage(getHostedLanguage() ?? next);
    const resolved = getLanguage();
    document.documentElement.lang = resolved;
    setResolvedLanguage(resolved);
  }, []);

  useEffect(() => {
    let active = true;
    let changed = false;
    const applySettings = (stored: Partial<KyaraSettings> | undefined) => {
      const updated = normalizeSettings(stored);
      applyLanguage(updated.language);
      setSettings(updated);
    };
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !changes.settings) return;
      changed = true;
      applySettings(changes.settings.newValue as Partial<KyaraSettings> | undefined);
    };
    const onSystemLanguageChange = () => {
      if (preference.current === 'auto') applyLanguage('auto');
    };

    chrome.storage.onChanged.addListener(listener);
    window.addEventListener('languagechange', onSystemLanguageChange);
    void chrome.storage.local.get('settings').then(({ settings: stored }) => {
      if (active && !changed) applySettings(stored as Partial<KyaraSettings> | undefined);
    }).catch(() => {
      if (active && !changed) applySettings(undefined);
    });

    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
      window.removeEventListener('languagechange', onSystemLanguageChange);
    };
  }, [applyLanguage]);

  const updateSettings = useCallback(async (partial: Partial<KyaraSettings>) => {
    const result = await sendCommand({ type: 'km:save-settings', settings: partial });
    if (!result.ok) throw new Error(result.error || t('shellSaveError'));
    if (partial.language) applyLanguage(partial.language);
  }, [applyLanguage]);

  return { settings, language, updateSettings };
}
