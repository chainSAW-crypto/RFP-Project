import { AlertTriangle, X } from 'lucide-react';
import useModalBehaviour from '../../hooks/useModalBehaviour';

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
  onCancel,
  // Optional third button for the "don't just warn me, help me fix it" case —
  // e.g. jumping straight to the rows the warning is about.
  extraAction = null
}) {
  // Not dismissable mid-action: closing the dialog wouldn't cancel the request
  // it already sent, so it would only hide what's happening.
  const modalRef = useModalBehaviour(busy ? null : onCancel);

  return (
    <div
      className="modal-overlay open"
      onClick={(e) => e.target === e.currentTarget && !busy && onCancel()}
    >
      <div
        className="modal"
        style={{ width: 480 }}
        ref={modalRef}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="modal-hdr">
          <div className="modal-title">
            <AlertTriangle size={16} color="var(--orange)" />
            {title}
          </div>
          <button className="modal-close" onClick={onCancel} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body" style={{ fontSize: 12, lineHeight: 1.65, color: 'var(--txt2)' }}>
          {children}
        </div>
        <div className="modal-ftr">
          <button className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {extraAction && (
              <button className="btn btn-primary" onClick={extraAction.onClick} disabled={busy}>
                {extraAction.label}
              </button>
            )}
            <button className={`btn ${confirmClass}`} onClick={onConfirm} disabled={busy}>
              {busy ? 'Working…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
