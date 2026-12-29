import { useDesktopLocale } from './locale';
import React, { useMemo } from 'react';
import { Pencil, PictureInPicture2, Plus, Trash2 } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import { aggregateMetrics, extractAccountMetrics, normalizeKyaraAssetUrl } from './dashboard-metrics';

interface AccountsSidebarProps {
  accounts: AccountSnapshot[];
  selectedAccountId: string | null;
  accountScope: 'all' | 'single';
  activeCount: number;
  onAddAccount: () => void;
  onSelectAllAccounts: () => void;
  onSelectAccount: (id: string) => void;
  selectDisconnected?: boolean;
  onConnectAccount: (id: string) => void;
  onRenameAccount: (acc: { id: string; name: string }) => void;
  onRequestDeleteAccount: (acc: { id: string; name: string }) => void;
  onToggleMiniMode: () => void;
}

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #FF4D2E, #8F1D14)',
  'linear-gradient(135deg, #2563EB, #0EA5E9)',
  'linear-gradient(135deg, #16A34A, #2DD4BF)',
  'linear-gradient(135deg, #9333EA, #EC4899)'
];

function pickAvatarGradient(label: string): string {
  let sum = 0;
  for (let i = 0; i < label.length; i += 1) sum += label.charCodeAt(i);
  return AVATAR_GRADIENTS[sum % AVATAR_GRADIENTS.length];
}

/** 10/10 Spacious left accounts rail with aggregate overview toggle, avatars, and bottom quick actions. */
export const AccountsSidebar: React.FC<AccountsSidebarProps> = ({
  accounts,
  selectedAccountId,
  accountScope,
  activeCount,
  onAddAccount,
  onSelectAllAccounts,
  onSelectAccount,
  selectDisconnected = false,
  onConnectAccount,
  onRenameAccount,
  onRequestDeleteAccount,
  onToggleMiniMode
}) => {
  const { t, locale } = useDesktopLocale();
  const totals = useMemo(() => aggregateMetrics(accounts), [accounts]);
  if (accounts.length < 2) return null;

  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent);
  const firstTwo = accounts.slice(0, 2);
  const canShowOverview = accounts.find(({ account }) => account.id === selectedAccountId)?.account.mode === 'silent';

  return (
    <aside className="rail" aria-label={t('sidebar.list')}>
      <div className="rail__list">
        <div className="rail__caption">{t('sidebar.connected')}</div>

        {canShowOverview && <div className={`acc-item ${accountScope === 'all' ? 'is-selected' : ''}`}>
          <button
            type="button"
            className="acc-item__select"
            aria-current={accountScope === 'all' ? 'true' : undefined}
            onClick={onSelectAllAccounts}
          >
            <span className="rail-pair-avatars" aria-hidden="true">
              {firstTwo.map((snap) => {
                const av = normalizeKyaraAssetUrl(
                  snap.dashboard?.me?.avatar ||
                    (snap.dashboard?.me as any)?.avatarUrl ||
                    snap.dashboard?.me?.discord?.avatar
                );
                const init = (snap.account.name || 'K').trim().charAt(0).toUpperCase();
                return (
                  <span
                    key={snap.account.id}
                    className="rail-avatar rail-avatar--sm"
                    style={av ? undefined : { background: pickAvatarGradient(snap.account.name) }}
                  >
                    {av ? <img src={av} alt="" className="rail-avatar__img" onError={(e) => { e.currentTarget.hidden = true; }} /> : init}
                  </span>
                );
              })}
            </span>
            <span className="acc-item__text">
              <span className="acc-item__name">{t('sidebar.all')}</span>
              <span className="acc-item__sub mono-num">
                {totals.totalChakra.toLocaleString(locale)} ◆ · {t('sidebar.activeCount', { active: activeCount, total: accounts.length })}
              </span>
            </span>
          </button>
        </div>}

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
                title={snap.needsLogin && !selectDisconnected ? t('sidebar.openLogin') : undefined}
                onClick={() => {
                  if (snap.needsLogin && !selectDisconnected) onConnectAccount(account.id);
                  else onSelectAccount(account.id);
                }}
              >
                <span
                  className="rail-avatar"
                  style={avatarUrl ? undefined : { background: pickAvatarGradient(account.name) }}
                >
                  {avatarUrl ? <img src={avatarUrl} alt="" className="rail-avatar__img" onError={(e) => { e.currentTarget.hidden = true; }} /> : initial}
                  <span
                    className={`rail-avatar__dot ${snap.needsLogin ? 'login' : settings.masterEnabled ? 'on' : ''}`}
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
                <span
                  className={`acc-mode-pill ${
                    account.mode === 'hybrid'
                      ? 'acc-mode-pill--hybrid'
                      : account.mode === 'manual'
                        ? 'acc-mode-pill--manual'
                        : ''
                  }`}
                >
                  {t(`sidebar.${account.mode}`)}
                </span>
                <div className="acc-item__actions">
                  <button
                    type="button"
                    className="btn btn--sm btn--subtle"
                    aria-label={t('sidebar.rename', { name: account.name })}
                    title={t('sidebar.rename', { name: account.name })}
                    onClick={() => onRenameAccount({ id: account.id, name: account.name })}
                  >
                    <Pencil size={11} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    aria-label={t('sidebar.remove', { name: account.name })}
                    title={t('sidebar.remove', { name: account.name })}
                    onClick={() => onRequestDeleteAccount({ id: account.id, name: account.name })}
                  >
                    <Trash2 size={11} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rail__footer">
        <button type="button" className="btn btn--block" onClick={onAddAccount}>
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
