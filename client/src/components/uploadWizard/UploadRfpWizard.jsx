import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { X, UploadCloud } from 'lucide-react';
import {
  uploadRfp,
  getProposal,
  confirmHandoff,
  importFlowResults,
  getHandoffConfig
} from '../../api/proposals.api';
import { useToast } from '../../context/ToastContext';
import DetailsStep from './steps/DetailsStep';
import HandoffStep from './steps/HandoffStep';
import WaitStep from './steps/WaitStep';
import PasteStep from './steps/PasteStep';
import DoneStep from './steps/DoneStep';

const STEPS = [
  { key: 'details', label: 'Upload RFP' },
  { key: 'handoff', label: 'Send to OneDrive' },
  { key: 'wait', label: 'Processing' },
  { key: 'paste', label: 'Paste Results' },
  { key: 'done', label: 'Review' }
];

/**
 * Five-step wizard around the manual OneDrive round trip.
 *
 * All progress lives on the server (job.state + handoffConfirmedAt), so there
 * is no client-only state to lose — closing the browser mid-handoff and
 * reopening from the dashboard resumes exactly where it left off.
 */
export default function UploadRfpWizard({ onClose, resumeProposalId = null }) {
  const [proposalId, setProposalId] = useState(resumeProposalId);
  const [step, setStep] = useState(resumeProposalId ? null : 'details');
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const hydratedRef = useRef(false);

  const navigate = useNavigate();
  const showToast = useToast();
  const queryClient = useQueryClient();

  const { data: proposal } = useQuery({
    queryKey: ['proposal', proposalId],
    queryFn: () => getProposal(proposalId),
    enabled: !!proposalId
  });

  const { data: config } = useQuery({ queryKey: ['handoffConfig'], queryFn: getHandoffConfig });

  // Resume: pick the step from server state, once, so it doesn't fight the
  // user's own navigation afterwards.
  useEffect(() => {
    if (hydratedRef.current || !proposal || step !== null) return;
    hydratedRef.current = true;

    const state = proposal.job?.state;
    if (state === 'done' || proposal.sections?.length) {
      setStep('done');
      return;
    }
    if (state === 'awaiting_results') {
      const minWaitMs = (config?.minWaitMinutes ?? 5) * 60_000;
      const elapsed = proposal.handoffConfirmedAt
        ? Date.now() - new Date(proposal.handoffConfirmedAt).getTime()
        : 0;
      // Back after a long break — skip the timer and go straight to pasting.
      setStep(elapsed > minWaitMs ? 'paste' : 'wait');
      return;
    }
    setStep('handoff');
  }, [proposal, config, step]);

  const uploadMutation = useMutation({
    mutationFn: uploadRfp,
    onSuccess: (created) => {
      setProposalId(created._id);
      localStorage.setItem('lastProposalId', created._id);
      queryClient.setQueryData(['proposal', created._id], created);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      hydratedRef.current = true;
      setStep('handoff');
    },
    onError: (err) => showToast(err.response?.data?.message || 'Upload failed')
  });

  const handoffMutation = useMutation({
    mutationFn: () => confirmHandoff(proposalId),
    onSuccess: (updated) => {
      queryClient.setQueryData(['proposal', proposalId], updated);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      setStep('wait');
    },
    onError: (err) => showToast(err.response?.data?.message || 'Could not save')
  });

  const importMutation = useMutation({
    mutationFn: (json) => importFlowResults(proposalId, json),
    onSuccess: (data) => {
      setImportError('');
      setImportResult(data);
      queryClient.setQueryData(['proposal', proposalId], data.proposal);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      setStep('done');
    },
    onError: (err) => setImportError(err.response?.data?.message || 'Could not import that JSON')
  });

  function handleUpload({ org, title, deadline, file }) {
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

  function handleImport(json) {
    if (proposal?.sections?.length) {
      const ok = window.confirm(
        `This replaces the ${proposal.sections.length} requirements already imported, discarding any edits. Continue?`
      );
      if (!ok) return;
    }
    importMutation.mutate(json);
  }

  function openReview() {
    localStorage.setItem('lastProposalId', proposalId);
    onClose();
    navigate(`/proposals/${proposalId}/compliance`);
  }

  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.key === step));

  return (
    <div className="modal-overlay open" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-hdr">
          <div className="modal-title">
            <UploadCloud size={18} color="var(--navy)" />
            {resumeProposalId ? 'Continue RFP Handoff' : 'Upload RFP & Run Compliance Analysis'}
          </div>
          <button className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {step && step !== 'details' && (
          <div className="step-bar">
            {STEPS.map((s, i) => (
              <div className="step-item" key={s.key}>
                {i > 0 && <div className={`step-line${i <= activeIdx ? ' done' : ''}`} />}
                <div className="step-col">
                  <div className={`step-circle${i < activeIdx ? ' done' : i === activeIdx ? ' active' : ''}`}>
                    {i < activeIdx ? '✓' : i + 1}
                  </div>
                  <div className={`step-lbl${i === activeIdx ? ' active' : i < activeIdx ? ' done' : ''}`}>
                    {s.label}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {step === null && (
          <div className="modal-body" style={{ color: 'var(--txt3)', fontSize: 12 }}>Loading…</div>
        )}

        {step === 'details' && <DetailsStep onSubmit={handleUpload} pending={uploadMutation.isPending} />}

        {step === 'handoff' && proposal && (
          <HandoffStep
            proposal={proposal}
            config={config}
            pending={handoffMutation.isPending}
            onConfirm={() => handoffMutation.mutate()}
            onClose={onClose}
          />
        )}

        {step === 'wait' && proposal && (
          <WaitStep
            proposal={proposal}
            config={config}
            onReady={() => setStep('paste')}
            onClose={onClose}
          />
        )}

        {step === 'paste' && proposal && (
          <PasteStep
            proposal={proposal}
            config={config}
            pending={importMutation.isPending}
            error={importError}
            warnings={importResult?.warnings}
            onImport={handleImport}
          />
        )}

        {step === 'done' && proposal && (
          <DoneStep proposal={proposal} result={importResult} onOpen={openReview} />
        )}
      </div>
    </div>
  );
}
