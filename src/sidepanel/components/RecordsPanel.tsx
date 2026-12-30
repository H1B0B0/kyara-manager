import { ArrowUpRight, Disc3 } from 'lucide-react';
import type { DashboardState } from '../../types/kyara';
import { formatNumber, getLanguage, t } from '../../lib/i18n';

interface Props {
  sounds?: DashboardState['sounds'];
  event?: DashboardState['soundEvent'];
  onToast: (message: string) => void;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString(getLanguage(), {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}

export function RecordsPanel({ sounds, event, onToast }: Props) {
  const now = Date.now();
  if (!sounds && !(event && Date.parse(event.counterUntil) > now)) return null;
  const open = async () => {
    try {
      await chrome.tabs.create({ url: 'https://kyara.games/sons' });
    } catch {
      onToast(t('recordsError'));
    }
  };
  const counter = sounds?.counter && Date.parse(sounds.counterUntil) > now;
  const drops = sounds?.drops && Date.parse(sounds.end) > now;
  return (
    <section className="km-records" aria-label="Kyara Records">
      <div className="km-records__head">
        <Disc3 size={24} aria-hidden="true" />
        <h3>Kyara Records</h3>
        <button type="button" className="btn btn--ghost btn--xs" onClick={open} aria-label={t('recordsOpen')} title={t('recordsOpen')}>
          {t('panelBoostersOpen')} <ArrowUpRight size={14} aria-hidden="true" />
        </button>
      </div>
      {!sounds ? <p>{t('recordsUnavailable')}</p> : (
        <>
          <div className="km-records__counts">
            <div>
              <span>{t('recordsOwned')}</span>
              <strong>{formatNumber(sounds.owned)} <small>/ {formatNumber(sounds.total)}</small></strong>
            </div>
            <div>
              <span>{t('recordsNotes')}</span>
              <strong>{formatNumber(sounds.notes)} ♪</strong>
            </div>
          </div>
          <progress aria-label={t('recordsOwned')} max={sounds.total} value={sounds.owned} />
          {drops && <p>{t('recordsChance', {
            pct: formatNumber(sounds.chance, { style: 'percent', maximumFractionDigits: 2 }),
            date: formatDate(sounds.end)
          })}</p>}
          {counter && <p>{t('recordsCounter', { date: formatDate(sounds.counterUntil) })}</p>}
          {sounds.profile && <p>{t('recordsProfile')} · {sounds.profile.title} — {sounds.profile.artist}</p>}
          {sounds.tiers && (
            <details>
              <summary>{t('recordsDetails')}</summary>
              <table>
                <thead>
                  <tr><th scope="col">{t('recordsOwned')}</th>{counter && <th scope="col">{t('recordsCost')}</th>}{drops && <th scope="col">{t('recordsDuplicate')}</th>}</tr>
                </thead>
                <tbody>
                  {(['L', 'R', 'C'] as const).map((tier) => {
                    const row = sounds.tiers?.[tier];
                    return row && (
                      <tr key={tier}>
                        <th scope="row">{t('records' + tier)} <small>{formatNumber(row.owned)} / {formatNumber(row.total)}</small></th>
                        {counter && <td>{row.price == null ? '—' : formatNumber(row.price) + ' ♪'}</td>}
                        {drops && <td>{row.duplicateNotes == null ? '—' : '+' + formatNumber(row.duplicateNotes) + ' ♪'}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </details>
          )}
        </>
      )}
    </section>
  );
}
