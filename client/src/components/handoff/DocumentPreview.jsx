import { useState } from 'react';
import { FileText, ExternalLink, ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react';

/**
 * Inline viewer for the document being handed off.
 *
 * Browsers render PDFs natively in an iframe, so there's no viewer library
 * here. Anything that isn't a PDF gets a clear fallback rather than a blank
 * frame — and since the analysis only starts for PDFs, a non-PDF is worth
 * calling out rather than quietly showing nothing.
 */
export default function DocumentPreview({ url, filename, defaultOpen = true, height = 420 }) {
  const [open, setOpen] = useState(defaultOpen);
  const isPdf = /\.pdf$/i.test(filename || '');

  return (
    <div style={{ marginTop: 11 }}>
      <button
        className="btn btn-sm"
        onClick={() => setOpen((o) => !o)}
        style={{ marginBottom: open ? 9 : 0 }}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <FileText size={12} />
        {open ? 'Hide document' : 'Preview document'}
      </button>

      {open &&
        (isPdf ? (
          <div
            style={{
              border: '1px solid var(--border2)',
              borderRadius: 'var(--r-sm)',
              overflow: 'hidden',
              background: 'var(--bg2)'
            }}
          >
            <iframe
              src={`${url}#toolbar=0&navpanes=0&view=FitH`}
              title={filename}
              style={{ width: '100%', height, border: 'none', display: 'block' }}
            />
            <div
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                gap: 8, padding: '6px 9px', borderTop: '1px solid var(--border)', background: 'var(--white)'
              }}
            >
              <span style={{ fontSize: 10.5, color: 'var(--txt3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {filename}
              </span>
              <a
                className="btn btn-sm"
                href={url}
                target="_blank"
                rel="noreferrer"
                style={{ flexShrink: 0 }}
              >
                <ExternalLink size={11} />
                Open in new tab
              </a>
            </div>
          </div>
        ) : (
          <div className="callout warn" style={{ marginBottom: 0 }}>
            <AlertTriangle size={15} />
            <div>
              <strong>{filename}</strong> isn&apos;t a PDF, so it can&apos;t be previewed here — and the
              analysis only starts when a <strong>PDF</strong> is added to the folder. Save this document as a
              PDF (or re-upload it as .xlsx, which we convert automatically) before sending it.
              <div style={{ marginTop: 8 }}>
                <a className="btn btn-sm" href={url} target="_blank" rel="noreferrer">
                  <ExternalLink size={11} />
                  Open the file
                </a>
              </div>
            </div>
          </div>
        ))}
    </div>
  );
}
