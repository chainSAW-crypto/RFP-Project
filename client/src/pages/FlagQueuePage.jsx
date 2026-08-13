import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Flag as FlagIcon, ExternalLink } from 'lucide-react';
import { getFlags } from '../api/proposals.api';
import { STATUS_STYLE } from '../constants/compliance';
import ApiError from '../components/common/ApiError';

export default function FlagQueuePage() {
  const queryClient = useQueryClient();
  const { data: flags = [], isLoading, isError } = useQuery({ queryKey: ['flags'], queryFn: getFlags });

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="ph">
        <span className="ph-title"><FlagIcon size={14} />Must-Review Queue</span>
        {/* Don't assert "0 flagged" before the answer is known. */}
        <span className="badge b-flag">
          {isLoading ? 'Loading…' : isError ? 'Unavailable' : `${flags.length} flagged requirements`}
        </span>
      </div>
      <div style={{ padding: 13, overflowY: 'auto', flex: 1 }}>
        <div className="callout warn" style={{ marginBottom: 13 }}>
          <div>
            <strong>These requirements were flagged as Must Review</strong> by the compliance analysis — usually
            because no supporting evidence was found. Open the proposal to set the verdict and edit the response.
          </div>
        </div>

        {isLoading && <div style={{ color: 'var(--txt3)', fontSize: 12 }}>Loading…</div>}
        {isError && (
          <ApiError
            what="the flag queue"
            onRetry={() => queryClient.invalidateQueries({ queryKey: ['flags'] })}
          />
        )}
        {!isLoading && !isError && flags.length === 0 && (
          <div style={{ color: 'var(--txt3)', fontSize: 12 }}>No flagged requirements right now.</div>
        )}

        {flags.map((f) => {
          const style = STATUS_STYLE[f.complianceStatus] || {};
          return (
            <div className="miss-req" key={`${f.proposalId}-${f.sectionId}`}>
              <FlagIcon size={16} color="var(--orange)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 2 }}>
                  {f.clauseId && f.clauseId !== '—' ? `${f.clauseId} · ` : ''}{f.title}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--amber-txt)', marginBottom: 5 }}>
                  {f.proposalTitle} · {f.org}
                </div>
                {f.content && (
                  <div style={{ fontSize: 11.5, lineHeight: 1.6, marginBottom: 8 }}>{f.content}</div>
                )}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {f.complianceStatus && (
                    <span className={`badge ${style.badge || 'b-flag'}`}>{f.complianceStatus}</span>
                  )}
                  {typeof f.confidence === 'number' && (
                    <span style={{ fontSize: 10.5, color: 'var(--txt3)' }}>{f.confidence}% confidence</span>
                  )}
                  <Link className="btn btn-sm" to={`/proposals/${f.proposalId}/compliance`}>
                    <ExternalLink size={11} />
                    Open in Compliance Review
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
