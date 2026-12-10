import { t } from '../../../lib/i18n';
import React, { useState } from 'react';
import type { DashboardState } from '../../../types/kyara';
import type { KyaraGameId, KyaraSettings } from '../../../types/settings';
import { sendCommand } from '../../hooks/useDashboard';
import { CollapsibleModuleCard } from './CollapsibleModuleCard';

export interface GamesModuleCardProps {
  dashboard: DashboardState | null;
  settings: KyaraSettings;
  expanded: boolean;
  onToggleExpand: (id: string) => void;
  onUpdateSettings: (partial: Partial<KyaraSettings>) => void;
  onToast: (msg: string) => void;
}

const getGameOptions = (): Array<{ id: KyaraGameId; label: string }> => [
  { id: 'all', label: t('panelGamesModuleAllGamesAutoRotation') },
  { id: 'main-du-jour', label: t('panelGamesModuleDailyHandDailyPoker') },
  { id: 'raid-du-jour', label: t('panelGamesModuleDailyRaidDailyTeamBattle') },
  { id: 'expedition', label: t('panelGamesModuleTheExpeditionTacticalDungeon') },
  { id: 'trois-arcs', label: t('panelGamesModuleTheThreeArcsThreeLaneDuel') },
  { id: 'main-kyara', label: t('panelGamesModuleKyaraHandSoloPoker') },
  { id: 'raid', label: t('panelGamesModuleKyaraRaidTeamBattle') },
  { id: 'kyara-21', label: t('panelGamesModuleKyara21AiBlackjack') },
  { id: 'qui-est-ce', label: t('panelGamesModuleWhoIsIt4Choices') },
  { id: 'serie-express', label: t('panelGamesModuleSeriesExpress4Choices') },
  { id: 'blind-test', label: t('panelGamesModuleBlindTestAnimeMusic') },
  { id: 'memoire', label: t('panelGamesModuleMemory8Pairs') },
  { id: 'plus-aime', label: t('panelGamesModuleMostLikedRankQuick') }
];

