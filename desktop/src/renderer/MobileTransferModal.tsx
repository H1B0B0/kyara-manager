import { useDesktopLocale } from './locale';
import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, QrCode, Smartphone, X } from 'lucide-react';
import type { MobileTransferQrPayload } from '../shared/types';
import { useDialogA11y } from './useUiPolish';

interface MobileTransferModalProps {
  onBuildQr: (opts: { includeDiscord: boolean }) => Promise<MobileTransferQrPayload>;
  onClose: () => void;
}

/** Displays offline QR code(s) transferring Desktop accounts, settings, pinned cards & wishlists to Kyara Mobile. */
export const MobileTransferModal: React.FC<MobileTransferModalProps> = ({ onBuildQr, onClose }) => {
  const { t } = useDesktopLocale();
  const dialogRef = useDialogA11y(onClose);
  const [includeDiscord, setIncludeDiscord] = useState(true);
  const [payload, setPayload] = useState<MobileTransferQrPayload | null>(null);
  const [chunkIdx, setChunkIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setChunkIdx(0);
    void onBuildQr({ includeDiscord }).then((res) => {
      if (!alive) return;
      setPayload(res);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [includeDiscord, onBuildQr]);

  const totalChunks = payload?.qrSvgs?.length ?? 0;
  const safeIdx = Math.min(chunkIdx, Math.max(0, totalChunks - 1));
  const currentSvg = payload?.qrSvgs?.[safeIdx] || '';

  const handleCopyCode = async () => {
    if (!payload?.code) return;
    try {
      await navigator.clipboard.writeText(payload.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card prefs-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-transfer-title"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 460 }}
      >
        <div className="panel__head">
          <h3 id="mobile-transfer-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <QrCode size={15} aria-hidden="true" /> {t('prefs.mobile')}
          </h3>
          <button type="button" className="btn btn--sm" onClick={onClose} aria-label={t('common.close')}>
            <X size={13} aria-hidden="true" />
          </button>
        </div>

        <p style={{ fontSize: 12, color: 'var(--mut)', margin: '4px 0 8px' }}>
          {t('qr.instructions')}
        </p>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            padding: 12,
            borderRadius: 12,
            background: 'rgba(255,255,255,0.02)',
            border: '1px solid var(--border, rgba(255,255,255,0.08))'
          }}
        >
          {loading ? (
            <div style={{ width: 240, height: 240, display: 'grid', placeItems: 'center', color: 'var(--mut)', fontSize: 12 }}>
              {t('qr.loading')}
            </div>
          ) : !payload?.ok || !currentSvg ? (
            <div style={{ padding: 18, color: 'var(--danger)', fontSize: 12 }}>
              {payload?.error || t('qr.unable')}
            </div>
          ) : (
            <div
              style={{
                background: '#FFFFFF',
                padding: 10,
                borderRadius: 12,
                boxShadow: '0 6px 24px rgba(0,0,0,0.45)'
              }}
            >
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(currentSvg)}`}
                alt={t('qr.image', { part: safeIdx + 1, total: totalChunks })}
                width={236}
                height={236}
                style={{ display: 'block' }}
              />
            </div>
          )}

          {totalChunks > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn btn--sm"
                disabled={safeIdx <= 0}
                onClick={() => setChunkIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={13} aria-hidden="true" /> {t('qr.previous')}
              </button>
              <span className="topbar__badge">
                QR {safeIdx + 1} / {totalChunks}
              </span>
              <button
                type="button"
                className="btn btn--sm"
                disabled={safeIdx >= totalChunks - 1}
                onClick={() => setChunkIdx((i) => Math.min(totalChunks - 1, i + 1))}
              >
                {t('qr.next')} <ChevronRight size={13} aria-hidden="true" />
              </button>
            </div>
          )}

          {payload?.ok && (
            <div style={{ fontSize: 11.5, color: 'var(--mut)', textAlign: 'center' }}>
              <Smartphone size={12} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {t('qr.summary', { accounts: payload.summary.accounts, favorites: payload.summary.pinned, wishlist: payload.summary.wishlist })}
              {payload.summary.includesDiscord ? t('qr.discordIncluded') : ''}
            </div>
          )}
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, marginTop: 10, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeDiscord}
            onChange={(e) => setIncludeDiscord(e.target.checked)}
          />
          <span>{t('qr.include')}</span>
        </label>

        <p style={{ fontSize: 11, color: 'var(--mut)', margin: '8px 0 0' }}>
          {t('qr.privacy')}
        </p>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 12 }}>
          <button
            type="button"
            className="btn btn--sm"
            disabled={!payload?.code}
            onClick={() => void handleCopyCode()}
          >
            {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
            {copied ? t('qr.copied') : t('qr.copy')}
          </button>
          <button type="button" className="btn btn--primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
