import { useEffect, useState } from 'react';
import { getReleaseNotes, hasUnreadReleaseNotes } from '../../lib/release-notes';

const SEEN_VERSION_KEY = 'kmExtensionReleaseNotesSeenVersion';

export function useExtensionReleaseNotes(language = 'fr') {
  const runtime = chrome.runtime;
  const isExtension = runtime.id !== 'kyara-manager-desktop' && runtime.id !== 'kyara-manager-mobile';
  const installedVersion = isExtension ? runtime.getManifest().version : '';
  const notes = getReleaseNotes('extension', installedVersion, language);
  // Undefined means that we have not read storage yet. Avoid flashing an unread notice on each startup.
  const [seenVersion, setSeenVersion] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!isExtension) return;
    let active = true;
    let changed = false;

    const applyValue = (value: unknown) => setSeenVersion(typeof value === 'string' ? value : null);
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !changes[SEEN_VERSION_KEY]) return;
      changed = true;
      applyValue(changes[SEEN_VERSION_KEY].newValue);
    };
    chrome.storage.onChanged.addListener(onChanged);
    void chrome.storage.local.get(SEEN_VERSION_KEY).then((data) => {
      if (active && !changed) applyValue(data[SEEN_VERSION_KEY]);
    }).catch(() => {
      if (active && !changed) setSeenVersion(null);
    });

    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, [isExtension]);

  const unread = seenVersion !== undefined && hasUnreadReleaseNotes(notes, seenVersion);
  const markRead = async () => {
    const latestVersion = notes[0]?.version;
    if (!latestVersion) return;
    const acknowledged = seenVersion === undefined
      ? (await chrome.storage.local.get(SEEN_VERSION_KEY).catch(() => undefined))?.[SEEN_VERSION_KEY]
      : seenVersion;
    if (!hasUnreadReleaseNotes(notes, typeof acknowledged === 'string' ? acknowledged : null)) return;
    setSeenVersion(latestVersion);
    await chrome.storage.local.set({ [SEEN_VERSION_KEY]: latestVersion }).catch(() => {});
  };

  return {
    installedVersion,
    notes,
    unreadVersion: unread && notes[0].version === installedVersion ? installedVersion : undefined,
    markRead
  };
}
