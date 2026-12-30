import { useDesktopLocale } from './locale';
import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, History, Play, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { AccountSnapshot, AutoTradeConfig, AutoTradeStatus } from '../shared/types';

interface AutoTradeBarProps {
  accounts?: AccountSnapshot[];
  config?: AutoTradeConfig;
  status?: AutoTradeStatus;
  onUpdateConfig: (patch: Partial<AutoTradeConfig>) => void;
  onRunNow: () => void;
}

const ALL_RARITIES = ['C', 'U', 'R', 'E', 'L', 'M'] as const;

function formatTime(locale: string, ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(locale: string, ts: number): string {
  return new Date(ts).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Transparent native strip inside Collections allowing 1-click ON/OFF automated cross-account trades & full transfer ledger. */
export const AutoTradeBar: React.FC<AutoTradeBarProps> = ({
  accounts = [],
  config,
  status,
  onUpdateConfig,
  onRunNow
}) => {
  const { t, locale } = useDesktopLocale();
  const [showOpts, setShowOpts] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const enabled = Boolean(config?.enabled);
  const allowGifts = config?.allowGifts ?? true;
  const protectSister = config?.protectSisterDuplicates ?? true;
  const priorityAccountId = config?.priorityAccountId || '';
  const rarities = config?.rarities ?? [...ALL_RARITIES];
  const safeLimit = config?.safeGiftLimit48h ?? status?.quotaLimit48h ?? 2800;
  const [limitDraft, setLimitDraft] = useState(String(safeLimit));
  useEffect(() => {
    setLimitDraft(String(safeLimit));
  }, [safeLimit]);
  const commitLimitDraft = () => {
    const parsed = Number(limitDraft);
    const clamped = Math.min(3000, Math.max(100, Number.isFinite(parsed) ? Math.round(parsed) : safeLimit));
    setLimitDraft(String(clamped));
    if (clamped !== safeLimit) {
      onUpdateConfig({ safeGiftLimit48h: clamped });
    }
  };
  const used48h = status?.quotaUsed48h ?? 0;
  const quotaPct = safeLimit > 0 ? Math.min(100, Math.round((used48h / safeLimit) * 100)) : 0;

  const swapsCount = status?.pendingSwaps ?? 0;
  const giftsCount = status?.pendingGifts ?? 0;
  const running = Boolean(status?.running);
  const cardsTransferred = status?.cardsTransferredTotal ?? 0;
  const cards24h = status?.cardsTransferred24h ?? 0;
  const valueTotal = status?.valueExchangedTotal ?? 0;
  const protectedCount = status?.protectedDuplicateCount ?? 0;
  const nextFreeLabel = formatTime(locale, status?.nextQuotaFreeAt);
  const history = status?.recentHistory ?? [];
  const statusMessage = status?.lastMessageCode
    ? t(`content.trades.status.${status.lastMessageCode}`, {
        count: (status.lastMessageCount ?? 0).toLocaleString(locale),
        detail: status.lastMessageDetail || t('content.trades.status.unknown')
      })
    : status?.lastMessage;
  const raritySummary = Object.entries(status?.rarityCounts || {}).filter(([, count]) => count > 0);

  const toggleRarity = (r: string) => {
    const has = rarities.includes(r);
    const next = has ? rarities.filter((x) => x !== r) : [...rarities, r];
    if (next.length === 0) return;
    onUpdateConfig({ rarities: next });
  };

  return (
    <div className="autotrade-strip" aria-label={t('content.trades.label')}>
      <div className="autotrade-strip__top">
        <div className="autotrade-strip__left">
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            className={`master-switch ${enabled ? 'is-on' : ''}`}
            onClick={() => onUpdateConfig({ enabled: !enabled })}
          >
            <span className="master-switch__track" aria-hidden="true">
              <span className="master-switch__thumb" />
            </span>
            <span>{t('content.trades.title')} {enabled ? t('content.trades.active') : t('content.trades.disabled')}</span>
          </button>

          <span className="autotrade-meta mono-num">
            <ArrowLeftRight size={12} aria-hidden="true" />
            {t('content.trades.counts', { swaps: swapsCount.toLocaleString(locale), gifts: giftsCount.toLocaleString(locale) })}
          </span>

          <div className="autotrade-quota" title={t('content.trades.quotaHint')}>
            <span className="mono-num">
              {t('content.trades.quota')} {used48h.toLocaleString(locale)} / {safeLimit.toLocaleString(locale)} ◆
              {nextFreeLabel ? t('content.trades.nextQuota', { time: nextFreeLabel }) : ''}
            </span>
            <div className="autotrade-quota__bar">
              <div className="autotrade-quota__fill" style={{ width: `${quotaPct}%` }} />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn--sm ${showHistory ? 'btn--primary' : 'btn--ghost'}`}
            aria-expanded={showHistory}
            onClick={() => setShowHistory((v) => !v)}
          >
            <History size={12} aria-hidden="true" /> {t('content.trades.history', { count: history.length.toLocaleString(locale) })}
          </button>
          <button
            type="button"
            className="btn btn--sm btn--ghost"
            aria-expanded={showOpts}
            onClick={() => setShowOpts((v) => !v)}
          >
            <SlidersHorizontal size={12} aria-hidden="true" /> {t('content.trades.options')}
          </button>
          <button
            type="button"
            className="btn btn--sm btn--primary"
            disabled={running || !rarities.length || swapsCount + giftsCount === 0}
            onClick={onRunNow}
          >
            <Play size={11} aria-hidden="true" /> {running ? t('content.trades.running') : t('content.trades.run')}
          </button>
        </div>
      </div>

      <div className="autotrade-status-line">
        <span>{t('trades.scopeNote')}</span>
      </div>
      <div className="autotrade-kpi-row">
        <span className="autotrade-kpi mono-num">
          <b>{cardsTransferred.toLocaleString(locale)}</b> {t('content.trades.transferred')}
          {cards24h > 0 && <small> · +{cards24h.toLocaleString(locale)} / 24h</small>}
        </span>
        <span className="autotrade-kpi mono-num">
          {t('content.trades.value')} <b style={{ color: 'var(--gold)' }}>{valueTotal.toLocaleString(locale)} ◆</b>
        </span>
        <span className="autotrade-kpi mono-num" title={t('content.trades.shieldHint')}>
          <ShieldCheck size={12} color={protectSister ? 'var(--ok)' : 'var(--dim)'} aria-hidden="true" />
          {t('content.trades.shield')} <b>{protectSister ? t('content.trades.protected', { count: protectedCount.toLocaleString(locale) }) : t('content.trades.off')}</b>
        </span>
        {raritySummary.length > 0 && (
          <span className="autotrade-kpi mono-num">
            {raritySummary.map(([r, count]) => `${count.toLocaleString(locale)}${r}`).join(' · ')}
          </span>
        )}
      </div>

      {statusMessage && (
        <div className="autotrade-status-line">
          <span>{statusMessage}</span>
          {(status?.deferredByQuota ?? 0) > 0 && (
            <span style={{ color: 'var(--warn)' }}>
              {t('content.trades.deferred', { count: status?.deferredByQuota?.toLocaleString(locale) ?? 0 })}
            </span>
          )}
        </div>
      )}

      {showHistory && (
        <div className="autotrade-history">
          {history.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--mut)', padding: '4px 0' }}>
              {t('content.trades.noHistory')}
            </div>
          ) : (
            history.slice(0, 30).map((item) => (
              <div key={item.id} className="autotrade-history__row">
                <span className={`tag tag--${item.cardRarity}`}>{item.cardRarity}</span>
                <span className="autotrade-history__cards">
                  {item.kind === 'swap' ? (
                    <>
                      <b>{item.cardName}</b> ⇄ <b>{item.receivedCardName}</b>
                    </>
                  ) : (
                    <b>{item.cardName}</b>
                  )}
                </span>
                <span className="autotrade-history__route">
                  {item.fromAccountName} {item.kind === 'swap' ? '⇄' : '→'} {item.toAccountName}
                </span>
                <span className="pill" style={{ fontSize: 10 }}>
                  {item.kind === 'swap' ? t('content.trades.swap') : t('content.trades.gift', { count: item.counterChakra.toLocaleString(locale) })}
                </span>
                <span className="mono-num" style={{ color: 'var(--gold)', fontSize: 11 }}>
                  {item.estimatedValue.toLocaleString(locale)} ◆
                </span>
                <span className="mono-num" style={{ color: 'var(--mut)', fontSize: 10.5 }}>
                  {formatDateTime(locale, item.ts)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {showOpts && (
        <div className="autotrade-opts">
          <label className="autotrade-check">
            <input
              type="checkbox"
              checked={allowGifts}
              onChange={(e) => onUpdateConfig({ allowGifts: e.target.checked })}
            />
            <span>{t('content.trades.allowGifts')}</span>
          </label>

          <label className="autotrade-check">
            <input
              type="checkbox"
              checked={protectSister}
              onChange={(e) => onUpdateConfig({ protectSisterDuplicates: e.target.checked })}
            />
            <span>{t('content.trades.protect')}</span>
          </label>

          {accounts.length >= 2 && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--mut)' }}>
              <span>{t('content.trades.mode')}</span>
              <select
                className="cockpit-drawer__select"
                value={priorityAccountId}
                onChange={(e) => onUpdateConfig({ priorityAccountId: e.target.value || null })}
              >
                <option value="">{t('content.trades.balanced')}</option>
                {accounts.map((a) => (
                  <option key={a.account.id} value={a.account.id}>
                    {t('content.trades.priority', { name: a.account.name })}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--mut)' }}>{t('content.trades.rarities')}</span>
            <div className="segmented-control">
              {ALL_RARITIES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={rarities.includes(r)}
                  className={`seg-btn ${rarities.includes(r) ? 'is-active' : ''}`}
                  onClick={() => toggleRarity(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--mut)' }}>
            <span>{t('content.trades.cap')}</span>
            <input
              type="number"
              min={100}
              max={3000}
              step={100}
              className="cockpit-drawer__select mono-num"
              style={{ width: 82 }}
              value={limitDraft}
              onChange={(e) => setLimitDraft(e.target.value)}
              onBlur={commitLimitDraft}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitLimitDraft();
                }
              }}
            />
            <span>◆</span>
          </label>
        </div>
      )}
    </div>
  );
};
