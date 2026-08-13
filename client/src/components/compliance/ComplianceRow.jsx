import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Trash2, AlertTriangle, RotateCw } from 'lucide-react';
import { COMPLIANCE_STATUSES, REVIEW_FLAGS, STATUS_STYLE } from '../../constants/compliance';
import { confPct } from '../../utils/confidence';
import { useToast } from '../../context/ToastContext';

const TEXT_FIELDS = ['clauseId', 'title', 'content'];
const AUTOSAVE_MS = 800;

/**
 * Cheap row estimate — measuring scrollHeight on 200 textareas is what janks.
 * charsPerRow is tuned to each column's rendered width; erring generous is
 * deliberate, since a reason silently cut off mid-sentence is worse than a
 * slightly tall row.
 */
function estimateRows(text, charsPerRow) {
  const lines = String(text || '').split('\n').length;
  const wrapped = Math.ceil((text || '').length / charsPerRow);
  return Math.min(14, Math.max(2, Math.max(lines, wrapped)));
}

const clampConfidence = (v) => Math.min(100, Math.max(0, Math.round(Number(v) || 0)));

/**
 * One editable requirement row.
 *
 * Draft state lives here rather than in a page-level map so a keystroke
 * re-renders this row only. Server values are synced in via an effect that
 * skips whichever field currently has focus, so a background refresh can't
 * pull text out from under the cursor.
 */
