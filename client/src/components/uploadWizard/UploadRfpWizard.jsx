import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  X, UploadCloud, FileCheck2, FileSpreadsheet, FileText, Send, Clock, ListChecks
} from 'lucide-react';
import { uploadRfp } from '../../api/proposals.api';
import { useToast } from '../../context/ToastContext';
import useModalBehaviour from '../../hooks/useModalBehaviour';

/**
 * Just the upload form now.
 *
 * Everything after the upload — the OneDrive handoff, the wait, uploading the
 * results — lives on /proposals/:id/handoff instead. That part of the flow
 * spans 5–20 minutes and is meant to be walked away from, which a modal
 * actively discourages; this modal only has to handle the ten seconds of
 * actual form-filling.
 */
// Mirrors the server's multer config, so a file that can't possibly succeed is
// rejected here instead of after a 25MB round trip.
const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXT = ['.pdf', '.doc', '.docx', '.xlsx'];

function rejectReason(file) {
  const ext = (file.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase();
  if (ext === '.xls') return 'Legacy .xls isn’t supported — re-save it as .xlsx and try again.';
  if (!ALLOWED_EXT.includes(ext)) {
    return `“${file.name}” is a ${ext || 'file with no extension'} — upload a PDF, Word or Excel (.xlsx) document.`;
  }
  if (file.size > MAX_BYTES) {
    return `“${file.name}” is ${(file.size / 1024 / 1024).toFixed(1)}MB — the limit is 25MB.`;
  }
  return '';
}

export default function UploadRfpWizard({ onClose }) {
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [org, setOrg] = useState('');
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  // Which of the two supported sources the picker is filtered to. Purely a UI
  // affordance — the drop zone still takes either and rejectReason() is the
  // only gate, so a dropped .xlsx while "PDF" is selected still works.
  const [format, setFormat] = useState('pdf');
  const fileInputRef = useRef(null);

  const navigate = useNavigate();
  const showToast = useToast();
  const queryClient = useQueryClient();

  const isXlsx = /\.xlsx$/i.test(file?.name || '');
  const isPdf = /\.pdf$/i.test(file?.name || '');

  // Local preview so the document can be checked before it's sent anywhere.
  // Revoked on change/unmount — object URLs leak the file until released.
  const [previewUrl, setPreviewUrl] = useState('');
  useEffect(() => {
    if (!file || !/\.pdf$/i.test(file.name)) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const uploadMutation = useMutation({
    mutationFn: (formData) => uploadRfp(formData, setProgress),
    onSuccess: (created) => {
      localStorage.setItem('lastProposalId', created._id);
      queryClient.setQueryData(['proposal', created._id], created);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      onClose();
      navigate(`/proposals/${created._id}/handoff`);
    },
    onError: (err) => {
      setProgress(0);
      showToast(err.response?.data?.message || 'Upload failed');
    }
  });

  /**
   * Single entry point for both the browse and the drop path — `accept` only
   * constrains the file picker, so dragging in a 200MB video used to sail
   * straight through to the server.
   */
  function chooseFile(picked) {
    if (!picked) return;
    const reason = rejectReason(picked);
    if (reason) {
      setFile(null);
      setFileError(reason);
      return;
    }
    setFileError('');
    setFile(picked);
    // Keep the tiles honest about what's actually loaded, however it got here.
    setFormat(/\.xlsx$/i.test(picked.name) ? 'xlsx' : 'pdf');
  }

  /** Picking a format opens the picker straight away — one click, not two. */
  function pickFormat(next) {
    if (busy) return;
    setFormat(next);
    setFileError('');
    // The <input accept> has to be re-rendered before the dialog opens or it
    // filters on the previous format.
    requestAnimationFrame(() => fileInputRef.current?.click());
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!org.trim() || !file) {
      showToast('Client name and RFP file are required');
      return;
    }
    const formData = new FormData();
    formData.append('org', org);
    formData.append('title', title || `${org} — RFP Response`);
    if (deadline) formData.append('deadline', deadline);
    formData.append('rfpFile', file);
    uploadMutation.mutate(formData);
  }

  const busy = uploadMutation.isPending;
  const modalRef = useModalBehaviour(busy ? null : onClose);
  // Once the bytes are up, the server is still converting/creating — say so
  // rather than parking a full bar with no explanation.
  const busyLabel = progress < 100 ? `Uploading… ${progress}%` : isXlsx ? 'Converting spreadsheet to PDF…' : 'Preparing…';

  return (
    <div className="modal-overlay open" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div
        className="modal"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Upload RFP"
        tabIndex={-1}
      >
        <div className="modal-hdr">
          <div className="modal-title">
            <UploadCloud size={18} color="var(--navy)" />
            Upload RFP
          </div>
          <button className="modal-close" onClick={onClose} disabled={busy}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Set expectations before they start — the wait in the middle is the
                surprising part, and knowing about it up front makes it fine. */}
            <div className="callout" style={{ alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>What happens next</div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Send size={12} /> You add it to OneDrive
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Clock size={12} /> ~5 min analysis
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <ListChecks size={12} /> You review &amp; export
                  </span>
                </div>
              </div>
            </div>

            <div className="form-row single">
              <div className="form-group">
                <label className="form-label">
                  Client / Organisation Name <small>(required)</small>
                </label>
                <input
                  className="form-input"
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                  placeholder="e.g. HDFC Bank"
                  disabled={busy}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Proposal Title</label>
                <input
                  className="form-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. PAM Procurement RFP"
                  disabled={busy}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Deadline</label>
                <input
                  className="form-input"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  disabled={busy}
                />
              </div>
            </div>

            <div className="form-row single">
              <div className="form-group">
                <label className="form-label">What are you starting from?</label>

                {/* Both routes end in the same place: the flow only triggers on
                    a PDF landing in OneDrive, so an .xlsx is converted server-
                    side at upload. Saying that here is the point — otherwise
                    people go and export to PDF themselves first. */}
                <div className="fmt-choice">
                  <button
                    type="button"
                    className={`fmt${format === 'pdf' ? ' on' : ''}`}
                    onClick={() => pickFormat('pdf')}
                    disabled={busy}
                    aria-pressed={format === 'pdf'}
                  >
                    <FileText size={19} color={format === 'pdf' ? 'var(--navy)' : 'var(--txt3)'} />
                    <span>
                      <span className="fmt-name">PDF document</span>
                      <span className="fmt-hint">Goes straight to the analysis</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`fmt${format === 'xlsx' ? ' on' : ''}`}
                    onClick={() => pickFormat('xlsx')}
                    disabled={busy}
                    aria-pressed={format === 'xlsx'}
                  >
                    <FileSpreadsheet size={19} color={format === 'xlsx' ? 'var(--navy)' : 'var(--txt3)'} />
                    <span>
                      <span className="fmt-name">Excel (.xlsx)</span>
                      <span className="fmt-hint">We convert it to PDF for you</span>
                    </span>
                  </button>
                </div>

                <div
                  className={`upload-zone${dragging ? ' drag' : ''}${file ? ' has-file' : ''}`}
                  onClick={() => !busy && fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    if (!busy) chooseFile(e.dataTransfer.files?.[0]);
                  }}
                >
                  {file ? (
                    <>
                      {isXlsx ? (
                        <FileSpreadsheet size={30} color="var(--green)" />
                      ) : (
                        <FileCheck2 size={30} color="var(--green)" />
                      )}
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--green-txt)' }}>{file.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--green-txt)', marginTop: 4 }}>
                        {isXlsx
                          ? "We'll convert this to a PDF — the analysis only starts for PDFs"
                          : 'Ready to upload'}
                      </div>
                    </>
                  ) : (
                    <>
                      <UploadCloud size={32} color="var(--txt3)" />
                      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                        {format === 'xlsx'
                          ? 'Drop the spreadsheet here or click to browse'
                          : 'Drop the RFP here or click to browse'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--txt3)' }}>
                        {format === 'xlsx' ? '.xlsx · up to 25MB' : 'PDF (or DOCX) · up to 25MB'}
                      </div>
                    </>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  style={{ display: 'none' }}
                  accept={format === 'xlsx' ? '.xlsx' : '.pdf,.doc,.docx'}
                  onChange={(e) => {
                    chooseFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                {fileError && (
                  <div className="callout warn" style={{ marginTop: 10, marginBottom: 0 }}>
                    <div>{fileError}</div>
                  </div>
                )}

                {previewUrl && (
                  <div
                    style={{
                      marginTop: 10,
                      border: '1px solid var(--border2)',
                      borderRadius: 'var(--r-sm)',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10.5, color: 'var(--txt2)', padding: '6px 9px',
                        background: 'var(--bg2)', borderBottom: '1px solid var(--border)'
                      }}
                    >
                      Check this is the right document before uploading
                    </div>
                    <iframe
                      src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`}
                      title={file.name}
                      style={{ width: '100%', height: 280, border: 'none', display: 'block' }}
                    />
                  </div>
                )}

                {file && !isPdf && !isXlsx && (
                  <div className="callout warn" style={{ marginTop: 10, marginBottom: 0 }}>
                    <div>
                      The analysis only starts when a <strong>PDF</strong> lands in the folder. Word documents
                      aren&apos;t converted automatically — save this as a PDF first, or upload the .xlsx
                      version and we&apos;ll convert it for you.
                    </div>
                  </div>
                )}
              </div>
            </div>

            {busy && (
              <>
                <div className="wait-bar">
                  <div className="wait-fill" style={{ width: `${Math.max(6, progress)}%`, transition: 'width .25s' }} />
                </div>
                <div style={{ fontSize: 11, color: 'var(--txt2)', marginTop: 6 }}>{busyLabel}</div>
              </>
            )}
          </div>

          <div className="modal-ftr">
            <span style={{ fontSize: 10.5, color: 'var(--txt3)' }}>Step 1 of 3 · Upload</span>
            <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>
              {busy ? 'Working…' : 'Upload & continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
