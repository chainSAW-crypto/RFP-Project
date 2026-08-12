import { useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, AlertTriangle } from 'lucide-react';

/**
 * Mirrors the lenient repairs the server applies, purely so the row count and
 * obvious mistakes ("I only copied half the file") surface before a round trip.
 * The server remains the authority.
 */
function precheck(text) {
  const trimmed = String(text || '')
    .replace(/^﻿/, '')
    .trim()
    .replace(/^```[a-zA-Z]*\s*/, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!trimmed) return null;

  const sliced =
    trimmed.startsWith('[') || trimmed.startsWith('{')
      ? trimmed
      : trimmed.slice(trimmed.indexOf('['), trimmed.lastIndexOf(']') + 1);

  const repaired = sliced
    .replace(/([[{])\s*,/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/,(\s*[\]}])/g, '$1');

  try {
    const parsed = JSON.parse(repaired);
    const rows = Array.isArray(parsed)
      ? parsed
      : parsed?.results || parsed?.sections || parsed?.value || parsed?.items;
    if (!Array.isArray(rows)) return { ok: false, message: 'That looks like an object, not a list of requirements.' };
    if (!rows.length) return { ok: false, message: 'That array is empty — no requirements in it.' };
    return { ok: true, count: rows.length };
  } catch (err) {
    return { ok: false, message: err.message };
  }
}

export default function PasteResultsPanel({ onImport, pending, error, onCancel }) {
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(text), 300);
    return () => clearTimeout(t);
  }, [text]);

  const check = useMemo(() => precheck(debounced), [debounced]);

  async function pasteFromClipboard() {
    try {
      setText(await navigator.clipboard.readText());
    } catch {
      // Needs a secure context and permission; the textarea still works.
    }
  }

  return (
    <div style={{ marginTop: 12 }}>
      {error && (
        // Long, and quotes a character position — a 2.6s toast is the wrong surface.
        <div className="callout warn" style={{ marginBottom: 10 }}>
          <AlertTriangle size={15} />
          <div style={{ wordBreak: 'break-word' }}>{error}</div>
        </div>
      )}

      <div style={{ fontSize: 11, color: 'var(--txt2)', marginBottom: 7 }}>
        Open the newest <code>.json</code> in the results folder, select all (Ctrl+A), copy, paste below.
      </div>

      <textarea
        className="paste-area"
        rows={9}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder='[ { "requirement_id": "R070", "question": "…", "status": "Compliant", … } ]'
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 9, flexWrap: 'wrap' }}>
        <button className="btn btn-primary btn-sm" disabled={pending || !text.trim()} onClick={() => onImport(text)}>
          {pending ? 'Importing…' : 'Import results'}
        </button>
        <button className="btn btn-sm" onClick={pasteFromClipboard}>
          <ClipboardPaste size={12} />
          Paste from clipboard
        </button>
        <button className="btn btn-sm" onClick={onCancel}>
          Cancel
        </button>
        {check && (
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              marginLeft: 'auto',
              color: check.ok ? 'var(--green)' : 'var(--orange)'
            }}
          >
            {check.ok ? `✓ ${check.count} requirements detected` : check.message.slice(0, 60)}
          </span>
        )}
      </div>
    </div>
  );
}
