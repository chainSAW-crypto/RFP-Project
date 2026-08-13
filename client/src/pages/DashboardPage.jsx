import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, Info, Search as SearchIcon, Send, ClipboardPaste, Trash2 } from 'lucide-react';
import { getProposals, deleteProposal } from '../api/proposals.api';
import Kpi from '../components/common/Kpi';
import ConfirmModal from '../components/common/ConfirmModal';
import UploadRfpWizard from '../components/uploadWizard/UploadRfpWizard';
import { useToast } from '../context/ToastContext';
import { confColor, confBarColor } from '../utils/confidence';

const STATUS_BADGE = {
  Finalised: 'b-fin',
  'In Review': 'b-rev',
  'Needs Review': 'b-rev',
  'Generating…': 'b-gen',
  'Awaiting OneDrive Handoff': 'b-pending',
  'Awaiting Results': 'b-gen'
};

const AWAITING = new Set(['awaiting_handoff', 'awaiting_results']);

/**
 * A proposal mid-handoff has to be resumable — the user may well have closed
 * the browser while the analysis ran — so the row action names the next step
 * rather than a generic "View".
 */
function nextAction(p) {
  if (p.stage === 'awaiting_handoff') return { label: 'Resume handoff', icon: <Send size={11} /> };
  if (p.stage === 'awaiting_results') return { label: 'Paste results', icon: <ClipboardPaste size={11} /> };
  return { label: 'Review', icon: <SearchIcon size={11} /> };
}

/**
 * A two-dot echo of the handoff pipeline, so the dashboard answers "which half
 * is this waiting on" without opening anything.
 */
function PipelineDots({ stage }) {
  if (!AWAITING.has(stage)) return null;
  const sent = stage === 'awaiting_results';
  const dot = (filled, colour, title) => (
    <span
      title={title}
      style={{
        width: 7, height: 7, borderRadius: '50%', display: 'inline-block',
        background: filled ? colour : 'transparent',
        border: filled ? 'none' : '1.5px solid var(--border2)'
      }}
    />
  );
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
      {dot(true, sent ? 'var(--green)' : 'var(--orange)', sent ? 'Document sent' : 'Document not sent yet')}
      {dot(false, '', 'Results not imported yet')}
      <span style={{ fontSize: 9.5, color: 'var(--txt3)' }}>
        {sent ? 'awaiting results' : 'awaiting document'}
      </span>
    </span>
  );
}

