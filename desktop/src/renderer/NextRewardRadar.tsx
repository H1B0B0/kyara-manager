import { ArrowRight, Gift, Layers, ListChecks, Store, Ticket } from 'lucide-react';
import type { AccountSnapshot } from '../shared/types';
import { extractAccountMetrics } from './dashboard-metrics';
import { useDesktopLocale } from './locale';

interface Props {
  account: AccountSnapshot;
  onOpenCollections: () => void;
}

/** Supplement the selected account's controls with progress specific to that account. */
export function NextRewardRadar({ account, onOpenCollections }: Props) {
  const { t, locale } = useDesktopLocale();
  const m = extractAccountMetrics(account);
  if (!m.synced || account.needsLogin || account.isGuest) return null;
  const golden = m.goldenIn === null ? null : m.isGoldenReady
    ? t('content.radar.ready')
    : t('content.radar.inPacks', { count: m.goldenIn });
  return (
    <aside className="dashboard-progress">
      <h2>{t('content.dashboard.progress')}</h2>
      {m.catalogSize > 0 && <div className="dashboard-album">
        <span>
          <Layers size={15} aria-hidden="true" />{t('content.radar.collections')}
          <b>{m.uniqueOwned.toLocaleString(locale)} / {m.catalogSize.toLocaleString(locale)}</b>
        </span>
        <progress value={m.uniqueOwned} max={Math.max(1, m.catalogSize)} aria-label={t('content.radar.collections')} />
      </div>}
      <dl>
        {golden && <div>
          <dt><Gift size={15} aria-hidden="true" />{t('content.radar.golden')}</dt>
          <dd>{golden}</dd>
        </div>}
        <div>
          <dt><Store size={15} aria-hidden="true" />{t('content.dashboard.listings')}</dt>
          <dd>{m.listingsUsed} / {m.listingsMax}</dd>
        </div>
        {account.dashboard?.arcade && <div>
          <dt><Ticket size={15} aria-hidden="true" />{t('content.dashboard.arcade')}</dt>
          <dd>{m.ticketsBalance.toLocaleString(locale)}</dd>
        </div>}
        <div>
          <dt><ListChecks size={15} aria-hidden="true" />{t('content.dashboard.rewards')}</dt>
          <dd>{m.claimableMissions.toLocaleString(locale)}</dd>
        </div>
      </dl>
      <button type="button" className="dashboard-link" onClick={onOpenCollections}>
        {t('top.collection')} <ArrowRight size={15} aria-hidden="true" />
      </button>
    </aside>
  );
}
