import { t } from '../../../lib/i18n';
import React, { useEffect, useMemo, useState } from 'react';
import type { BatchMissingPreview, Rarity } from '../../../types/kyara';
import type { KyaraSettings } from '../../../types/settings';
import { RarityPill } from '../common/RarityPill';
import { sendCommand } from '../../hooks/useDashboard';

export interface BatchBuyPanelProps {
  userChakra: number;
  settings: KyaraSettings;
  initialRarity?: Rarity | 'RENAISSANCE';
  initialQty?: number;
  seriesContext?: { series: string; characterIds: number[] } | null;
  onClearSeriesContext?: () => void;
  onToast: (msg: string) => void;
  onRefresh: () => void;
}

const DEFAULT_MAX_PRICES: Record<Rarity, number> = { C: 5, U: 6, R: 10, E: 35, L: 140, M: 600 };

const getRarityOptions = (): Array<{ value: Rarity | 'RENAISSANCE'; label: string }> => [
  { value: 'RENAISSANCE', label: t('panelBatchBuyFocus') }, { value: 'C', label: 'C' }, { value: 'U', label: 'U' },
  { value: 'R', label: 'R' }, { value: 'E', label: 'E' }, { value: 'L', label: 'L' }, { value: 'M', label: 'M' }
];

const QTY_PRESETS = [10, 25, 50, 100];

const getDefaultMaxPrice = (target: Rarity | 'RENAISSANCE', settings: KyaraSettings): number => {
  const map = settings.batchBuyDefaultMaxPrice || {};
  if (target === 'RENAISSANCE') {
    const focus = settings.renaissanceTargetRarities || ['C', 'U', 'R'];
    const prices = focus.map((r) => map[r] ?? DEFAULT_MAX_PRICES[r]);
    return prices.length > 0 ? Math.max(...prices) : 6;
  }
  return map[target] ?? DEFAULT_MAX_PRICES[target];
};

const SearchIcon: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const BagIcon: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" />
  </svg>
);

