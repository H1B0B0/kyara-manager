import React, { useMemo } from 'react';
import { LogIn } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import { computeConnectionProgress } from './connection-helpers';

interface ConnectionGuideProps {
  accounts: AccountSnapshot[];
  onConnect: (accountId: string) => void;
}

/** Slim single-line banner shown when >=1 account is already connected and additional accounts await login. */
export const ConnectionGuide: React.FC<ConnectionGuideProps> = ({ accounts, onConnect }) => {
  const progress = useMemo(() => computeConnectionProgress(accounts), [accounts]);
  if (progress.connectedCount === 0 || progress.pendingLogin.length === 0) return null;

  return (
    <section className="panel connection-guide" aria-label="Comptes en attente de connexion">
      <div className="panel__head">
        <span style={{ fontSize: 12.5, color: '#ffd699' }}>
          <b>{progress.pendingLogin.length} compte(s) en attente de connexion</b> — ouvre sa fenêtre Kyara pour activer la synchronisation.
        </span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {progress.pendingLogin.map((snap) => (
            <button
              key={snap.account.id}
              type="button"
              className="btn btn--sm btn--primary"
              onClick={() => onConnect(snap.account.id)}
            >
              <LogIn size={12} aria-hidden="true" /> Connecter {snap.account.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