function ComplianceRow({ section, selected, onToggle, onSave, onDelete, flash }) {
  const showToast = useToast();
  const [draft, setDraft] = useState(() => ({
    clauseId: section.clauseId ?? '',
    title: section.title ?? '',
    content: section.content ?? '',
    confidence: section.confidence ?? 0
  }));
  const [saveState, setSaveState] = useState('idle');
  const [saveError, setSaveError] = useState('');
  // What to re-send if the save failed, so the user has a way back other than
  // retyping the cell.
  const [failed, setFailed] = useState(null);

  const focusedRef = useRef(null);
  const timersRef = useRef({});
  // Edits typed but not yet sent, so an unmount can flush them.
  const pendingRef = useRef({});
  // Field whose draft Escape just reverted — see onTextBlur.
  const revertedRef = useRef(null);

  // Adopt server values for every field the user isn't currently editing.
  useEffect(() => {
    setDraft((prev) => {
      const next = { ...prev };
      [...TEXT_FIELDS, 'confidence'].forEach((f) => {
        if (focusedRef.current !== f) next[f] = section[f] ?? (f === 'confidence' ? 0 : '');
      });
      return next;
    });
  }, [section]);

  const commit = useCallback(
    (field, value, { silent = false } = {}) => {
      clearTimeout(timersRef.current[field]);
      delete pendingRef.current[field];
      if (String(section[field] ?? '') === String(value)) return;

      if (!silent) {
        setSaveState('saving');
        setSaveError('');
        setFailed(null);
      }
      onSave(section._id, { [field]: value })
        .then(() => {
          if (silent) return;
          setSaveState('saved');
          timersRef.current.__clear = setTimeout(() => setSaveState('idle'), 1500);
        })
        .catch((err) => {
          const reason = err?.response?.data?.message || err?.message || 'Could not save';
          if (silent) {
            // The row is already gone, so there's no cell left to mark — but
            // losing an edit without a word is exactly what this whole change
            // is meant to stop.
            showToast(`${section.clauseId || 'A requirement'} didn’t save: ${reason}`, 6000);
            return;
          }
          setSaveState('err');
          setSaveError(reason);
          setFailed({ field, value });
        });
    },
    [onSave, section, showToast]
  );

  // Kept current so the unmount cleanup below can call the latest version
  // without re-subscribing (and re-running its flush) on every render.
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);

  useEffect(() => {
    const timers = timersRef.current;
    const pending = pendingRef.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
      // Browsers don't fire blur when a focused element is removed, so a row
      // that unmounts inside the autosave window — filter change, navigation —
      // would otherwise drop the edit silently. Flush it on the way out.
      Object.entries(pending).forEach(([field, value]) =>
        commitRef.current(field, value, { silent: true })
      );
    };
  }, []);

  const onTextChange = (field) => (e) => {
    const { value } = e.target;
    setDraft((d) => ({ ...d, [field]: value }));
    // Autosave as well as save-on-blur: this app is built around people
    // closing the tab mid-task, and an unblurred edit would otherwise be lost.
    pendingRef.current[field] = value;
    clearTimeout(timersRef.current[field]);
    timersRef.current[field] = setTimeout(() => commit(field, value), AUTOSAVE_MS);
  };

  const onTextBlur = (field) => () => {
    focusedRef.current = null;
    // Escape already put the server value back; committing here would re-send
    // the very edit the user just cancelled, because `draft` in this closure is
    // still the pre-revert value (blur() fires synchronously, before the state
    // update lands).
    if (revertedRef.current === field) {
      revertedRef.current = null;
      return;
    }
    commit(field, draft[field]);
  };

  const onKeyDown = (field) => (e) => {
    if (e.key === 'Escape') {
      clearTimeout(timersRef.current[field]);
      delete pendingRef.current[field];
      revertedRef.current = field;
      setDraft((d) => ({ ...d, [field]: section[field] ?? '' }));
      e.currentTarget.blur();
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.blur();
  };

  const style = STATUS_STYLE[section.complianceStatus] || {};
  const rowClass = `${selected ? 'row-sel' : ''} ${flash ? 'row-flash' : ''}${
    saveState === 'err' ? ' row-err' : ''
  }`.trim();

  return (
    <>
    <tr id={section._id} className={rowClass} style={{ background: selected ? 'var(--blue-xl)' : style.bg }}>
      <td style={{ textAlign: 'center' }}>
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggle(section._id)}
          aria-label={`Select requirement ${section.clauseId}`}
        />
      </td>

      <td>
        <input
          className="cell-input"
          value={draft.clauseId}
          onFocus={() => (focusedRef.current = 'clauseId')}
          onChange={onTextChange('clauseId')}
          onBlur={onTextBlur('clauseId')}
          onKeyDown={onKeyDown('clauseId')}
        />
        {section.isMerged && (
          <div
            className="badge b-pending"
            style={{ marginTop: 3, fontSize: 9 }}
            title={`Merged from ${(section.mergedFrom || []).join(', ')}`}
          >
            Merged
          </div>
        )}
      </td>

      <td>
        <textarea
          className="cell-area"
          rows={estimateRows(draft.title, 34)}
          value={draft.title}
          onFocus={() => (focusedRef.current = 'title')}
          onChange={onTextChange('title')}
          onBlur={onTextBlur('title')}
          onKeyDown={onKeyDown('title')}
        />
      </td>

      <td>
        <select
          className="cell-select"
          value={section.complianceStatus}
          onChange={(e) => commit('complianceStatus', e.target.value)}
        >
          {COMPLIANCE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </td>

      <td>
        <select
          className="cell-select"
          value={section.reviewFlag}
          onChange={(e) => commit('reviewFlag', e.target.value)}
        >
          {REVIEW_FLAGS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </td>

      <td style={{ textAlign: 'center' }}>
        <input
          className={`cell-input cell-num pct pct-${confPct(draft.confidence)}`}
          type="number"
          min={0}
          max={100}
          value={draft.confidence}
          onFocus={() => (focusedRef.current = 'confidence')}
          onChange={(e) => {
            setDraft((d) => ({ ...d, confidence: e.target.value }));
            // Confidence saves on blur only, so without this the unmount flush
            // would miss it entirely.
            pendingRef.current.confidence = clampConfidence(e.target.value);
          }}
          onBlur={() => {
            focusedRef.current = null;
            const n = clampConfidence(draft.confidence);
            setDraft((d) => ({ ...d, confidence: n }));
            commit('confidence', n);
          }}
        />
      </td>

      <td>
        <textarea
          className="cell-area"
          rows={estimateRows(draft.content, 46)}
          value={draft.content}
          onFocus={() => (focusedRef.current = 'content')}
          onChange={onTextChange('content')}
          onBlur={onTextBlur('content')}
          onKeyDown={onKeyDown('content')}
        />
      </td>

      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
        <span className={`save-dot ${saveState === 'idle' ? '' : saveState}`} title={saveError || saveState} />
        <button className="row-del" onClick={() => onDelete(section)} title="Delete this requirement">
          <Trash2 size={12} />
        </button>
      </td>
    </tr>

    {/* A failed save used to show only as a 7px dot with a tooltip, so the
        usual outcome was someone closing the tab believing the edit was
        stored. Say it in words, in the table, with a way to retry. */}
    {saveState === 'err' && (
      <tr className="row-err-msg">
        <td />
        <td colSpan={7}>
          <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <AlertTriangle size={13} color="var(--red)" />
            <span style={{ fontSize: 11, color: 'var(--red-txt)' }}>
              <strong>Not saved.</strong> {saveError} — your text is still here, but the server doesn&apos;t
              have it yet.
            </span>
            {failed && (
              <button
                className="btn btn-sm"
                style={{ padding: '2px 8px', fontSize: 10.5 }}
                onClick={() => commit(failed.field, failed.value)}
              >
                <RotateCw size={11} />
                Retry
              </button>
            )}
          </div>
        </td>
      </tr>
    )}
    </>
  );
}

export default memo(ComplianceRow);
