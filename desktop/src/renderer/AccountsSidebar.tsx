import React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import { normalizeKyaraAssetUrl } from './dashboard-metrics';

interface AccountsSidebarProps {
  accounts: AccountSnapshot[];
  selectedAccountId: string | null;
  onAddAccount: () => void;
  onSelectAccount: (id: string) => void;
  onConnectAccount: (id: string) => void;
  onRenameAccount: (acc: { id: string; name: string }) => void;
  onRequestDeleteAccount: (acc: { id: string; name: string }) => void;
}

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #ff5c39, #fbbf24)',
  'linear-gradient(135deg, #38bdf8, #818cf8)',
  'linear-gradient(135deg, #34d399, #2dd4bf)',
  'linear-gradient(135deg, #a78bfa, #f472b6)'
];

function pickAvatarGradient(label: string): string {
  let sum = 0;
  for (let i = 0; i < label.length; i += 1) sum += label.charCodeAt(i);
  return AVATAR_GRADIENTS[sum % AVATAR_GRADIENTS.length];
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
          const avatarUrl = normalizeKyaraAssetUrl(
            dashboard?.me?.avatar || (dashboard?.me as any)?.avatarUrl || dashboard?.me?.discord?.avatar
          );
          const initial = (account.name || 'K').trim().charAt(0).toUpperCase();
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
                  <span
                    className="rail-avatar"
                    style={avatarUrl ? undefined : { background: pickAvatarGradient(account.name) }}
                  >
                    {avatarUrl ? <img src={avatarUrl} alt="" /> : initial}
                  </span>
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
