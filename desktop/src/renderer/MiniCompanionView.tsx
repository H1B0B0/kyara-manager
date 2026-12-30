import { useDesktopLocale } from './locale';
import React, { useMemo } from 'react';
import brandIcon from '../../../icons/icon-48.png';
import { ChevronRight, Clock3, LogIn, Maximize2, Pause, Play, Sparkles } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import type { InspectableCard } from './CardFoilModal';
import { extractAccountMetrics, MYTHIC_PITY_CAP, normalizeKyaraAssetUrl } from './dashboard-metrics';
import { useAnimatedNumber, useLiveCountdown } from './useGameFeel';

interface MiniCompanionViewProps {
  accounts: AccountSnapshot[];
  activeCount: number;
  onExpand: () => void;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onToggleAccountMaster: (id: string, next: boolean) => void;
  onConnectAccount: (id: string) => void;
  onInspectCard: (card: InspectableCard) => void;
}

const MiniAccountRow: React.FC<{
  snap: AccountSnapshot;
  onToggleMaster: (id: string, next: boolean) => void;
  onConnect: (id: string) => void;
}> = ({ snap, onToggleMaster, onConnect }) => {
  const { t, locale } = useDesktopLocale();
  const m = extractAccountMetrics(snap);
  const { id, name, mode } = snap.account;
  const needsLogin = snap.needsLogin || snap.isGuest;
  const isOn = Boolean(snap.settings?.masterEnabled);
  const synced = m.synced && !needsLogin;
  const sounds = snap.dashboard?.sounds;
  const chakra = useAnimatedNumber(synced ? m.chakra : null);
  const countdown = useLiveCountdown(
    synced && m.freePacks < m.freePacksMax ? m.nextFreeAt : null, t('content.radar.ready')
  );

  return (
    <article className="mini-card" aria-label={name}>
      <div className="mini-card__head">
        <h2 title={name}>{name}</h2>
        {m.renaissanceCount > 0 && synced && <span className="mini-rank">R{m.renaissanceCount}</span>}
        {needsLogin ? (
          <button type="button" className="mini-connect" aria-label={t('connection.connect', { name })} onClick={() => onConnect(id)}>
            <LogIn size={14} aria-hidden="true" /> {t('content.mini.signIn')}
          </button>
        ) : mode === 'manual' ? (
          <span className="mini-manual">{t('sidebar.manual')}</span>
        ) : (
          <button
            type="button"
            className="mini-switch"
            role="switch"
            aria-checked={isOn}
            aria-label={t('content.mini.toggle', { name })}
            onClick={() => onToggleMaster(id, !isOn)}
          >
            {snap.settings?.dryRun ? t('content.mini.simulation') : t('content.mini.auto')}
            <span aria-hidden="true" />
          </button>
        )}
      </div>
      {synced ? (
        <>
          <dl className="mini-card__stats">
            <div>
              <dt>Chakra</dt>
              <dd>{chakra.display.toLocaleString(locale)}</dd>
            </div>
            <div>
              <dt>{t('content.mini.packs')}</dt>
              <dd>{m.freePacks}<span> / {m.freePacksMax}</span>{m.bonusPacks > 0 && <span> +{m.bonusPacks}</span>}</dd>
            </div>
            {Number.isFinite(sounds?.owned) && (
              <div title={t('game.sounds')}>
                <dt>{t('content.mini.sounds')}</dt>
                <dd>{sounds.owned.toLocaleString(locale)}</dd>
              </div>
            )}
          </dl>
          <div className="mini-progress" title={t('content.account.pityHint')}>
            <span>{t('content.mini.pity')}</span>
            <div
              className="mini-meter"
              role="progressbar"
              aria-label={t('content.account.pityAccount', { name })}
              aria-valuenow={Math.min(m.pity, MYTHIC_PITY_CAP)}
              aria-valuemin={0}
              aria-valuemax={MYTHIC_PITY_CAP}
            >
              <span style={{ transform: `scaleX(${Math.min(1, m.pity / MYTHIC_PITY_CAP)})` }} />
            </div>
            <span>{m.pity} / {MYTHIC_PITY_CAP}</span>
          </div>
          {(m.isGoldenReady || countdown) && (
            <div className="mini-card__timer">
              {m.isGoldenReady && <span><Sparkles size={13} aria-hidden="true" /> {t('content.mini.goldenReady')}</span>}
              {countdown && <span><Clock3 size={13} aria-hidden="true" /> {t('content.mini.next', { time: countdown })}</span>}
            </div>
          )}
        </>
      ) : (
        <p className="mini-message">
          {needsLogin ? t('sidebar.login') : snap.lastError ? t('content.mini.unavailable') : t('content.summary.syncPending')}
        </p>
      )}
    </article>
  );
};

