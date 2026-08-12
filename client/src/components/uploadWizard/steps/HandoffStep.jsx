import { useRef, useState } from 'react';
import { FileCheck2, Download, ExternalLink, Copy, AlertTriangle } from 'lucide-react';
import { rfpFileUrl, convertXlsxToPdf } from '../../../api/proposals.api';
import { useToast } from '../../../context/ToastContext';

/** Saves a Blob to disk — the convert endpoint is a POST, so window.open can't do it. */
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function HandoffStep({ proposal, config, onConfirm, onClose, pending }) {
  const showToast = useToast();
  const [converting, setConverting] = useState(false);
  const convertInputRef = useRef(null);

  const folderName = config?.inputFolderName || 'RFP Gen';
  const wasConverted = /\.xlsx$/i.test(proposal.rfpFileName || '');

  async function handleConvert(file) {
    if (!file) return;
    setConverting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { blob, warning } = await convertXlsxToPdf(formData);
      downloadBlob(blob, `${file.name.replace(/\.xlsx$/i, '')}.pdf`);
      showToast(warning || 'Converted — check your downloads');
    } catch (err) {
      // The error body is a Blob because responseType is 'blob'.
      let message = 'Conversion failed';
      try {
        message = JSON.parse(await err.response?.data?.text())?.message || message;
      } catch { /* keep the fallback */ }
      showToast(message);
    } finally {
      setConverting(false);
    }
  }

  return (
    <>
      <div className="modal-body">
        {wasConverted && (
          <div className="callout success">
            <FileCheck2 size={16} />
            <div>
              Your spreadsheet was converted to a PDF automatically — the flow only starts when a <em>PDF</em>{' '}
              is added, so send the converted file below rather than the original .xlsx.
            </div>
          </div>
        )}

        {proposal.handoffConversionWarning && (
          <div className="callout warn">
            <AlertTriangle size={16} />
            <div>{proposal.handoffConversionWarning}</div>
          </div>
        )}

        <div className="step-note">
          <div className="step-num">1</div>
          <div>
            Download the PDF below — this is the exact file the analysis needs.
          </div>
        </div>
        <div className="step-note">
          <div className="step-num">2</div>
          <div>
            Open the <strong>{folderName}</strong> folder in OneDrive and drop the PDF in.
          </div>
        </div>
        <div className="step-note">
          <div className="step-num">3</div>
          <div>
            The analysis starts when the file is <strong>created</strong>. Re-running the same document? Rename
            it first (e.g. add <code>-v2</code>) — re-uploading the same name counts as an edit and won&apos;t
            start anything.
          </div>
        </div>

        <div className="file-card" style={{ marginTop: 14 }}>
          <FileCheck2 size={22} color="var(--green)" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {proposal.handoffFileName || proposal.rfpFileName}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--txt3)' }}>Send this file</div>
          </div>
          <a
            className="btn btn-primary btn-sm"
            href={rfpFileUrl(proposal)}
            download={proposal.handoffFileName || proposal.rfpFileName}
          >
            <Download size={12} />
            Download
          </a>
        </div>

        {config?.inputFolderUrl ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm" onClick={() => window.open(config.inputFolderUrl, '_blank')}>
              <ExternalLink size={12} />
              Open {folderName} folder
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                navigator.clipboard?.writeText(config.inputFolderUrl);
                showToast('Folder link copied');
              }}
            >
              <Copy size={12} />
              Copy link
            </button>
          </div>
        ) : (
          <div className="callout warn">
            <AlertTriangle size={16} />
            <div>
              The OneDrive folder link isn&apos;t configured yet. Ask your administrator to set{' '}
              <code>ONEDRIVE_INPUT_FOLDER_URL</code> in the server environment, or open the{' '}
              <strong>{folderName}</strong> folder manually.
            </div>
          </div>
        )}

        <details style={{ marginTop: 14 }}>
          <summary style={{ fontSize: 11.5, color: 'var(--txt2)', cursor: 'pointer' }}>
            Need to convert a different .xlsx to PDF?
          </summary>
          <div style={{ marginTop: 9 }}>
            <button
              className="btn btn-sm"
              disabled={converting}
              onClick={() => convertInputRef.current?.click()}
            >
              {converting ? 'Converting…' : 'Choose a spreadsheet'}
            </button>
            <input
              ref={convertInputRef}
              type="file"
              accept=".xlsx"
              style={{ display: 'none' }}
              onChange={(e) => {
                handleConvert(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </details>
      </div>

      <div className="modal-ftr">
        <button className="btn btn-sm" onClick={onClose}>
          I&apos;ll do this later
        </button>
        <button className="btn btn-primary btn-sm" onClick={onConfirm} disabled={pending}>
          {pending ? 'Saving…' : "I've added it to the folder →"}
        </button>
      </div>
    </>
  );
}
