import { Combine, X } from 'lucide-react';
import useModalBehaviour from '../../hooks/useModalBehaviour';

const joinNonEmpty = (values) => values.map((v) => (v || '').trim()).filter(Boolean).join('\n\n');

/**
 * Previews the combined requirement before merging. The compliance verdict is
 * deliberately not computed — the point of the merge is that a human decides
 * whether the combined requirement is met.
 */
export default function MergeConfirmModal({ sections, busy, onConfirm, onCancel }) {
  const title = joinNonEmpty(sections.map((s) => s.title));
  const content = joinNonEmpty(sections.map((s) => s.content));
  const ids = sections.map((s) => s.clauseId).join(', ');

  const modalRef = useModalBehaviour(busy ? null : onCancel);

  return (
    <div
      className="modal-overlay open"
      onClick={(e) => e.target === e.currentTarget && !busy && onCancel()}
    >
      <div
        className="modal"
        style={{ width: 700 }}
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Merge ${sections.length} requirements`}
        tabIndex={-1}
      >
        <div className="modal-hdr">
          <div className="modal-title">
            <Combine size={16} color="var(--purple)" />
            Merge {sections.length} requirements
          </div>
          <button className="modal-close" onClick={onCancel} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* .callout is display:flex — bare text nodes would each become a
              flex item and lay out side by side, so keep it in one child. */}
          <div className="callout warn">
            <div>
              The merged row&apos;s compliance status will be set to <strong>Needs Decision</strong> — you
              decide whether the combined requirement is met. Everything below stays editable afterwards.
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 12 }}>
            <div className="form-label">Requirement ID</div>
            <div style={{ fontSize: 11.5, color: 'var(--txt2)' }}>{ids}</div>
          </div>

          <div className="form-group" style={{ marginBottom: 12 }}>
            <div className="form-label">Combined requirement</div>
            <div
              style={{
                fontSize: 11.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', background: 'var(--bg2)',
                border: '1px solid var(--border)', borderRadius: 'var(--r-sm)', padding: '9px 11px', maxHeight: 150, overflowY: 'auto'
              }}
            >
              {title}
            </div>
          </div>

          <div className="form-group">
            <div className="form-label">Consolidated reason</div>
            <div
              style={{
                fontSize: 11.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', background: 'var(--bg2)',
                border: '1px solid var(--border)', borderRadius: 'var(--r-sm)', padding: '9px 11px', maxHeight: 180, overflowY: 'auto'
              }}
            >
              {content || '—'}
            </div>
          </div>
        </div>

        <div className="modal-ftr">
          <button className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={onConfirm} disabled={busy}>
            {busy ? 'Merging…' : `Merge ${sections.length} rows`}
          </button>
        </div>
      </div>
    </div>
  );
}
