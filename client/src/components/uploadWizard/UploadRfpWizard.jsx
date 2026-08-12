import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { X, UploadCloud, FileCheck2 } from 'lucide-react';
import { uploadRfp, getProposal } from '../../api/proposals.api';
import { useToast } from '../../context/ToastContext';

const JOB_STEPS = [
  { key: 'queued', label: 'Queued' },
  { key: 'extracting', label: 'Extract & Analyse' },
  { key: 'matching', label: 'AI Matching' },
  { key: 'generating', label: 'Generate Draft' },
  { key: 'done', label: 'Ready' }
];

function stepIndex(state) {
  const idx = JOB_STEPS.findIndex((s) => s.key === state);
  return idx < 0 ? 0 : idx;
}

export default function UploadRfpWizard({ onClose }) {
  const [proposalId, setProposalId] = useState(null);
  const [file, setFile] = useState(null);
  const [org, setOrg] = useState('');
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);
  const navigate = useNavigate();
  const showToast = useToast();
  const queryClient = useQueryClient();

  const uploadMutation = useMutation({
    mutationFn: uploadRfp,
    onSuccess: (proposal) => {
      setProposalId(proposal._id);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
    },
    onError: (err) => showToast(err.response?.data?.message || 'Upload failed')
  });

  const { data: proposal } = useQuery({
    queryKey: ['proposal', proposalId],
    queryFn: () => getProposal(proposalId),
    enabled: !!proposalId,
    refetchInterval: (query) => {
      const state = query.state.data?.job?.state;
      return state === 'done' || state === 'failed' ? false : 1000;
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

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.[0]) setFile(e.dataTransfer.files[0]);
  }

  function openWorkspace() {
    localStorage.setItem('lastProposalId', proposalId);
    queryClient.invalidateQueries({ queryKey: ['proposals'] });
    onClose();
    navigate(`/proposals/${proposalId}/workspace`);
  }

  const job = proposal?.job || { state: 'queued', progress: 0, message: '' };
  const activeIdx = stepIndex(job.state === 'failed' ? 'queued' : job.state);

  return (
    <div className="modal-overlay open" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-hdr">
          <div className="modal-title"><UploadCloud size={18} color="var(--navy)" />Upload RFP &amp; Generate Proposal</div>
          <button className="modal-close" onClick={onClose}><X size={18} /></button>
        </div>

        {proposalId ? (
          <>
            <div className="step-bar">
              {JOB_STEPS.map((s, i) => (
                <div className="step-item" key={s.key}>
                  {i > 0 && <div className={`step-line${i <= activeIdx ? ' done' : ''}`} />}
                  <div className="step-col">
                    <div className={`step-circle${i < activeIdx ? ' done' : i === activeIdx ? ' active' : ''}`}>
                      {i < activeIdx ? '✓' : i + 1}
                    </div>
                    <div className={`step-lbl${i === activeIdx ? ' active' : i < activeIdx ? ' done' : ''}`}>{s.label}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="modal-body">
              <div style={{ background: 'var(--border)', borderRadius: 4, overflow: 'hidden', marginBottom: 13, height: 7 }}>
                <div
                  style={{
                    width: `${job.progress}%`,
                    height: '100%',
                    background: job.state === 'failed' ? 'var(--red)' : 'linear-gradient(90deg,var(--blue),var(--blue-l))',
                    transition: 'width .6s'
                  }}
                />
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--txt2)', marginBottom: 12 }}>{job.message}</div>
              {job.state === 'failed' && (
                <div className="callout warn">Processing failed. Check the server logs — the AI service adapter may need attention.</div>
              )}
              {job.state === 'done' && (
                <div className="callout success"><FileCheck2 size={16} />Draft ready — {proposal.sections?.length || 0} sections generated.</div>
              )}
            </div>
            <div className="modal-ftr">
              <span style={{ fontSize: 10.5, color: 'var(--txt3)' }}>
                {job.state === 'done' ? 'Processing complete' : 'Processing runs in the background — safe to wait here'}
              </span>
              <button className="btn btn-primary btn-sm" disabled={job.state !== 'done'} onClick={openWorkspace}>
                Open in Workspace
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="modal-body">
              <div className="callout">
                Upload the incoming client RFP. Requirements will be parsed and matched against Sectona Specs
                and historical proposals — unmatched requirements are flagged, never invented.
              </div>
              <div className="form-row single">
                <div className="form-group">
                  <label className="form-label">Client / Organisation Name <small>(required)</small></label>
                  <input className="form-input" value={org} onChange={(e) => setOrg(e.target.value)} placeholder="e.g. HDFC Bank" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Proposal Title</label>
                  <input className="form-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. PAM Procurement RFP" />
                </div>
                <div className="form-group">
                  <label className="form-label">Deadline</label>
                  <input className="form-input" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
                </div>
              </div>
              <div className="form-row single">
                <div className="form-group">
                  <label className="form-label">Upload RFP Document <small>(PDF or Word)</small></label>
                  <div
                    className={`upload-zone${dragging ? ' drag' : ''}${file ? ' has-file' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={handleDrop}
                  >
                    {file ? (
                      <>
                        <FileCheck2 size={30} color="var(--green)" />
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--green-txt)' }}>{file.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--green-txt)', marginTop: 4 }}>File ready for processing</div>
                      </>
                    ) : (
                      <>
                        <UploadCloud size={32} color="var(--txt3)" />
                        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Drop RFP here or click to browse</div>
                        <div style={{ fontSize: 11, color: 'var(--txt3)' }}>Supports PDF, DOCX · max 25MB</div>
                      </>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    style={{ display: 'none' }}
                    accept=".pdf,.doc,.docx"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </div>
              </div>
            </div>
            <div className="modal-ftr">
              <span style={{ fontSize: 10.5, color: 'var(--txt3)' }}>Step 1 of 2 · Upload the client RFP document</span>
              <button className="btn btn-primary btn-sm" type="submit" disabled={uploadMutation.isPending}>
                {uploadMutation.isPending ? 'Uploading…' : 'Upload & Process'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
