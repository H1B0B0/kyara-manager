import { useDesktopLocale } from './locale';
import React, { useMemo } from 'react';
import { Pause, Pencil, PictureInPicture2, Play, Plus, Trash2, Users } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import { accountAvatarColor, aggregateMetrics, extractAccountMetrics } from './dashboard-metrics';

interface AccountsSidebarProps {
  accounts: AccountSnapshot[];
  selectedAccountId: string | null;
  accountScope: 'all' | 'single';
  activeCount: number;
  onAddAccount: () => void;
  onSelectAllAccounts: () => void;
  onSelectAccount: (id: string) => void;
  canShowOverview: boolean;
  onRenameAccount: (acc: { id: string; name: string }) => void;
  onRequestDeleteAccount: (acc: { id: string; name: string }) => void;
  onToggleAll: () => void;
  onToggleMiniMode: () => void;
}

/** The scope selector remains available while playing in the live view. */
export const AccountsSidebar: React.FC<AccountsSidebarProps> = ({
  accounts,
  selectedAccountId,
  accountScope,
  activeCount,
  onAddAccount,
  onSelectAllAccounts,
  onSelectAccount,
  canShowOverview,
  onRenameAccount,
  onRequestDeleteAccount,
  onToggleAll,
  onToggleMiniMode
}) => {
  const { t, locale } = useDesktopLocale();
  const totals = useMemo(() => aggregateMetrics(accounts), [accounts]);
  if (accounts.length < 2) return null;

  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent);

  return (
    <aside className="rail" aria-label={t('sidebar.list')}>
      <div className="rail__list">
        <div className="rail__caption">{t('sidebar.connected')}</div>

        <div className={`acc-item ${canShowOverview && accountScope === 'all' ? 'is-selected' : ''}`}>
          <button
            type="button"
            className="acc-item__select"
            aria-current={canShowOverview && accountScope === 'all' ? 'true' : undefined}
            onClick={onSelectAllAccounts}
          >
            <span className="rail-all-icon"><Users size={18} aria-hidden="true" /></span>
            <span className="acc-item__text">
              <span className="acc-item__name">{t('sidebar.all')}</span>
              <span className="acc-item__sub mono-num">
                {totals.totalChakra.toLocaleString(locale)} ◆ · {t('sidebar.activeCount', { active: activeCount, total: accounts.length })}
              </span>
            </span>
          </button>
        </div>

        {accounts.map((snap) => {
          const { account, settings } = snap;
          const m = extractAccountMetrics(snap);
          const isSel = (!canShowOverview || accountScope === 'single') && selectedAccountId === account.id;
          const avatarUrl = m.avatar;
          const initial = (account.name || 'K').trim().charAt(0).toUpperCase();
          const chakraStr = snap.needsLogin
            ? t('sidebar.login')
            : m.synced
              ? `${m.chakra.toLocaleString(locale)} ◆ · ${m.freePacks}/${m.freePacksMax}`
              : t('sidebar.sync');

          return (
            <div key={account.id} className={`acc-item ${isSel ? 'is-selected' : ''}`}>
              <button
                type="button"
                className="acc-item__select"
                aria-current={isSel ? 'true' : undefined}
                title={account.name + ' · ' + t(snap.needsLogin ? 'sidebar.login' : `sidebar.${account.mode}`)}
                onClick={() => onSelectAccount(account.id)}
              >
                <span
                  className="rail-avatar"
                  style={avatarUrl ? undefined : { background: accountAvatarColor(account.name) }}
                >
                  {avatarUrl ? <img src={avatarUrl} alt="" className="rail-avatar__img" onError={(e) => { e.currentTarget.hidden = true; }} /> : initial}
                  <span
                    className={`rail-avatar__dot ${snap.needsLogin ? 'login' : settings.masterEnabled && account.mode !== 'manual' ? 'on' : ''}`}
                    aria-hidden="true"
                  />
                </span>
                <span className="acc-item__text">
                  <span className="acc-item__name">{account.name}</span>
                  <span className={`acc-item__sub mono-num ${snap.needsLogin ? 'rail-login-pill' : ''}`}>
                    {chakraStr}
                  </span>
                </span>
              </button>

              <div className="acc-item__right">
                <div className="acc-item__actions">
                  <button
                    type="button"
                    className="btn btn--sm btn--subtle"
                    aria-label={t('sidebar.rename', { name: account.name })}
                    title={t('sidebar.rename', { name: account.name })}
                    onClick={() => onRenameAccount({ id: account.id, name: account.name })}
                  >
                    <Pencil size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    aria-label={t('sidebar.remove', { name: account.name })}
                    title={t('sidebar.remove', { name: account.name })}
                    onClick={() => onRequestDeleteAccount({ id: account.id, name: account.name })}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rail__footer">
        <button type="button" className="btn btn--block" onClick={onToggleAll}
          title={t(activeCount > 0 ? 'top.pauseAll' : 'top.resumeAll')}>
          {activeCount > 0 ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {t(activeCount > 0 ? 'sidebar.pauseAll' : 'sidebar.resumeAll')}
        </button>
        <button type="button" className="btn btn--block btn--subtle" onClick={onAddAccount}>
          <Plus size={13} aria-hidden="true" /> {t('sidebar.add')}
        </button>
        <button
          type="button"
          className="btn btn--block btn--subtle"
          onClick={onToggleMiniMode}
          title={t('sidebar.miniHint')}
        >
          <PictureInPicture2 size={13} aria-hidden="true" /> {t('sidebar.mini', { shortcut: isMac ? '⌘M' : 'Ctrl M' })}
        </button>
      </div>
    </aside>
  );
};
