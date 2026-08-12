import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, AlertTriangle, Search as SearchIcon } from 'lucide-react';
import { getProposals } from '../api/proposals.api';
import Kpi from '../components/common/Kpi';
import UploadRfpWizard from '../components/uploadWizard/UploadRfpWizard';
import { confColor, confBarColor } from '../utils/confidence';

const STATUS_BADGE = { Finalised: 'b-fin', 'In Review': 'b-rev', 'Needs Review': 'b-rev', 'Generating…': 'b-gen' };

export default function DashboardPage() {
  const [search, setSearch] = useState('');
  const [showWizard, setShowWizard] = useState(false);
  const navigate = useNavigate();

  const { data: proposals = [], isLoading, isError } = useQuery({
    queryKey: ['proposals', search],
    queryFn: () => getProposals(search)
  });

  const kpis = useMemo(() => {
    const total = proposals.length;
    const generating = proposals.filter((p) => p.stage === 'generating').length;
    const needsReview = proposals.filter((p) => p.stage === 'review' || p.stage === 'flagged').length;
    const flagged = proposals.reduce((sum, p) => sum + (p.flaggedCount || 0), 0);
    const finalised = proposals.filter((p) => p.stage === 'finalised').length;
    return { total, generating, needsReview, flagged, finalised };
  }, [proposals]);

  function openWorkspace(id) {
    localStorage.setItem('lastProposalId', id);
    navigate(`/proposals/${id}/workspace`);
  }

  return (
    <div style={{ padding: 16, overflowY: 'auto', height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Proposal Pipeline</div>
          <div style={{ fontSize: 11, color: 'var(--txt2)', marginTop: 3 }}>
            AI-generated proposals from uploaded client RFPs · matched against Sectona Specs + historical proposals
          </div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowWizard(true)}>
          <UploadCloud size={13} color="#fff" />Upload RFP
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 10, marginBottom: 14 }}>
        <Kpi color="var(--txt1)" value={kpis.total} label="Total Proposals" />
        <Kpi color="var(--blue)" value={kpis.generating} label="Generating" trend="Processing RFPs now" />
        <Kpi color="#C48010" value={kpis.needsReview} label="Needs Review" trend="Pending input" trendColor="#C48010" />
        <Kpi color="var(--red)" value={kpis.flagged} label="Flagged Items" trend="Unmatched reqs" trendColor="var(--red)" />
        <Kpi color="var(--green)" value={kpis.finalised} label="Finalised" trend="Exported & sent" trendColor="var(--green)" />
      </div>

      <div className="callout warn" style={{ marginBottom: 14 }}>
        <AlertTriangle size={16} color="#C48010" />
        <div>
          <strong>Zero Hallucination Policy:</strong> The system only fills information confidently supported by
          Sectona Specs or verified historical proposals. Unmatched or uncertain requirements are{' '}
          <strong>flagged for manual review — never invented</strong>.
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

        {proposals.map((p) => (
          <div className="pipeline-row" key={p._id} onClick={() => openWorkspace(p._id)}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600 }}>{p.title}</div>
              <div style={{ fontSize: 10.5, color: 'var(--txt2)', marginTop: 1 }}>
                {p.org} · <span style={{ color: 'var(--txt3)' }}>{p.reviewer}</span>
              </div>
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
            <div>
              <button className="btn btn-sm" style={{ fontSize: 10.5 }} onClick={(e) => { e.stopPropagation(); openWorkspace(p._id); }}>
                <SearchIcon size={11} />View
              </button>
            </div>
          </div>
        ))}
      </div>

      {showWizard && <UploadRfpWizard onClose={() => setShowWizard(false)} />}
    </div>
  );
}