const CloseIcon: React.FC = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const BatchBuyPanel: React.FC<BatchBuyPanelProps> = ({
  userChakra, settings, initialRarity, initialQty, seriesContext, onClearSeriesContext, onToast, onRefresh
}) => {
  const [rarity, setRarity] = useState<Rarity | 'RENAISSANCE'>(initialRarity || 'RENAISSANCE');
  const [qty, setQty] = useState<number>(initialQty || 25);
  const [maxUnitPrice, setMaxUnitPrice] = useState<number>(() => getDefaultMaxPrice(initialRarity || 'RENAISSANCE', settings));
  const [customPriceEdited, setCustomPriceEdited] = useState(false);
  const [maxTotalBudget, setMaxTotalBudget] = useState<string>('');
  const [useReserve, setUseReserve] = useState(false);
  const [preview, setPreview] = useState<BatchMissingPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    if (!customPriceEdited) {
      setMaxUnitPrice(getDefaultMaxPrice(rarity, settings));
    }
  }, [rarity, settings.batchBuyDefaultMaxPrice, settings.renaissanceTargetRarities, customPriceEdited]);

  useEffect(() => {
    if (initialRarity) {
      setRarity(initialRarity);
      setCustomPriceEdited(false);
      setMaxUnitPrice(getDefaultMaxPrice(initialRarity, settings));
      setPreview(null);
    }
    if (initialQty !== undefined) {
      setQty(Math.max(1, Math.min(150, initialQty)));
      setPreview(null);
    }
  }, [initialRarity, initialQty]);

  useEffect(() => {
    if (seriesContext) {
      setQty(Math.max(1, Math.min(150, seriesContext.characterIds.length || 1)));
      setPreview(null);
    }
  }, [seriesContext]);

  const minReserve = settings.autoBuyMinChakraReserve ?? settings.autoMarketReserveChakra ?? 200;
  const protectedReserve = useReserve ? 0 : minReserve;
  const spendable = Math.max(0, userChakra - protectedReserve);

  const parsedBudget = useMemo(() => {
    const num = Number(maxTotalBudget.trim());
    return maxTotalBudget.trim() && Number.isSafeInteger(num) && num > 0 ? num : undefined;
  }, [maxTotalBudget]);
  const invalidBudget = Boolean(maxTotalBudget.trim() && !parsedBudget);

  const handleSelectRarity = (next: Rarity | 'RENAISSANCE') => {
    setRarity(next);
    setCustomPriceEdited(false);
    setMaxUnitPrice(getDefaultMaxPrice(next, settings));
    setPreview(null);
  };

  const handlePreview = async () => {
    setPreviewing(true);
    try {
      const res = await (sendCommand({
        type: 'km:cmd:preview-batch-buy',
        rarity,
        maxUnitPrice,
        qty,
        maxTotalBudget: parsedBudget,
        ...(seriesContext?.characterIds?.length ? { characterIds: seriesContext.characterIds } : {})
      } as any) as Promise<any>);
      if (res?.ok && res.preview) {
        setPreview(res.preview as BatchMissingPreview);
        if (res.preview.totalFound === 0) onToast(t('panelBatchBuyNoMissingCardsFoundAtOrBelow', { p1: maxUnitPrice }));
      } else onToast(res?.error || t('panelBatchBuyCouldNotPreviewTheBatch'));
    } finally { setPreviewing(false); }
  };

  const handleExecute = async () => {
    setBuying(true);
    onToast(t('panelBatchBuyBuyingBatch'));
    try {
      const res = await (sendCommand({
        type: 'km:cmd:execute-batch-buy',
        rarity,
        maxUnitPrice,
        qty,
        maxTotalBudget: preview ? Math.min(parsedBudget ?? preview.totalCost, preview.totalCost) : parsedBudget,
        listingIds: preview?.items.map((item) => item.listingId),
        ignoreReserve: useReserve,
        ...(seriesContext?.characterIds?.length ? { characterIds: seriesContext.characterIds } : {})
      } as any) as Promise<any>);
      if (res?.ok) {
        const boughtCount = res.result?.boughtCount ?? res.boughtCount ?? 0;
        const totalSpent = res.result?.totalSpent ?? res.totalSpent ?? 0;
        const stoppedReason = res.result?.stoppedReason;
        if (boughtCount > 0) {
          onToast(t('panelBatchBuyBatchPurchasedMissingCardsFor', { p1: boughtCount, p2: totalSpent, p3: stoppedReason ? ` (${stoppedReason})` : '' }));
        } else {
          onToast(t('panelBatchBuyNoPurchaseMade', { p1: stoppedReason || t('panelBatchBuyNoMissingBelow', { price: maxUnitPrice }) }));
        }
        setPreview(null);
        onRefresh();
      } else onToast(res?.error || t('panelBatchBuyCouldNotBuyTheBatch'));
    } finally { setBuying(false); setUseReserve(false); }
  };

  const canBuy = !invalidBudget && !buying && !previewing && (preview ? preview.items.length > 0 : qty > 0);

  return (
    <div className="card card--compact batch-buy-panel">
      <div className="card__header">
        <div className="tile-head">
          <span className="kanji-box kanji-box--gold" aria-hidden="true">買</span>
          <div>
            <h2 className="card__title">{t('panelBatchBuyBatchBuyMissingCards')}</h2>
            <p className="card__desc">{t('panelBatchBuyBuyOnlyCardsYouDonTOwn')}</p>
          </div>
        </div>
      </div>

      {seriesContext && (
        <div className="batch-series-banner" role="status">
          <span className="batch-series-banner__text">
            {t('panelBatchBuyTargetSeries')} <strong>{seriesContext.series}</strong>{' '}
            <span className="font-mono">({seriesContext.characterIds.length} {t('panelBatchBuyMissing')}</span>
          </span>
          {onClearSeriesContext && (
            <button
              type="button"
              className="batch-series-banner__close"
              onClick={() => { setPreview(null); onClearSeriesContext(); }}
              aria-label={t('panelBatchBuyClearTheTargetSeries')}
            >
              <CloseIcon />
            </button>
          )}
        </div>
      )}

      <div className="batch-section">
        <span className="batch-label">{t('panelBatchBuyTargetRarity')}</span>
        <div className="capsule-pills batch-pills">
          {getRarityOptions().map((opt) => (
            <button key={opt.value} type="button" onClick={() => handleSelectRarity(opt.value)} className={`capsule-pill ${rarity === opt.value ? 'is-active' : ''}`}>
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="batch-section">
        <div className="batch-qty-row">
          <span className="batch-label">{t('panelBatchBuyQuantity')}</span>
          <div className="batch-qty-controls">
            <div className="capsule-pills batch-pills batch-pills--inline">
              {QTY_PRESETS.map((preset) => (
                <button key={preset} type="button" onClick={() => { setQty(preset); setPreview(null); }} className={`capsule-pill ${qty === preset ? 'is-active' : ''}`}>
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="number" min={1} max={150} value={qty}
              onChange={(e) => { setQty(Math.max(1, Math.min(150, Number(e.target.value) || 1))); setPreview(null); }}
              className="input input--num batch-qty-input" aria-label={t('panelBatchBuyCustomQuantity')}
            />
          </div>
        </div>
      </div>

      <div className="batch-inputs-row">
        <label className="batch-field">
          <span className="batch-label">{t('panelBatchBuyMaxPricePerCard')}</span>
          <input
            type="number" min={1} max={5000} value={maxUnitPrice}
            onChange={(e) => { setCustomPriceEdited(true); setMaxUnitPrice(Math.max(1, Number(e.target.value) || 1)); setPreview(null); }}
            className="input input--num batch-field__input"
          />
        </label>
        <label className="batch-field">
          <span className="batch-label">{t('panelBatchBuyMaxBudgetOptional')}</span>
          <input
            type="number" min={1} max={999999} placeholder={t('panelBatchBuyUnlimited')} value={maxTotalBudget}
            onChange={(e) => { setMaxTotalBudget(e.target.value); setPreview(null); }}
            className="input input--num batch-field__input"
          />
        </label>
      </div>

      <div className="batch-budget-info font-mono">
        {t('panelBatchBuyBalance')} <strong>{userChakra} ◆</strong> {t('panelBatchBuyProtectedReserve')} {protectedReserve} {t('panelBatchBuyAvailable')}{' '}
        <strong className={spendable > 0 ? 'text-gain' : ''}>{spendable} ◆</strong>
      </div>
      {minReserve > 0 && (
        <label className="check-row">
          <input type="checkbox" checked={useReserve} disabled={buying} onChange={(e) => setUseReserve(e.target.checked)} />
          <span>{t('panelBatchBuyUseReserve')}</span>
        </label>
      )}

      <div className="batch-actions">
        <button type="button" onClick={handlePreview} disabled={invalidBudget || previewing || buying} className="btn btn--ghost btn--sm">
          <SearchIcon />
          <span>{previewing ? t('panelBatchBuySearching') : t('panelBatchBuyPreviewBatch')}</span>
        </button>
        <button type="button" onClick={handleExecute} disabled={!canBuy} className="btn btn--primary btn--sm">
          <BagIcon />
          <span>{buying ? t('panelBatchBuyBuying') : preview ? t('panelBatchBuySelection', { count: preview.items.length, price: preview.totalCost }) : t('panelBatchBuyCount', { count: qty })}</span>
        </button>
      </div>

      {preview && (
        <div className="batch-preview-box">
          <div className="batch-preview-summary font-mono">
            <span>{preview.totalFound} {t('panelBatchBuyFound')}</span>
            <span>{t('panelBatchBuyTotal')} <strong>{preview.totalCost} ◆</strong></span>
            <span>{t('panelBatchBuyAvg')} {preview.avgPrice} {t('panelBatchBuyCard')}</span>
          </div>
          {preview.items.length === 0 ? (
            <p className="batch-preview-empty">{t('panelBatchBuyNoMissingCardsMatchTheseCriteria')}</p>
          ) : (
            <div className="batch-preview-list">
              {preview.items.map((item) => (
                <div key={item.listingId} className="batch-preview-row">
                  <div className="batch-preview-row__main">
                    <RarityPill rarity={item.rarity} />
                    <div className="batch-preview-row__text">
                      <strong className="batch-preview-row__name">{item.name}</strong>
                      <span className="batch-preview-row__series">{item.series}</span>
                    </div>
                  </div>
                  <span className="batch-preview-row__price font-mono">{item.price} ◆</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
