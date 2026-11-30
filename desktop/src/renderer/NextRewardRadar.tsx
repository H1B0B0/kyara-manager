import React, { useMemo } from 'react';
import { Award, Flame, Gift, Layers } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import { extractAccountMetrics, MYTHIC_PITY_CAP } from './dashboard-metrics';

interface NextRewardRadarProps {
  accounts: AccountSnapshot[];
  onConnectAccount: (id: string) => void;
  onOpenCollections: () => void;
}

/** Compact Zeigarnik reward proximity strip (max 3 honest player-goal chips). */
export const NextRewardRadar: React.FC<NextRewardRadarProps> = ({
  accounts,
  onConnectAccount,
  onOpenCollections
}) => {
  const chips = useMemo(() => {
    const synced = accounts
      .map((snap) => ({ snap, m: extractAccountMetrics(snap) }))
      .filter((x) => x.m.synced);

    if (synced.length === 0) return [];

    const out: Array<{
      id: string;
      tone: 'gold' | 'hot' | 'ok' | 'neutral';
      icon: 'golden' | 'pity' | 'missions' | 'collections';
      label: string;
      value: string;
      onClick?: () => void;
    }> = [];

    const goldenSoon = synced.find((x) => x.m.goldenIn !== null && x.m.goldenIn <= 3);
    if (goldenSoon) {
      out.push({
        id: 'golden',
        tone: 'gold',
        icon: 'golden',
        label: synced.length > 1 ? `Pack Doré · ${goldenSoon.snap.account.name}` : 'Pack Doré',
        value: goldenSoon.m.isGoldenReady ? 'Prêt' : `Dans ${goldenSoon.m.goldenIn} packs`,
        onClick: () => onConnectAccount(goldenSoon.snap.account.id)
      });
    }

    const bestPity = [...synced].sort((a, b) => b.m.pity - a.m.pity)[0];
    if (bestPity) {
      out.push({
        id: 'pity',
        tone: bestPity.m.isPityNear ? 'hot' : 'neutral',
        icon: 'pity',
        label: synced.length > 1 ? `Pitié · ${bestPity.snap.account.name}` : 'Pitié Mythique',
        value: `${bestPity.m.pity}/${MYTHIC_PITY_CAP} (reste ${bestPity.m.pityRemaining})`
      });
    }

    const totalMissions = synced.reduce((acc, x) => acc + x.m.claimableMissions, 0);
    const totalFree = synced.reduce((acc, x) => acc + x.m.freePacks, 0);
    if (totalMissions > 0) {
      out.push({
        id: 'missions',
        tone: 'ok',
        icon: 'missions',
        label: 'Missions prêtes',
        value: `${totalMissions} récompense(s)`
      });
    } else if (totalFree > 0 && out.length < 3) {
      out.push({
        id: 'free',
        tone: 'ok',
        icon: 'golden',
        label: 'Boosters gratuits',
        value: `${totalFree} prêt(s)`
      });
    } else if (out.length < 3) {
      out.push({
        id: 'collections',
        tone: 'neutral',
        icon: 'collections',
        label: 'Collections',
        value: 'Voir la progression →',
        onClick: onOpenCollections
      });
    }

    return out.slice(0, 3);
  }, [accounts, onConnectAccount, onOpenCollections]);

  if (chips.length === 0) return null;

  return (
    <div className="reward-radar" aria-label="Prochaines récompenses">
      {chips.map((c) => {
        const Icon = c.icon === 'golden' ? Gift : c.icon === 'pity' ? Flame : c.icon === 'missions' ? Award : Layers;
        const toneCls = c.tone === 'neutral' ? '' : `radar-chip--${c.tone}`;
        const Tag = c.onClick ? 'button' : 'div';
        return (
          <Tag
            key={c.id}
            {...(c.onClick ? { type: 'button' as const, onClick: c.onClick } : {})}
            className={`radar-chip ${toneCls}`}
          >
            <Icon size={13} aria-hidden="true" />
            <span>{c.label}</span>
            <span className="radar-chip__num">{c.value}</span>
          </Tag>
        );
      })}
    </div>
  );
};
