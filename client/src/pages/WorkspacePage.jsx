import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileText, Database, History as HistoryIcon } from 'lucide-react';
import { getProposal, exportProposalUrl } from '../api/proposals.api';
import { confPct } from '../utils/confidence';
import { useToast } from '../context/ToastContext';

function ResponseBadge({ response }) {
  if (response === 'Yes') return <span className="resp-yes">Yes</span>;
  if (response === 'No') return <span className="resp-no">No</span>;
  return <span className="resp-partial">Partial</span>;
}

export default function WorkspacePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();

  const { data: proposal, isLoading, isError } = useQuery({
    queryKey: ['proposal', id],
    queryFn: () => getProposal(id)
  });

  if (isLoading) return <div style={{ padding: 20 }}>Loading workspace…</div>;
  if (isError || !proposal) return <div style={{ padding: 20 }}>Could not load this proposal.</div>;

  const sections = proposal.sections || [];
  const sourcesUsed = [...new Set(sections.map((s) => s.sourceDoc).filter(Boolean))];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="legend">
        <span style={{ fontSize: 11, fontWeight: 700, marginRight: 4 }}>Confidence:</span>
        <div className="leg-item"><div className="leg-dot" style={{ background: 'var(--green)' }} />High ≥85% · auto-accepted</div>
        <div className="leg-item"><div className="leg-dot" style={{ background: '#C48010' }} />Medium 60-84% · needs review</div>
        <div className="leg-item"><div className="leg-dot" style={{ background: 'var(--red)' }} />Low &lt;60% · manual required</div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 5 }}>
          <button className="btn btn-sm" onClick={() => navigate(`/proposals/${id}/review`)}>Review all</button>
          <button
            className="btn btn-export btn-sm"
            onClick={() => { window.open(exportProposalUrl(id), '_blank'); showToast('Exporting proposal as .docx…'); }}
          >
            Export .docx
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '215px 1fr 215px', flex: 1, minHeight: 0 }}>
        <div style={{ borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', background: 'var(--white)' }}>
          <div className="ph"><span className="ph-title"><FileText size={14} />RFP Details</span></div>
          <div style={{ padding: 12, overflowY: 'auto', flex: 1, fontSize: 11.5 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 2 }}>{proposal.title}</div>
            <div style={{ color: 'var(--txt2)', marginBottom: 2 }}>{proposal.org}</div>
            <div style={{ fontSize: 10, color: 'var(--txt3)', marginBottom: 12 }}>
              {sections.length} requirements · {proposal.historicalMatchCount || 0} historical matches
            </div>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--txt2)', textTransform: 'uppercase', marginBottom: 5 }}>Primary Source</div>
            <div style={{ background: 'var(--green-bg)', border: '1px solid #9ACC85', borderRadius: 'var(--r-sm)', padding: '7px 10px', fontSize: 11, color: 'var(--green-txt)', marginBottom: 12 }}>
              <Database size={13} style={{ marginRight: 6 }} />{proposal.primarySource}
            </div>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--txt2)', textTransform: 'uppercase', marginBottom: 6 }}>Proposal Sections</div>
            {sections.map((s) => (
              <div
                key={s._id}
                className="sec-nav-item"
                onClick={() => document.getElementById(s._id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              >
                <span style={{ fontSize: 11, lineHeight: 1.35, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</span>
                <span style={{ fontSize: 9.5, fontWeight: 700, marginLeft: 4, color: s.response === 'Yes' ? 'var(--green)' : s.response === 'No' ? 'var(--red)' : '#C48010' }}>
                  {s.response || '—'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', background: '#FAFBFD' }}>
          <div className="ph"><span className="ph-title">AI-Generated Proposal Draft</span></div>
          <div style={{ padding: 13, overflowY: 'auto', flex: 1 }}>
            {sections.length === 0 ? (
              <div style={{ color: 'var(--txt3)', fontSize: 12 }}>No sections yet — this proposal may still be processing.</div>
            ) : (
              <table className="q-table">
                <thead>
                  <tr>
                    <th style={{ width: 32 }}>#</th>
                    <th style={{ minWidth: 220 }}>Questionnaire</th>
                    <th style={{ width: 90 }}>Response</th>
                    <th>Detailed Remark</th>
                    <th style={{ width: 130 }}>URL Reference</th>
                    <th style={{ width: 70 }}>Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {sections.map((s) => (
                    <tr id={s._id} key={s._id} style={{ background: s.response === 'No' ? 'var(--red-bg)' : s.response === 'Partial' ? 'var(--amber-bg)' : undefined }}>
                      <td><span className="q-num">{s.clauseId}</span></td>
                      <td><span className="q-text">{s.title}</span></td>
                      <td style={{ textAlign: 'center' }}><ResponseBadge response={s.response} /></td>
                      <td><span style={{ fontSize: 11, lineHeight: 1.6 }}>{s.content}</span></td>
                      <td>
                        {s.sourceUrl && s.sourceUrl !== 'N/A' ? (
                          <a className="url-ref" href={s.sourceUrl} target="_blank" rel="noreferrer">{s.sourceDoc || 'Link'}</a>
                        ) : (
                          <span className="url-na">N/A</span>
                        )}
                        {s.sourceDoc && <div style={{ fontSize: 9.5, color: 'var(--txt3)', marginTop: 3 }}>p.{s.sourcePage}</div>}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {s.confidence ? <span className={`pct pct-${confPct(s.confidence)}`}>{s.confidence}%</span> : <span className="badge b-flag">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--white)' }}>
            <div style={{ fontSize: 11, color: 'var(--txt2)' }}>
              Overall confidence: <strong style={{ color: '#C48010' }}>{proposal.overallConfidence}%</strong> · {sections.length} sections
            </div>
            <button className="btn btn-warn btn-sm" onClick={() => navigate('/flags')}>View flags</button>
          </div>
        </div>

        <div style={{ borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column', background: 'var(--white)' }}>
          <div className="ph"><span className="ph-title"><HistoryIcon size={14} />Source Documents</span></div>
          <div style={{ padding: 12, overflowY: 'auto', flex: 1 }}>
            {sourcesUsed.length === 0 && <div style={{ color: 'var(--txt3)', fontSize: 11.5 }}>No sources cited yet.</div>}
            {sourcesUsed.map((doc) => (
              <div className="ref-card" key={doc}>
                <div style={{ fontSize: 11, fontWeight: 600 }}>{doc}</div>
                <div style={{ marginTop: 5 }}><span className="spec-chip">Cited</span></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
