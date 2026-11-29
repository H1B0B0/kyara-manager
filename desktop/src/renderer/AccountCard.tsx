import React from 'react';
import { ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
import type { AccountMode, AccountSnapshot } from '../shared/types';
import { extractAccountMetrics, MYTHIC_PITY_CAP } from './dashboard-metrics';

interface AccountCardProps {
  snap: AccountSnapshot;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onChangeMode: (id: string, mode: AccountMode) => void;
  onPatchSettings: (id: string, patch: Record<string, any>) => void;
  onSendCommand: (id: string, command: Record<string, any>) => void;
}

export const AccountCard: React.FC<AccountCardProps> = ({
  snap,
  isSelected,
  onSelect,
  onChangeMode,
  onPatchSettings,
  onSendCommand
}) => {
  const { account, settings } = snap;
  const m = extractAccountMetrics(snap);

  const boosterValue = m.synced
    ? `${m.freePacks} / ${m.freePacksMax}${m.bonusPacks > 0 ? ` +${m.bonusPacks}` : ''}`
    : '—';
  const boosterSub = !m.synced
    ? 'En attente de synchro'
    : m.isGoldenReady
      ? 'Pack Doré prêt !'
      : m.goldenIn !== null
        ? `Doré dans ${m.goldenIn}${m.nextFreeLabel ? ` · +1: ${m.nextFreeLabel}` : ''}`
        : m.nextFreeLabel
          ? `Prochain : ${m.nextFreeLabel}`
          : `${m.boostersOpened} ouverts`;

  const syncLabel = m.updatedAt
    ? new Date(m.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div
      className="acc-card"
      style={{ borderColor: isSelected ? 'rgba(255,77,46,0.45)' : undefined }}
      onClick={() => onSelect(account.id)}
    >
      <div className="acc-item__row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <span className={`status-dot ${snap.needsLogin ? 'login' : settings.masterEnabled ? 'on' : ''}`} />
          <span className="acc-item__name">{account.name}</span>
          {m.pseudo && <span className="tag">{m.pseudo}</span>}
          {syncLabel && <span className="tag">Sync {syncLabel}</span>}
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            className="btn btn--sm"
            title="Actualiser le snapshot"
            onClick={(e) => {
              e.stopPropagation();
              onSendCommand(account.id, { type: 'km:cmd:refresh' });
            }}
          >
            <RefreshCw size={11} />
          </button>
          <button
            className="btn btn--sm btn--primary"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(account.id);
              onChangeMode(account.id, 'hybrid');
            }}
          >
            <ExternalLink size={11} /> {snap.needsLogin ? 'Se connecter' : 'Hybride'}
          </button>
          <button
            className="btn btn--sm"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(account.id);
              onChangeMode(account.id, 'manual');
            }}
          >
            Manuel
          </button>
        </div>
      </div>

      {snap.needsLogin && (
        <div className="pill pill--warn" style={{ justifyContent: 'space-between' }}>
          <span><ShieldAlert size={12} /> Session Kyara non connectée</span>
          <button
            className="btn btn--sm btn--primary"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(account.id);
              onChangeMode(account.id, 'hybrid');
            }}
          >
            Ouvrir la connexion
          </button>
        </div>
      )}

      <div className="pity-box">
        <div className="pity-box__head">
          <span>Pitié Mythique</span>
          <b style={{ color: m.isPityNear ? 'var(--gold)' : '#d8b4fe' }}>
            {m.synced ? `${m.pity} / ${MYTHIC_PITY_CAP}` : '—'}
            {m.synced && (
              <span className="pity-box__rem">
                {' '}· {m.isPityNear ? 'Seuil imminent !' : `reste ${m.pityRemaining}`}
              </span>
            )}
          </b>
        </div>
        <div className="pity-bar" aria-hidden="true">
          <div
            className={`pity-bar__fill ${m.isPityNear ? 'is-near' : ''}`}
            style={{ width: `${m.synced ? m.pityPct : 0}%` }}
          />
        </div>
      </div>

      <div className="acc-card__stats">
        <div className="stat-mini">
          <span>Chakra</span>
          <b style={{ color: 'var(--gold)' }}>{m.synced ? `${m.chakra.toLocaleString('fr-FR')} ◆` : '—'}</b>
          <small>{m.chakraHeld > 0 ? `+${m.chakraHeld} ◆ en vente` : 'Disponible'}</small>
        </div>
        <div className="stat-mini">
          <span>Boosters</span>
          <b style={{ color: m.isGoldenReady ? 'var(--gold)' : 'var(--cyan)' }}>{boosterValue}</b>
          <small>{boosterSub}</small>
        </div>
        <div className="stat-mini">
          <span>Marché</span>
          <b>{m.synced ? `${m.listingsUsed} / ${m.listingsMax}` : '—'}</b>
          <small>{m.sellableCount > 0 ? `${m.sellableCount} à vendre (${m.sellableNetTotal} ◆)` : `${m.dealsCount} deal(s)`}</small>
        </div>
        <div className="stat-mini">
          <span>Album</span>
          <b>{m.synced ? `${m.completionPct}%` : '—'}</b>
          <small>{m.synced ? `${m.uniqueOwned}/${m.catalogSize} · Ren. ${m.renaissancePct}%` : 'Catalogue'}</small>
        </div>
        <div className="stat-mini">
          <span>Tickets</span>
          <b style={{ color: 'var(--purple)' }}>{m.synced ? `${m.ticketsBalance}` : '—'}</b>
          <small>{m.synced ? `Jour ${m.ticketsToday}/${m.ticketsDayCap} · Sem. ${m.ticketsWeek}/${m.ticketsWeekCap}` : 'Arcade'}</small>
        </div>
        <div className="stat-mini">
          <span>ROI généré</span>
          <b style={{ color: 'var(--green)' }}>+{m.chakraGenerated.toLocaleString('fr-FR')} ◆</b>
          <small>{m.cardsSold} v. · {m.cardsRecycled} rec.{m.claimableMissions > 0 ? ` · ${m.claimableMissions} miss.` : ''}</small>
        </div>
      </div>

      <div className="toggles-grid" onClick={(e) => e.stopPropagation()}>
        {[
          { key: 'masterEnabled', label: 'Autopilot', val: Boolean(settings.masterEnabled) },
          { key: 'autoBoosterEnabled', label: 'Boosters Auto', val: Boolean(settings.autoBoosterEnabled ?? true) },
          { key: 'autoSellEnabled', label: 'Vente Auto', val: Boolean(settings.autoSellEnabled ?? true) },
          { key: 'autoMarketEnabled', label: 'Achats Flips', val: Boolean(settings.autoMarketEnabled) },
          { key: 'autoGamesEnabled', label: 'Salle de Jeux', val: Boolean(settings.autoGamesEnabled ?? true) },
          { key: 'dryRun', label: 'Simulation (Dry-Run)', val: Boolean(settings.dryRun) }
        ].map((item) => (
          <button
            key={item.key}
            className={`toggle-btn ${item.val ? 'is-on' : ''}`}
            onClick={() => onPatchSettings(account.id, { [item.key]: !item.val })}
          >
            <span>{item.label}</span>
            <b>{item.val ? 'ON' : 'OFF'}</b>
          </button>
        ))}
      </div>

      <div className="acc-item__meta" onClick={(e) => e.stopPropagation()}>
        <span>{snap.gamesTabOpen ? '🎮 Salle de Jeux active en arrière-plan' : 'Salle en veille'}</span>
        <button
          className="btn btn--sm"
          onClick={() => onSendCommand(account.id, { type: 'km:cmd:run-games-farm', manual: true })}
        >
          Farmer la Salle
        </button>
      </div>
    </div>
  );
};
