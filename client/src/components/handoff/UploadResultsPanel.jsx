import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCopy, AlertTriangle, FileJson, Upload, X, ExternalLink, FolderOpen } from 'lucide-react';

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

/**
 * Two ways to hand over the flow's output: upload the downloaded .json, or hand
 * over its contents directly. Both land in the same textarea so the same
 * pre-check and the same error surface apply either way — the file route just
 * saves opening the file to copy out of it.
 *
 * The file upload is the headline affordance and the copy says so throughout:
 * to whoever is using this, the results arrive as a document, not as a blob of
 * text they have to shuttle around by hand.
 */
export default function UploadResultsPanel({
  onImport,
  pending,
  error,
  outputFolderUrl,
  expectedFileName
}) {
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);

  /**
   * The result file is named after the document that produced it, so a
   * mismatch usually means another proposal's results. Advisory only —
   * naming can vary and being wrong here shouldn't block an import.
   */
  const nameMismatch = useMemo(() => {
    if (!fileName || !expectedFileName) return false;
    const base = (n) => n.replace(/\.[^.]+$/, '').toLowerCase();
    return base(fileName) !== base(expectedFileName);
  }, [fileName, expectedFileName]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(text), 300);
    return () => clearTimeout(t);
  }, [text]);

  const check = useMemo(() => precheck(debounced), [debounced]);

  async function loadFile(file) {
    if (!file) return;
    setFileError('');
    if (!/\.json$/i.test(file.name)) {
      setFileError(`"${file.name}" isn't a .json file — pick the result file the analysis produced.`);
      return;
    }
    try {
      const contents = await file.text();
      setText(contents);
      setFileName(file.name);
    } catch {
      setFileError('Could not read that file.');
    }
  }

  function clearFile() {
    setFileName('');
    setFileError('');
    setText('');
  }

  async function loadFromClipboard() {
    try {
      setText(await navigator.clipboard.readText());
      setFileName('');
    } catch {
      // Needs a secure context and permission; the textarea still works.
    }
  }

  return (
    <div
      style={{ marginTop: 12 }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        loadFile(e.dataTransfer.files?.[0]);
      }}
    >
      {error && (
        // Long, and quotes a character position — a 2.6s toast is the wrong surface.
        <div className="callout warn" style={{ marginBottom: 10 }}>
          <AlertTriangle size={15} />
          <div style={{ wordBreak: 'break-word' }}>{error}</div>
        </div>
      )}

      {fileError && (
        <div className="callout warn" style={{ marginBottom: 10 }}>
          <AlertTriangle size={15} />
          <div>{fileError}</div>
        </div>
      )}

      {/* Where the file is and what it's called — the panel is useless without
          this, and it used to disappear the moment the panel opened. */}
      <div className="callout" style={{ marginBottom: 10, alignItems: 'flex-start' }}>
        <FolderOpen size={15} />
        <div style={{ flex: 1 }}>
          <div>
            Your results are in the shared output folder. Look for the file named after your document
            {expectedFileName && (
              <>
                {' '}— <code>{expectedFileName}</code>
              </>
            )}
            , then upload it below.
          </div>
          {outputFolderUrl && (
            <button
              className="btn btn-sm"
              style={{ marginTop: 9 }}
              onClick={() => window.open(outputFolderUrl, '_blank')}
            >
              <ExternalLink size={12} />
              Open results folder
            </button>
          )}
        </div>
      </div>

      {nameMismatch && (
        <div className="callout warn" style={{ marginBottom: 10 }}>
          <AlertTriangle size={15} />
          <div>
            You picked <strong>{fileName}</strong>, but this proposal&apos;s document is{' '}
            <strong>{expectedFileName}</strong>. Check it&apos;s the right results file before importing —
            these are someone else&apos;s requirements if not.
          </div>
        </div>
      )}

      <div
        style={{
          border: `1.5px dashed ${dragging ? 'var(--blue)' : 'var(--border2)'}`,
          background: dragging ? 'var(--blue-xl)' : 'var(--bg2)',
          borderRadius: 'var(--r-sm)',
          padding: '11px 13px',
          marginBottom: 10,
          transition: 'border-color .12s, background .12s'
        }}
      >
        {fileName ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <FileJson size={17} color="var(--green)" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {fileName}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--txt3)' }}>Loaded — review below and import</div>
            </div>
            <button className="btn btn-sm" onClick={clearFile}>
              <X size={11} />
              Clear
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
            <Upload size={16} color="var(--txt3)" />
            <span style={{ fontSize: 11.5, color: 'var(--txt2)' }}>
              Drop the result <code>.json</code> here, or
            </span>
            <button className="btn btn-sm" onClick={() => fileInputRef.current?.click()}>
              <FileJson size={12} />
              Choose file
            </button>
            <button className="btn btn-sm" onClick={loadFromClipboard}>
              <ClipboardCopy size={12} />
              Use clipboard contents
            </button>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            loadFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      <div style={{ fontSize: 11, color: 'var(--txt2)', marginBottom: 7 }}>
        …or enter the file&apos;s contents directly:
      </div>

      <textarea
        className="results-input"
        rows={9}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (fileName) setFileName('');
        }}
        placeholder='[ { "requirement_id": "R070", "question": "…", "status": "Compliant", … } ]'
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 9, flexWrap: 'wrap' }}>
        <button className="btn btn-primary btn-sm" disabled={pending || !text.trim()} onClick={() => onImport(text)}>
          {pending ? 'Importing…' : 'Import results'}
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
