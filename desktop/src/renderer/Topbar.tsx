import React from 'react';
import { HelpCircle, Pause, PictureInPicture2, Play, Plus, Settings } from 'lucide-react';
import type { UpdaterStatus } from '../shared/types';
import { UpdateTopbarPill } from './UpdateOverlay';

interface TopbarProps {
  accountsCount: number;
  activeCount: number;
  isOnboarding: boolean;
  discordEnabled: boolean;
  updater: UpdaterStatus;
  onAddAccount: () => void;
  onResumeAll: () => void;
  onPauseAll: () => void;
  onToggleMiniMode: () => void;
  onOpenGuide: () => void;
  onOpenPreferences: () => void;
  onClickUpdater: () => void;
}

/** Calm native desktop command bar adapting to single-account vs multi-account workspaces. */
export const Topbar: React.FC<TopbarProps> = ({
  accountsCount,
  activeCount,
  isOnboarding,
  discordEnabled,
  updater,
  onAddAccount,
  onResumeAll,
  onPauseAll,
  onToggleMiniMode,
  onOpenGuide,
  onOpenPreferences,
  onClickUpdater
}) => {
  const isMulti = accountsCount >= 2;

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span className="brand-mark" aria-hidden="true" />
        <span className="topbar__title">Kyara Manager</span>
        <span className="topbar__sub">Desktop</span>
        {isMulti && (
          <span className="topbar__badge mono-num">
            {activeCount}/{accountsCount} actif(s)
          </span>
        )}
      </div>

      <div className="topbar__controls">
        {isMulti && (
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={activeCount > 0 ? onPauseAll : onResumeAll}
          >
            {activeCount > 0 ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
            <span>{activeCount > 0 ? 'Tout pauser' : 'Tout activer'}</span>
          </button>
        )}

        {accountsCount === 1 && !isOnboarding && (
          <button type="button" className="btn btn--sm btn--ghost" onClick={onAddAccount}>
            <Plus size={12} aria-hidden="true" /> Ajouter un compte
          </button>
        )}

        {!isOnboarding && (
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            onClick={onToggleMiniMode}
            title="Basculer en widget compact toujours visible"
          >
            <PictureInPicture2 size={12} aria-hidden="true" /> Mini
          </button>
        )}

        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={onOpenGuide}
          title="Comprendre le fonctionnement en 30 secondes"
        >
          <HelpCircle size={13} aria-hidden="true" /> Aide
        </button>

        <button
          type="button"
          className="btn btn--sm btn--ghost"
          onClick={onOpenPreferences}
          title="Anti-veille, partage Discord et mises à jour"
        >
          <Settings size={13} aria-hidden="true" />
          <span>Préférences</span>
          {discordEnabled && <span className="dot-badge" title="Discord actif" />}
        </button>

        {updater.status !== 'idle' && <UpdateTopbarPill updater={updater} onClick={onClickUpdater} />}
      </div>
    </header>
  );
};
