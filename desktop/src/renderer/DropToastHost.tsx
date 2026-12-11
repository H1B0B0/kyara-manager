import { useDesktopLocale } from './locale';
import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import type { InspectableCard } from './CardFoilModal';
import { normalizeKyaraAssetUrl } from './dashboard-metrics';
import { playDropChime } from './sound-fx';

export interface LiveRareDrop {
  key: string;
  rarity: 'M' | 'L';
  pulledAt: number;
  accountName: string;
  card: InspectableCard;
}

function buildPullSeenKey(accountId: string, p: any): string {
  const occ = Number(p?.occurrenceIndex ?? 0);
  if (p?.pullId) return `${accountId}:pid:${p.pullId}:${p?.characterId ?? ''}:${occ}`;
  return `${accountId}:${p?.characterId ?? ''}:${p?.pulledAt ?? ''}:${occ}`;
}

/** Extracts newly arrived Mythic or Legendary drops across accounts while marking them seen. */
export function detectNewRareDrops(accounts: AccountSnapshot[], seenKeys: Set<string>): LiveRareDrop[] {
  const out: LiveRareDrop[] = [];
  for (const snap of accounts) {
    const pulls = snap.bestPulls.length ? snap.bestPulls : snap.dashboard?.bestPulls || [];
    for (const p of pulls) {
      if (p?.rarity !== 'M' && p?.rarity !== 'L') continue;
      const key = buildPullSeenKey(snap.account.id, p);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      if (p?.isManual) continue;
      out.push({
        key,
        rarity: p.rarity,
        pulledAt: Number(p.pulledAt || Date.now()),
        accountName: snap.account.name,
        card: {
          name: String(p.name || ''),
          rarity: p.rarity,
          image: normalizeKyaraAssetUrl(p.image),
          medianPrice: typeof p.medianPrice === 'number' ? p.medianPrice : null,
          packName: p.packName || null,
          series: p.series || null,
          accountName: accounts.length >= 2 ? snap.account.name : null
        }
      });
    }
  }
  return out;
}

interface DropToastHostProps {
  accounts: AccountSnapshot[];
  soundEnabled: boolean;
  onInspectCard: (card: InspectableCard) => void;
}

/** Floating bottom-right live rare drop stack clickable to inspect in 3D. */
export const DropToastHost: React.FC<DropToastHostProps> = ({
  accounts,
  soundEnabled,
  onInspectCard
}) => {
  const seenKeysRef = useRef<Set<string>>(new Set());
  const seededRef = useRef(false);
  const timersRef = useRef<Map<string, number>>(new Map());
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const { t, locale } = useDesktopLocale();
  const [toasts, setToasts] = useState<LiveRareDrop[]>([]);

  const dismiss = (key: string) => {
    const t = timersRef.current.get(key);
    if (t) {
      window.clearTimeout(t);
      timersRef.current.delete(key);
    }
    setToasts((prev) => prev.filter((item) => item.key !== key));
  };

  const enqueueToast = (drop: LiveRareDrop, playChime: boolean) => {
    setToasts((prev) => [drop, ...prev.filter((d) => d.key !== drop.key)].slice(0, 3));
    if (playChime && soundRef.current) {
      playDropChime(drop.rarity);
    }
    const existingTimer = timersRef.current.get(drop.key);
    if (existingTimer) window.clearTimeout(existingTimer);
    const ttl = drop.rarity === 'M' ? 8500 : 6000;
    const timer = window.setTimeout(() => dismiss(drop.key), ttl);
    timersRef.current.set(drop.key, timer);
  };

  useEffect(() => {
    if (!seededRef.current) {
      detectNewRareDrops(accounts, seenKeysRef.current);
      seededRef.current = true;
      return;
    }
    const fresh = detectNewRareDrops(accounts, seenKeysRef.current);
    if (fresh.length === 0) return;

    const latest = fresh.slice(0, 3);
    latest.forEach((drop, idx) => enqueueToast(drop, idx === 0));
  }, [accounts]);

  useEffect(() => {
    const onPreviewToast = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as Partial<LiveRareDrop> | undefined;
      const key = detail?.key || `preview-${Date.now()}`;
      const card: InspectableCard = detail?.card || {
        name: 'Yuuta Okkotsu',
        rarity: 'M',
        medianPrice: 3650,
        packName: 'Shōnen Mix',
        series: 'Jujutsu Kaisen',
        accountName: 'Main Account',
        image: normalizeKyaraAssetUrl(accountsRef.current[0]?.bestPulls?.[0]?.image)
      };
      enqueueToast(
        {
          key,
          rarity: card.rarity === 'M' ? 'M' : 'L',
          pulledAt: Date.now(),
          accountName: detail?.accountName || card.accountName || 'Main Account',
          card
        },
        false
      );
    };
    window.addEventListener('km:preview-drop-toast', onPreviewToast);
    return () => {
      window.removeEventListener('km:preview-drop-toast', onPreviewToast);
      for (const timer of timersRef.current.values()) window.clearTimeout(timer);
      timersRef.current.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="drop-toast-stack" role="region" aria-live="polite" aria-label={t('content.toast.label')}>
      {toasts.map((drop) => {
        const isMythic = drop.rarity === 'M';
        const name = drop.card.name || t('content.trophies.fallback');
        return (
          <div
            key={drop.key}
            className={`drop-toast ${isMythic ? 'drop-toast--mythic' : 'drop-toast--legendary'}`}
          >
            <button
              type="button"
              className="drop-toast__main"
              onClick={() => {
                onInspectCard({ ...drop.card, name });
                dismiss(drop.key);
              }}
            >
              {drop.card.image ? (
                <img
                  className="drop-toast__img"
                  src={drop.card.image}
                  alt={name}
                  width={38}
                  height={52}
                  onError={(e) => { e.currentTarget.hidden = true; }}
                />
              ) : (
                <div className="drop-toast__placeholder">{drop.rarity}</div>
              )}
              <div className="drop-toast__body">
                <div className="drop-toast__top">
                  <span className={`shiny-pill ${isMythic ? 'shiny-pill--mythic' : 'shiny-pill--legendary'}`}>
                    <Sparkles size={10} style={{ verticalAlign: 'middle', marginRight: 3 }} aria-hidden="true" />
                    {isMythic ? t('content.toast.mythic') : t('content.toast.legendary')}
                  </span>
                  {drop.card.medianPrice ? (
                    <span className="drop-toast__price mono-num">{drop.card.medianPrice.toLocaleString(locale)} ◆</span>
                  ) : null}
                </div>
                <div className="drop-toast__name">{name}</div>
                <div className="drop-toast__sub">
                  {drop.card.packName || t('content.toast.pack')} · {drop.accountName}
                </div>
              </div>
            </button>
            <button
              type="button"
              className="drop-toast__close"
              aria-label={t('content.toast.close')}
              onClick={() => dismiss(drop.key)}
            >
              <X size={13} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
