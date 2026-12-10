import { useDesktopLocale } from './locale';
import React from 'react';
import { useDialogA11y } from './useUiPolish';

interface AddAccountModalProps {
  defaultPlaceholder: string;
  value: string;
  onChange: (v: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

/** Accessible modal for adding a new isolated Kyara account and immediately opening its login view. */
export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  defaultPlaceholder,
  value,
  onChange,
  onConfirm,
  onClose
}) => {
  const { t } = useDesktopLocale();
  const ref = useDialogA11y(onClose);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        ref={ref}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-acc-title"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm();
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="add-acc-title">{t('accountModal.new')}</h3>
        <p style={{ margin: 0, color: 'var(--mut)', fontSize: 12, lineHeight: 1.5 }}>
          {t('accountModal.privacy')}
        </p>
        <input
          className="input"
          autoFocus
          aria-label={t('accountModal.name')}
          placeholder={defaultPlaceholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="btn btn--primary">{t('accountModal.create')}</button>
        </div>
      </form>
    </div>
  );
};

interface RenameAccountModalProps {
  name: string;
  onChange: (name: string) => void;
  onSave: () => void;
  onClose: () => void;
}

export const RenameAccountModal: React.FC<RenameAccountModalProps> = ({ name, onChange, onSave, onClose }) => {
  const { t } = useDesktopLocale();
  const ref = useDialogA11y(onClose);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        ref={ref}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-acc-title"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="rename-acc-title">{t('accountModal.rename')}</h3>
        <input className="input" autoFocus aria-label={t('accountModal.name')} value={name} onChange={(e) => onChange(e.target.value)} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="btn btn--primary">{t('common.save')}</button>
        </div>
      </form>
    </div>
  );
};

interface DeleteAccountModalProps {
  accountName: string;
  onConfirm: () => void;
  onClose: () => void;
}

export const DeleteAccountModal: React.FC<DeleteAccountModalProps> = ({ accountName, onConfirm, onClose }) => {
  const { t } = useDesktopLocale();
  const ref = useDialogA11y(onClose);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={ref}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-acc-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="delete-acc-title">{t('accountModal.confirmDelete', { name: accountName })}</h3>
        <p style={{ margin: 0, color: 'var(--fg2)', fontSize: 12.5, lineHeight: 1.5 }}>
          {t('accountModal.deleteInfo')}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="btn btn--danger" onClick={onConfirm}>{t('accountModal.delete')}</button>
        </div>
      </div>
    </div>
  );
};