function latestRarePull(accounts: AccountSnapshot[]): InspectableCard | null {
  let latest: InspectableCard | null = null;
  let latestTime = -1;
  for (const snap of accounts) {
    if (snap.isGuest || snap.needsLogin) continue;
    const pulls = snap.bestPulls.length ? snap.bestPulls : snap.dashboard?.bestPulls || [];
    for (const pull of pulls) {
      if (pull?.isManual || (pull?.rarity !== 'M' && pull?.rarity !== 'L')) continue;
      const time = Number(pull.pulledAt) || 0;
      if (time <= latestTime) continue;
      latestTime = time;
      latest = {
        name: pull.name,
        image: normalizeKyaraAssetUrl(pull.image),
        rarity: pull.rarity,
        medianPrice: pull.medianPrice,
        series: pull.series,
        packName: pull.packName,
        accountName: accounts.length > 1 ? snap.account.name : null
      };
    }
  }
  return latest;
}

export const MiniCompanionView: React.FC<MiniCompanionViewProps> = ({
  accounts,
  activeCount,
  onExpand,
  onPauseAll,
  onResumeAll,
  onToggleAccountMaster,
  onConnectAccount,
  onInspectCard
}) => {
  const { t, locale } = useDesktopLocale();
  const latest = useMemo(() => latestRarePull(accounts), [accounts]);
  const canResumeAll = accounts.every((s) => !s.needsLogin && !s.isGuest)
    && accounts.some((s) => s.account.mode !== 'manual');

  return (
    <div className="mini-shell">
      <header className="mini-topbar">
        <h1><img width={26} height={26} src={brandIcon} alt="" /> Kyara Mini</h1>
        <button type="button" className="mini-expand" onClick={onExpand} title={t('content.mini.fullView')}>
          <Maximize2 size={14} aria-hidden="true" /> {t('content.mini.expand')}
        </button>
      </header>

      {accounts.length > 1 && (
        <div className="mini-actions">
          <span>{t('sidebar.activeCount', { active: activeCount, total: accounts.length })}</span>
          {(activeCount > 0 || canResumeAll) && (
            <button type="button" onClick={activeCount > 0 ? onPauseAll : onResumeAll}>
              {activeCount > 0 ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
              {activeCount > 0 ? t('content.mini.pauseAll') : t('content.mini.resumeAll')}
            </button>
          )}
        </div>
      )}

      <main className="mini-list">
        {accounts.map((snap) => (
          <MiniAccountRow key={snap.account.id} snap={snap} onToggleMaster={onToggleAccountMaster} onConnect={onConnectAccount} />
        ))}
        {accounts.length === 0 && (
          <button type="button" className="mini-connect" onClick={onExpand}>
            <LogIn size={14} aria-hidden="true" /> {t('content.mini.signIn')}
          </button>
        )}
      </main>

      {latest && (
        <button
          type="button"
          className="mini-last-pull"
          onClick={() => onInspectCard(latest)}
          title={t('content.mini.expandDrop')}
        >
          <span className="mini-last-pull__cover" aria-hidden="true">
            {latest.rarity}
            {latest.image && (
              <img key={latest.image} src={latest.image} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />
            )}
          </span>
          <span className="mini-last-pull__text">
            <span>{t(latest.rarity === 'M' ? 'content.mini.mythic' : 'content.mini.legendary')}</span>
            <b>{latest.name || t('content.trophies.fallback')}</b>
            <span>{[latest.accountName, latest.medianPrice ? `${latest.medianPrice.toLocaleString(locale)} ◆` : null].filter(Boolean).join(' · ')}</span>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
