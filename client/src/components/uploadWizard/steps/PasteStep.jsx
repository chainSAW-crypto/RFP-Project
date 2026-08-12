import { useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, ExternalLink, AlertTriangle } from 'lucide-react';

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

  const sliced = trimmed.startsWith('[') || trimmed.startsWith('{')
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
    if (!rows.length) return { ok: false, message: 'That array is empty — no requirements to import.' };
    return { ok: true, count: rows.length };
  } catch (err) {
    return { ok: false, message: err.message };
  }
}

export default function PasteStep({ proposal, config, onImport, pending, error, warnings }) {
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
    <>
      <div className="modal-body">
        <div className="callout">
          <ClipboardPaste size={16} />
          <div>
            Open the newest <code>.json</code> file in the results folder, select everything (Ctrl+A), copy, and
            paste it below.
          </div>
        </div>

        <div style={{ fontSize: 11, color: 'var(--txt3)', marginBottom: 8 }}>
          Importing into <strong style={{ color: 'var(--txt2)' }}>{proposal.title}</strong> ({proposal.org}) —
          source file <strong style={{ color: 'var(--txt2)' }}>{proposal.rfpFileName}</strong>
        </div>

        {error && (
          <div className="callout warn">
            <AlertTriangle size={16} />
            <div style={{ wordBreak: 'break-word' }}>{error}</div>
          </div>
        )}

        {!!warnings?.length && (
          <div className="callout warn">
            <AlertTriangle size={16} />
            <div>
              Imported with {warnings.length} note{warnings.length === 1 ? '' : 's'}:
              <ul style={{ margin: '6px 0 0 16px' }}>
                {warnings.slice(0, 10).map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              {warnings.length > 10 && <div style={{ marginTop: 4 }}>…and {warnings.length - 10} more</div>}
            </div>
          </div>
        )}

        <textarea
          className="paste-area"
          rows={12}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='[ { "requirement_id": "R070", "question": "…", "status": "Compliant", … } ]'
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <button className="btn btn-sm" onClick={pasteFromClipboard}>
            <ClipboardPaste size={12} />
            Paste from clipboard
          </button>
          {config?.outputFolderUrl && (
            <button className="btn btn-sm" onClick={() => window.open(config.outputFolderUrl, '_blank')}>
              <ExternalLink size={12} />
              Open results folder
            </button>
          )}
          {check && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: check.ok ? 'var(--green)' : 'var(--orange)',
                marginLeft: 'auto'
              }}
            >
              {check.ok ? `✓ ${check.count} requirements detected` : check.message.slice(0, 70)}
            </span>
          )}
        </div>
      </div>

      <div className="modal-ftr">
        <span style={{ fontSize: 10.5, color: 'var(--txt3)' }}>Step 4 of 5 · Paste the result file</span>
        <button
          className="btn btn-primary btn-sm"
          disabled={pending || !text.trim()}
          onClick={() => onImport(text)}
        >
          {pending ? 'Importing…' : 'Import results'}
        </button>
      </div>
    </>
  );
}
