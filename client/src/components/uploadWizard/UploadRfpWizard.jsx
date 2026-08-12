import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { X, UploadCloud, FileCheck2, FileSpreadsheet, Send, Clock, ListChecks } from 'lucide-react';
import { uploadRfp } from '../../api/proposals.api';
import { useToast } from '../../context/ToastContext';

/**
 * Just the upload form now.
 *
 * Everything after the upload — the OneDrive handoff, the wait, pasting the
 * results — lives on /proposals/:id/handoff instead. That part of the flow
 * spans 5–20 minutes and is meant to be walked away from, which a modal
 * actively discourages; this modal only has to handle the ten seconds of
 * actual form-filling.
 */
export default function UploadRfpWizard({ onClose }) {
  const [file, setFile] = useState(null);
  const [org, setOrg] = useState('');
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef(null);

  const navigate = useNavigate();
  const showToast = useToast();
  const queryClient = useQueryClient();

  const isXlsx = /\.xlsx$/i.test(file?.name || '');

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
  // Once the bytes are up, the server is still converting/creating — say so
  // rather than parking a full bar with no explanation.
  const busyLabel = progress < 100 ? `Uploading… ${progress}%` : isXlsx ? 'Converting spreadsheet to PDF…' : 'Preparing…';

  return (
    <div className="modal-overlay open" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal">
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
                <label className="form-label">
                  RFP Document <small>(PDF, Word or Excel)</small>
                </label>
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
                    if (!busy && e.dataTransfer.files?.[0]) setFile(e.dataTransfer.files[0]);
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
                        Drop the RFP here or click to browse
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--txt3)' }}>PDF, DOCX or XLSX · up to 25MB</div>
                    </>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  style={{ display: 'none' }}
                  accept=".pdf,.doc,.docx,.xlsx"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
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
