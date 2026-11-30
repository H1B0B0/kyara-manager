import React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';

interface AccountsSidebarProps {
  accounts: AccountSnapshot[];
  selectedAccountId: string | null;
  onAddAccount: () => void;
  onSelectAccount: (id: string) => void;
  onConnectAccount: (id: string) => void;
  onRenameAccount: (acc: { id: string; name: string }) => void;
  onRequestDeleteAccount: (acc: { id: string; name: string }) => void;
}

const MODE_LABELS: Record<string, string> = {
  silent: 'Arrière-plan',
  hybrid: 'Kyara ouvert',
  manual: 'Jeu libre'
};

/** Left vault roster displayed automatically when managing 2 or more Kyara accounts. */
export const AccountsSidebar: React.FC<AccountsSidebarProps> = ({
  accounts,
  selectedAccountId,
  onAddAccount,
  onSelectAccount,
  onConnectAccount,
  onRenameAccount,
  onRequestDeleteAccount
}) => {
  if (accounts.length < 2) return null;

  return (
    <aside className="rail" aria-label="Liste des comptes">
      <div className="rail__head">
        <span>Comptes ({accounts.length})</span>
        <button type="button" className="btn btn--sm btn--primary" onClick={onAddAccount}>
          <Plus size={12} aria-hidden="true" /> Ajouter
        </button>
      </div>

      <div className="rail__list">
        {accounts.map((snap) => {
          const { account, settings, dashboard } = snap;
          const isSel = selectedAccountId === account.id;
          return (
            <div key={account.id} className={`acc-item ${isSel ? 'is-selected' : ''}`}>
              <div className="acc-item__row">
                <button
                  type="button"
                  className="acc-item__select"
                  aria-current={isSel ? 'true' : undefined}
                  title={snap.needsLogin ? 'Cliquer pour ouvrir la connexion Kyara' : undefined}
                  onClick={() => {
                    if (snap.needsLogin) onConnectAccount(account.id);
                    else onSelectAccount(account.id);
                  }}
                >
                  <span className={`status-dot ${snap.needsLogin ? 'login' : settings.masterEnabled ? 'on' : ''}`} />
                  <span className="acc-item__name">{account.name}</span>
                </button>

                <div className="acc-item__actions">
                  <button
                    type="button"
                    className="btn btn--sm"
                    aria-label={`Renommer ${account.name}`}
                    title={`Renommer ${account.name}`}
                    onClick={() => onRenameAccount({ id: account.id, name: account.name })}
                  >
                    <Pencil size={11} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    aria-label={`Supprimer ${account.name}`}
                    title={`Supprimer ${account.name}`}
                    onClick={() => onRequestDeleteAccount({ id: account.id, name: account.name })}
                  >
                    <Trash2 size={11} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="acc-item__meta">
                <span className={`tag tag--${account.mode}`}>{MODE_LABELS[account.mode] || account.mode}</span>
                <span className="mono-num">
                  {snap.needsLogin ? (
                    <span className="rail-login-pill">Se connecter →</span>
                  ) : dashboard?.me?.chakra !== undefined ? (
                    `${Number(dashboard.me.chakra).toLocaleString('fr-FR')} ◆`
                  ) : (
                    'Synchro…'
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