export default function DashboardPage() {
  const [search, setSearch] = useState('');
  const [showWizard, setShowWizard] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToast();

  const { data: proposals = [], isLoading, isError } = useQuery({
    queryKey: ['proposals', search],
    queryFn: () => getProposals(search)
  });

  const deleteMutation = useMutation({
    mutationFn: (proposal) => deleteProposal(proposal._id),
    onSuccess: (_data, proposal) => {
      // The sidebar links to whatever this points at, so a stale id would send
      // the user to a page that no longer exists.
      if (localStorage.getItem('lastProposalId') === proposal._id) {
        localStorage.removeItem('lastProposalId');
      }
      queryClient.removeQueries({ queryKey: ['proposal', proposal._id] });
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      queryClient.invalidateQueries({ queryKey: ['flags'] });
      setPendingDelete(null);
      showToast(`Deleted “${proposal.title}”`);
    },
    onError: (err) => {
      setPendingDelete(null);
      showToast(err?.response?.data?.message || 'Could not delete that proposal');
    }
  });

  const kpis = useMemo(() => {
    const total = proposals.length;
    const awaiting = proposals.filter((p) => AWAITING.has(p.stage)).length;
    const needsReview = proposals.filter((p) => p.stage === 'review' || p.stage === 'flagged').length;
    const flagged = proposals.reduce((sum, p) => sum + (p.flaggedCount || 0), 0);
    const finalised = proposals.filter((p) => p.stage === 'finalised').length;
    return { total, awaiting, needsReview, flagged, finalised };
  }, [proposals]);

  function openProposal(p) {
    localStorage.setItem('lastProposalId', p._id);
    // Mid-handoff proposals go to their status board rather than reopening a
    // modal, so the wait has a real page to live on.
    navigate(AWAITING.has(p.stage) ? `/proposals/${p._id}/handoff` : `/proposals/${p._id}/compliance`);
  }

  return (
    <div style={{ padding: 16, overflowY: 'auto', height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Proposal Pipeline</div>
          <div style={{ fontSize: 11, color: 'var(--txt2)', marginTop: 3 }}>
            Client RFPs analysed through the shared OneDrive workflow, then reviewed and exported here
          </div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowWizard(true)}>
          <UploadCloud size={13} color="#fff" />Upload RFP
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 10, marginBottom: 14 }}>
        <Kpi color="var(--txt1)" value={kpis.total} label="Total Proposals" />
        <Kpi color="var(--purple)" value={kpis.awaiting} label="Awaiting OneDrive" trend="Handoff in progress" trendColor="var(--purple)" />
        <Kpi color="#C48010" value={kpis.needsReview} label="Needs Review" trend="Pending input" trendColor="#C48010" />
        <Kpi color="var(--red)" value={kpis.flagged} label="Must-Review Items" trend="Flagged requirements" trendColor="var(--red)" />
        <Kpi color="var(--green)" value={kpis.finalised} label="Finalised" trend="Exported & sent" trendColor="var(--green)" />
      </div>

      <div className="callout" style={{ marginBottom: 14 }}>
        <Info size={16} />
        <div>
          <strong>How this works:</strong> upload an RFP here, place it in the shared OneDrive folder to run the
          compliance analysis, then paste the resulting file back. Every requirement stays{' '}
          <strong>editable and human-approved</strong> before export.
        </div>
      </div>

      <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', overflow: 'hidden', boxShadow: 'var(--sh-sm)' }}>
        <div className="ph">
          <span className="ph-title">All Proposal Responses</span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search proposals…"
                style={{ border: '1px solid var(--border2)', borderRadius: 'var(--r-sm)', padding: '4px 9px', fontSize: 11, width: 160 }}
              />
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => setShowWizard(true)}>
              <UploadCloud size={12} color="#fff" />Upload RFP
            </button>
          </div>
        </div>
        <div className="pipeline-hdr">
          <span>Proposal / Client</span><span>Confidence</span><span>Flagged</span><span>Status</span><span>Deadline</span><span>Action</span>
        </div>

        {isLoading && <div style={{ padding: 24, textAlign: 'center', color: 'var(--txt3)', fontSize: 12 }}>Loading proposals…</div>}
        {isError && <div style={{ padding: 24, textAlign: 'center', color: 'var(--red)', fontSize: 12 }}>Could not reach the API — is the server running?</div>}
        {!isLoading && !isError && proposals.length === 0 && (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--txt3)', fontSize: 12 }}>No proposals yet — upload an RFP to get started.</div>
        )}

        {proposals.map((p) => {
          const action = nextAction(p);
          return (
            <div className="pipeline-row" key={p._id} onClick={() => openProposal(p)}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>{p.title}</div>
                <div style={{ fontSize: 10.5, color: 'var(--txt2)', marginTop: 1 }}>
                  {p.org} · <span style={{ color: 'var(--txt3)' }}>{p.reviewer}</span>
                </div>
                <PipelineDots stage={p.stage} />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: confColor(p.overallConfidence) }}>
                  {p.overallConfidence ? `${p.overallConfidence}%` : '—'}
                </div>
                {!!p.overallConfidence && (
                  <div className="score-bar"><div className="score-fill" style={{ width: `${p.overallConfidence}%`, background: confBarColor(p.overallConfidence) }} /></div>
                )}
              </div>
              <div>
                {p.flaggedCount ? <span className="badge b-flag">{p.flaggedCount}</span> : <span style={{ color: 'var(--txt3)', fontSize: 11 }}>—</span>}
              </div>
              <div><span className={`badge ${STATUS_BADGE[p.status] || 'b-new'}`}>{p.status}</span></div>
              <div style={{ fontSize: 11, color: p.status === 'Finalised' ? 'var(--green)' : 'var(--txt2)' }}>
                {p.deadline ? new Date(p.deadline).toLocaleDateString() : '—'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <button
                  className="btn btn-sm"
                  style={{ fontSize: 10.5 }}
                  onClick={(e) => { e.stopPropagation(); openProposal(p); }}
                >
                  {action.icon}{action.label}
                </button>
                <button
                  className="btn btn-sm"
                  title={`Delete ${p.title}`}
                  aria-label={`Delete ${p.title}`}
                  style={{ padding: '4px 6px', color: 'var(--red)' }}
                  onClick={(e) => { e.stopPropagation(); setPendingDelete(p); }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {showWizard && <UploadRfpWizard onClose={() => setShowWizard(false)} />}

      {pendingDelete && (
        <ConfirmModal
          title="Delete this proposal?"
          confirmLabel="Delete permanently"
          busy={deleteMutation.isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => deleteMutation.mutate(pendingDelete)}
        >
          <div>
            <strong>{pendingDelete.title}</strong> ({pendingDelete.org}) and its{' '}
            <strong>{pendingDelete.sections?.length || 0} requirement rows</strong> will be removed, along
            with the uploaded document. This cannot be undone — you would have to upload the RFP and
            import its results again.
          </div>
        </ConfirmModal>
      )}
    </div>
  );
}
