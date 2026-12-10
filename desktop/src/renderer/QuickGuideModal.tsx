import { useDesktopLocale } from './locale';
import React from 'react';
import { HelpCircle, Layers, PlayCircle, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { useDialogA11y } from './useUiPolish';

interface QuickGuideModalProps {
  onClose: () => void;
}

/** Accessible 30-second guide aligned with the unified plain-French vocabulary. */
export const QuickGuideModal: React.FC<QuickGuideModalProps> = ({ onClose }) => {
  const { t } = useDesktopLocale();
  const dialogRef = useDialogA11y(onClose);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card guide-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel__head">
          <h3 id="quick-guide-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <HelpCircle size={17} color="var(--cyan)" aria-hidden="true" /> {t('guide.title')}
          </h3>
          <button type="button" className="btn btn--sm" onClick={onClose} aria-label={t('guide.close')}>
            <X size={13} aria-hidden="true" />
          </button>
        </div>

        <div className="guide-grid">
          <div className="guide-item">
            <b><PlayCircle size={14} color="var(--ok)" aria-hidden="true" /> {t('guide.modes')}</b>
            <p>
              • <b>{t('guide.background')}</b>{t('guide.backgroundCopy')}<br />
              • <b>{t('guide.hybrid')}</b>{t('guide.hybridCopy')}<br />
              • <b>{t('guide.manual')}</b>{t('guide.manualCopy')}
            </p>
          </div>

          <div className="guide-item">
            <b><ShieldCheck size={14} color="var(--gold)" aria-hidden="true" /> {t('guide.profiles')}</b>
            <p>
              • <b>{t('guide.safe')}</b>{t('guide.safeCopy')}<br />
              • <b>{t('guide.full')}</b>{t('guide.fullCopy')}<br />
              • <b>{t('guide.observe')}</b>{t('guide.observeCopy')}
            </p>
          </div>

          <div className="guide-item">
            <b><SlidersHorizontal size={14} color="var(--acc)" aria-hidden="true" /> {t('guide.advanced')}</b>
            <p>
              {t('guide.advancedCopy')}
            </p>
          </div>

          <div className="guide-item">
            <b><Layers size={14} color="var(--purple)" aria-hidden="true" /> {t('guide.multi')}</b>
            <p>
              {t('guide.multiCopy')}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--primary" onClick={onClose}>{t('guide.ack')}</button>
        </div>
      </div>
    </div>
  );
};
