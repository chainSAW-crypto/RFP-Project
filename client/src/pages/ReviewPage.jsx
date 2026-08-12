import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { getProposal, updateSection, finalizeProposal } from '../api/proposals.api';
import { confPct } from '../utils/confidence';
import { useToast } from '../context/ToastContext';

export default function ReviewPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [drafts, setDrafts] = useState({});

  const { data: proposal, isLoading } = useQuery({
    queryKey: ['proposal', id],
    queryFn: () => getProposal(id)
  });

  const sectionMutation = useMutation({
    mutationFn: ({ sectionId, payload }) => updateSection(id, sectionId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['proposal', id] })
  });

  const finalizeMutation = useMutation({
    mutationFn: () => finalizeProposal(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['proposal', id] });
      showToast('Proposal finalised');
    }
  });

  if (isLoading) return <div style={{ padding: 20 }}>Loading…</div>;
  if (!proposal) return <div style={{ padding: 20 }}>Proposal not found.</div>;

  const sections = proposal.sections || [];
  const reviewedCount = sections.filter((s) => s.status !== 'review').length;

  function setResponse(section, response) {
    sectionMutation.mutate({ sectionId: section._id, payload: { response } });
  }

  function saveEdit(section) {
    const content = drafts[section._id] ?? section.content;
    sectionMutation.mutate({ sectionId: section._id, payload: { content } });
    showToast('Remark updated');
  }

  function accept(section) {
    sectionMutation.mutate({ sectionId: section._id, payload: { status: 'auto' } });
    showToast('Response accepted');
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 250px', height: '100%' }}>
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="ph">
          <span className="ph-title">Section-by-Section Review</span>
          <span className="badge b-rev">{sections.length - reviewedCount} pending</span>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, padding: 12, display: 'flex', flexDirection: 'column' }}>
          {sections.map((s) => {
            const isFlagged = s.status === 'flagged';
            return (
              <div className="rev-card" key={s._id}>
                <div className="rev-card-hdr">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 9.5, fontWeight: 700, background: 'var(--white)', color: 'var(--txt3)', padding: '2px 7px', borderRadius: 4, border: '1px solid var(--border)' }}>{s.clauseId}</span>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>{s.title}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {s.confidence ? <span className={`pct pct-${confPct(s.confidence)}`}>{s.confidence}%</span> : <span className="badge b-flag">—</span>}
                    <span className={`badge ${s.status === 'auto' ? 'b-fin' : s.status === 'flagged' ? 'b-flag' : 'b-rev'}`}>
                      {s.status === 'auto' ? 'Auto-accepted' : s.status === 'flagged' ? 'Needs Input' : 'Pending Review'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr 1fr', borderTop: '1px solid var(--border)' }}>
                  <div className="rev-req-col">
                    <div className="rev-col-label">RFP Questionnaire</div>
                    <div style={{ fontSize: 11.5, color: 'var(--txt2)', lineHeight: 1.7, fontStyle: 'italic' }}>{s.rfpReq}</div>
                  </div>

                  <div className="rev-ai-col" style={{ borderLeft: '1px solid var(--border)' }}>
                    <div className="rev-col-label">Detailed Remark</div>
                    {isFlagged ? (
                      <div className="flag-box">{s.content}</div>
                    ) : (
                      <textarea
                        className="edit-area"
                        rows={4}
                        value={drafts[s._id] ?? s.content}
                        onChange={(e) => setDrafts((d) => ({ ...d, [s._id]: e.target.value }))}
                        onBlur={() => drafts[s._id] !== undefined && drafts[s._id] !== s.content && saveEdit(s)}
                      />
                    )}
                  </div>

                  <div style={{ padding: '12px 14px', background: 'var(--bg2)', borderLeft: '1px solid var(--border)' }}>
                    <div className="rev-col-label">Response</div>
                    <div className="ynp-group">
                      <button className={`ynp-btn y${s.response === 'Yes' ? ' active' : ''}`} onClick={() => setResponse(s, 'Yes')}>Yes</button>
                      <button className={`ynp-btn p${s.response === 'Partial' ? ' active' : ''}`} onClick={() => setResponse(s, 'Partial')}>Partial</button>
                      <button className={`ynp-btn n${s.response === 'No' ? ' active' : ''}`} onClick={() => setResponse(s, 'No')}>No</button>
                    </div>
                  </div>
                </div>

                <div className="rev-actions">
                  {!isFlagged && s.status !== 'auto' && (
                    <button className="btn btn-success btn-sm" onClick={() => accept(s)}><CheckCircle2 size={11} />Accept</button>
                  )}
                  {isFlagged && <button className="btn btn-warn btn-sm">Add Manual Response</button>}
                  <span style={{ fontSize: 10, color: 'var(--txt3)', marginLeft: 4 }}>AI Confidence: {s.confidence || 'N/A'}{s.confidence ? '%' : ''}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column', background: 'var(--white)' }}>
        <div className="ph"><span className="ph-title">Review Progress</span></div>
        <div style={{ padding: 13, overflowY: 'auto', flex: 1 }}>
          <div style={{ textAlign: 'center', padding: '14px 0 16px' }}>
            <div style={{ fontSize: 34, fontWeight: 700 }}>
              {reviewedCount}<span style={{ fontSize: 17, color: 'var(--txt2)' }}>/{sections.length}</span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--txt2)', marginTop: 3 }}>sections reviewed</div>
          </div>
          <button
            className="btn btn-success btn-sm"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={() => finalizeMutation.mutate()}
          >
            Finalise &amp; Submit
          </button>
        </div>
      </div>
    </div>
  );
}
