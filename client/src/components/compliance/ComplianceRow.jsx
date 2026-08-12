import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { COMPLIANCE_STATUSES, REVIEW_FLAGS, STATUS_STYLE } from '../../constants/compliance';
import { confPct } from '../../utils/confidence';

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

/**
 * One editable requirement row.
 *
 * Draft state lives here rather than in a page-level map so a keystroke
 * re-renders this row only. Server values are synced in via an effect that
 * skips whichever field currently has focus, so a background refresh can't
 * pull text out from under the cursor.
 */
function ComplianceRow({ section, selected, onToggle, onSave, onDelete, flash }) {
  const [draft, setDraft] = useState(() => ({
    clauseId: section.clauseId ?? '',
    title: section.title ?? '',
    content: section.content ?? '',
    confidence: section.confidence ?? 0
  }));
  const [saveState, setSaveState] = useState('idle');
  const [saveError, setSaveError] = useState('');

  const focusedRef = useRef(null);
  const timersRef = useRef({});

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

  useEffect(() => {
    const timers = timersRef.current;
    return () => Object.values(timers).forEach(clearTimeout);
  }, []);

  const commit = useCallback(
    (field, value) => {
      clearTimeout(timersRef.current[field]);
      if (String(section[field] ?? '') === String(value)) return;

      setSaveState('saving');
      setSaveError('');
      onSave(section._id, { [field]: value })
        .then(() => {
          setSaveState('saved');
          timersRef.current.__clear = setTimeout(() => setSaveState('idle'), 1500);
        })
        .catch((err) => {
          setSaveState('err');
          setSaveError(err?.response?.data?.message || 'Could not save');
        });
    },
    [onSave, section]
  );

  const onTextChange = (field) => (e) => {
    const { value } = e.target;
    setDraft((d) => ({ ...d, [field]: value }));
    // Autosave as well as save-on-blur: this app is built around people
    // closing the tab mid-task, and an unblurred edit would otherwise be lost.
    clearTimeout(timersRef.current[field]);
    timersRef.current[field] = setTimeout(() => commit(field, value), AUTOSAVE_MS);
  };

  const onTextBlur = (field) => () => {
    focusedRef.current = null;
    commit(field, draft[field]);
  };

  const onKeyDown = (field) => (e) => {
    if (e.key === 'Escape') {
      clearTimeout(timersRef.current[field]);
      setDraft((d) => ({ ...d, [field]: section[field] ?? '' }));
      e.currentTarget.blur();
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.blur();
  };

  const style = STATUS_STYLE[section.complianceStatus] || {};
  const rowClass = `${selected ? 'row-sel' : ''} ${flash ? 'row-flash' : ''}`.trim();

  return (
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
          onChange={(e) => setDraft((d) => ({ ...d, confidence: e.target.value }))}
          onBlur={() => {
            focusedRef.current = null;
            const n = Math.min(100, Math.max(0, Math.round(Number(draft.confidence) || 0)));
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
  );
}

export default memo(ComplianceRow);