/** Cockpit module controlling the Salle de Jeux (`/jouer`) ticket farmer and live visual solver. */
export const GamesModuleCard: React.FC<GamesModuleCardProps> = ({
  dashboard, settings, expanded, onToggleExpand, onUpdateSettings, onToast
}) => {
  const [farming, setFarming] = useState(false);
  const arcade = dashboard?.arcade;
  const today = arcade?.today ?? 0;
  const dayCap = arcade?.dayCap ?? 60;
  const week = arcade?.week ?? 0;
  const weekCap = arcade?.weekCap ?? 300;
  const balance = arcade?.balance ?? 0;

  const summary = arcade?.blocked === 'guest'
    ? t('panelGamesModuleDiscordRequiredForJouer')
    : t('panelGamesOverview', { today, cap: dayCap, balance }) + (arcade?.bestLotLabel ? ` · ${arcade.bestLotLabel}` : '');

  const dedicatedTab = settings.autoGamesDedicatedTab !== false;

  const handleCloseGamesTab = async () => {
    const res = await (sendCommand({ type: 'km:cmd:close-games-tab' } as any) as Promise<any>);
    onToast(res?.closed ? t('panelGamesModuleDedicatedGameRoomTabClosed') : t('panelGamesModuleNoDedicatedGameRoomTabIsOpen'));
  };

  const handleFocusGamesTab = async () => {
    await sendCommand({ type: 'km:cmd:focus-games-tab' } as any);
  };

  const handleFarmNow = async () => {
    setFarming(true);
    onToast(t('panelGamesModulePlayingInTheGameRoom'));
    const res = await (sendCommand({ type: 'km:cmd:run-games-farm', gameId: settings.autoGamesTargetGame || 'all' } as any) as Promise<any>);
    setFarming(false);
    if (res?.ok) {
      const played = res.playedGames ?? 0;
      const earned = res.ticketsEarned ?? 0;
      onToast(t('panelGamesModuleGameRoomGames', { p1: played, p2: earned > 0 ? `, +${earned} 🎟` : '' }));
    } else if (res?.error) {
      onToast(res.error);
    }
  };

  return (
    <CollapsibleModuleCard
      id="games" variant="games" kanji="遊" kanjiTone="purple"
      title={t('panelGamesModuleGameRoomAndRewards')} summary={summary} switchId="sw-autogames"
      checked={Boolean(settings.autoGamesEnabled)} expanded={expanded}
      onToggleExpand={onToggleExpand} onToggleSwitch={(v) => onUpdateSettings({ autoGamesEnabled: v })}
    >
      <p className="module-card__desc">
        {t('panelGamesModulePlayTheDailyGamesDailyHandAnd')} {dayCap} {t('panelGamesModulePerDayPlayRoundsToEarnArcade')}
      </p>

      {arcade?.blocked === 'guest' && (
        <p className="form-hint" style={{ color: 'var(--warn)', margin: '4px 0 0', fontSize: '11px' }}>
          {t('panelGamesModuleLinkDiscordOnKyaraGamesToUnlock')}
        </p>
      )}

      <div className="switch-row switch-row--compact">
        <label htmlFor="sw-autogames-daily" className="module-card__sublabel">{t('panelGamesModulePlayDailyHandAutomatically10Day')}</label>
        <input
          type="checkbox" role="switch" id="sw-autogames-daily" className="switch switch--sm"
          checked={settings.autoGamesDailyEnabled !== false}
          onChange={(e) => onUpdateSettings({ autoGamesDailyEnabled: e.target.checked })}
        />
      </div>

      <div className="switch-row switch-row--compact">
        <label htmlFor="sw-autogames-solver" className="module-card__sublabel">{t('panelGamesModuleLiveVisualSolverOnJouer')}</label>
        <input
          type="checkbox" role="switch" id="sw-autogames-solver" className="switch switch--sm"
          checked={settings.autoGamesSolverOverlay !== false}
          onChange={(e) => onUpdateSettings({ autoGamesSolverOverlay: e.target.checked })}
        />
      </div>

      <div className="switch-row switch-row--compact">
        <label htmlFor="sw-autogames-dedicated" className="module-card__sublabel">{t('panelGamesModuleDedicatedBackgroundTabKeepsKyaraResponsive')}</label>
        <input
          type="checkbox" role="switch" id="sw-autogames-dedicated" className="switch switch--sm"
          checked={dedicatedTab}
          onChange={(e) => onUpdateSettings({ autoGamesDedicatedTab: e.target.checked })}
        />
      </div>

      <div className="strategy-selector-row">
        <label htmlFor="sel-games-target" className="strategy-selector-label">{t('panelGamesModuleMinigameToPlay')}</label>
        <select
          id="sel-games-target" value={settings.autoGamesTargetGame || 'all'}
          onChange={(e) => onUpdateSettings({ autoGamesTargetGame: e.target.value as KyaraGameId })}
          className="select select--xs" title={t('panelGamesModuleSoloMinigamePlayedAutomaticallyForTickets')}
        >
          {getGameOptions().map((opt) => (
            <option key={opt.id} value={opt.id}>{opt.label}</option>
          ))}
        </select>
      </div>

      <div className="module-card__footer" style={{ flexWrap: 'wrap', gap: '6px' }}>
        <span className="mono-stat">
          {t('panelGamesModuleWeek')} {week}/{weekCap} 🎟 · {arcade?.canBuyLot ? t('panelGamesLotAvailable', { lot: arcade.bestLotLabel }) : `${arcade?.bestLotLabel || t('panelGamesModuleLegendaryBundle')} (${arcade?.bestLotPrice ?? 200} 🎟)`}
        </span>
        <div style={{ display: 'flex', gap: '5px', flexShrink: 0, flexWrap: 'nowrap' }}>
          <button
            type="button" onClick={handleFocusGamesTab}
            className="btn btn--xs btn--ghost" style={{ whiteSpace: 'nowrap' }}
            title={dedicatedTab ? t('panelGamesModuleShowTheDedicatedGameRoomTab') : t('panelGamesModuleOpenJouerInATab')}
          >
            {dedicatedTab ? t('panelGamesModuleShowTab') : t('panelGamesModuleOpenJouer')}
          </button>
          {dedicatedTab && (
            <button
              type="button" onClick={handleCloseGamesTab}
              className="btn btn--xs btn--ghost" style={{ whiteSpace: 'nowrap' }}
              title={t('panelGamesModuleCloseTheDedicatedGameRoomTab')}
            >
              {t('panelGamesModuleClose')}
            </button>
          )}
          <button
            type="button" onClick={handleFarmNow}
            disabled={farming || arcade?.blocked === 'guest'}
            className="btn btn--xs btn--primary" style={{ whiteSpace: 'nowrap' }}
          >
            {farming ? t('panelGamesModulePlaying') : t('panelGamesModulePlayInTheGameRoom')}
          </button>
        </div>
      </div>
    </CollapsibleModuleCard>
  );
};
