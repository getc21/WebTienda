import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';

export interface SummaryEntry {
  label: string;
  value: string;
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  entries: SummaryEntry[];
  confirmLabel: string;
  isSubmitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  entries,
  confirmLabel,
  isSubmitting,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSubmitting, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="modal-card">
        <div>
          <h2 id="confirm-modal-title" className="modal-title">
            {title}
          </h2>
          <p className="page-description" style={{ marginTop: 4 }}>
            {description}
          </p>
        </div>

        <dl className="summary-list">
          {entries.map((entry) => (
            <div key={entry.label} className="summary-row">
              <dt className="summary-key">{entry.label}</dt>
              <dd className="summary-val" style={{ margin: 0 }}>
                {entry.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Revisar datos
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onConfirm}
            disabled={isSubmitting}
          >
            {isSubmitting && <Loader2 size={16} className="spin" aria-hidden="true" />}
            <span>{isSubmitting ? 'Enviando a Make…' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
