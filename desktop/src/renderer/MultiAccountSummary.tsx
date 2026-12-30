import { useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronRight, Gem, Gift, ListChecks, RefreshCw, Store } from 'lucide-react';
import type { AccountSnapshot, AutoTradeStatus, SharedHubStats } from '../shared/types';
import { aggregateMetrics, extractAccountMetrics } from './dashboard-metrics';
import { useDesktopLocale } from './locale';

interface SummaryProps {
  accounts: AccountSnapshot[];
  onOpenReadyBoosters: () => Promise<void>;
  onSyncScope: () => Promise<void>;
}

/** Counts shown for the current scope always exclude expired and unlinked sessions. */
export function MultiAccountSummary({ accounts, onOpenReadyBoosters, onSyncScope }: SummaryProps) {
  const { t, locale } = useDesktopLocale();
  const [pending, setPending] = useState<'open' | 'sync' | null>(null);
  const [failed, setFailed] = useState(false);
  const synced = useMemo(() => accounts.filter((a) =>
    !a.needsLogin && !a.isGuest && a.dashboard?.authenticated && a.dashboard.me
  ), [accounts]);
  const totals = useMemo(() => aggregateMetrics(synced), [synced]);
  const multi = accounts.length > 1;
  const canSync = accounts.some((a) => !a.needsLogin && !a.isGuest && !a.busy);
  const canOpen = synced.some((a) => {
    if (a.busy) return false;
    const m = extractAccountMetrics(a);
    const reserve = Number(a.settings?.autoBoosterReserveFree) || 0;
    return m.freePacks > reserve || (a.settings?.autoOpenUseBonusPacks && (
      m.bonusPacks > 0 || a.dashboard?.boosters?.all?.some((p: { autoOpenableFreeCount?: number }) =>
        (p.autoOpenableFreeCount ?? 0) > 0
      )
    ));
  });
  const run = async (action: 'open' | 'sync') => {
    if (pending) return;
    setPending(action);
    setFailed(false);
    try {
      await (action === 'open' ? onOpenReadyBoosters() : onSyncScope());
    } catch {
      setFailed(true);
    } finally {
      setPending(null);
    }
  };

  if (!accounts.length) return null;
  const latest = Math.max(...synced.map((a) => Number(a.dashboard?.updatedAt || 0)));
  const lastSync = Number.isFinite(latest) && latest > 0
    ? t('content.dashboard.lastSync', {
        time: new Date(latest).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      })
    : t('content.summary.syncPending');
  const metrics = [
    { icon: Gem, label: t('content.dashboard.balance'), value: totals.totalChakra, unit: '◆' },
    { icon: Gift, label: t('content.account.freePacks'), value: totals.totalFreePacks, unit: '/ ' + totals.totalFreeMax.toLocaleString(locale) },
    { icon: Store, label: t('content.dashboard.listings'), value: totals.totalListingsUsed },
    { icon: ListChecks, label: t('content.dashboard.rewards'), value: totals.totalClaimableMissions }
  ];

  return (
    <header className="dashboard-head">
      <div className="dashboard-heading">
        <div className="dashboard-heading__name">
          <h1>{multi ? t('content.dashboard.overview') : accounts[0].account.name}</h1>
          <p role={failed ? 'alert' : undefined}>
            {failed ? t('content.dashboard.error') : (
              <>
                {multi && <>{t('content.dashboard.accounts', { count: synced.length, total: accounts.length })} · </>}
                {lastSync}
              </>
            )}
          </p>
        </div>
        <div className="dashboard-actions" aria-busy={Boolean(pending)}>
          <button type="button" className="btn" onClick={() => void run('sync')}
            title={t('content.summary.syncHint')} disabled={!canSync || Boolean(pending)}>
            <RefreshCw size={15} aria-hidden="true" className={pending === 'sync' ? 'km-spin-once' : undefined} />
            {t(pending === 'sync' ? 'content.dashboard.syncing' : 'content.summary.sync')}
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void run('open')}
            title={t('content.summary.packsHint')} disabled={!canOpen || Boolean(pending)}>
            <Gift size={16} aria-hidden="true" />
            {t(pending === 'open' ? 'content.dashboard.opening' : 'content.dashboard.open')}
          </button>
        </div>
      </div>
      {multi && synced.length > 0 && (
        <dl className="dashboard-metrics">
          {metrics.map(({ icon: Icon, label, value, unit }) => (
            <div key={label}>
              <dt><Icon size={15} aria-hidden="true" />{label}</dt>
              <dd>{value.toLocaleString(locale)}{unit && <small>{unit}</small>}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}

interface TradeProps {
  accounts: AccountSnapshot[];
  sharedHub?: SharedHubStats;
  autoTradeStatus?: AutoTradeStatus;
  onRunAutoTrades: () => void;
  onOpenDetails: () => void;
}

export function TradeSummary({ accounts, sharedHub, autoTradeStatus, onRunAutoTrades, onOpenDetails }: TradeProps) {
  const { t, locale } = useDesktopLocale();
  const ready = accounts.filter((a) => a.dashboard?.authenticated && !a.needsLogin && !a.isGuest && !a.busy).length;
  const running = Boolean(autoTradeStatus?.running);
  const details = [
    sharedHub && t('content.summary.saved', { count: sharedHub.hits.toLocaleString(locale) }),
    sharedHub && t('content.summary.protectedListings', { count: sharedHub.selfUndercutPrevented.toLocaleString(locale) }),
    autoTradeStatus && t('content.summary.transferCounts', {
      count: (autoTradeStatus.cardsTransferredTotal ?? autoTradeStatus.completedTotal).toLocaleString(locale),
      protected: (autoTradeStatus.protectedDuplicateCount ?? 0).toLocaleString(locale)
    })
  ].filter(Boolean);
  return (
    <section className="dashboard-trades" aria-label={t('content.dashboard.trades')}>
      <ArrowLeftRight size={18} aria-hidden="true" />
      <div title={details.join('\n')}>
        <h2>{t('content.dashboard.trades')}</h2>
        <p>{autoTradeStatus ? t('content.dashboard.pending', {
          swaps: autoTradeStatus.pendingSwaps.toLocaleString(locale),
          gifts: autoTradeStatus.pendingGifts.toLocaleString(locale)
        }) : t('content.summary.syncPending')}</p>
      </div>
      <div className="dashboard-actions">
        <button type="button" className="btn" onClick={onRunAutoTrades} disabled={running || ready < 2}>
          {t(running ? 'content.trades.running' : 'content.dashboard.runTrades')}
        </button>
        <button type="button" className="dashboard-link" onClick={onOpenDetails}>
          {t('content.dashboard.manage')} <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
