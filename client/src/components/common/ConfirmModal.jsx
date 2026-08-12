import { AlertTriangle } from 'lucide-react';

/**
 * The project's first shared modal — delete, bulk-delete, merge and finalise
 * all confirm through it. Markup matches the .modal-* classes the upload
 * wizard already uses.
 */
export default function ConfirmModal({
  title,
  children,
  confirmLabel = 'Confirm',
  confirmClass = 'btn-danger',
  busy = false,
  onConfirm,
  onCancel
}) {
  return (
    <div className="modal-overlay open" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="modal" style={{ width: 480 }}>
        <div className="modal-hdr">
          <div className="modal-title">
            <AlertTriangle size={16} color="var(--orange)" />
            {title}
          </div>
        </div>
        <div className="modal-body" style={{ fontSize: 12, lineHeight: 1.65, color: 'var(--txt2)' }}>
          {children}
        </div>
        <div className="modal-ftr">
          <button className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button className={`btn ${confirmClass}`} onClick={onConfirm} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
