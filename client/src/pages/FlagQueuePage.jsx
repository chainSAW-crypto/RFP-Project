import { useQuery } from '@tanstack/react-query';
import { Flag as FlagIcon } from 'lucide-react';
import { getFlags } from '../api/proposals.api';
import { useToast } from '../context/ToastContext';

export default function FlagQueuePage() {
  const showToast = useToast();
  const { data: flags = [], isLoading } = useQuery({ queryKey: ['flags'], queryFn: getFlags });

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="ph">
        <span className="ph-title"><FlagIcon size={14} />Missing Capability Flag Queue</span>
        <span className="badge b-flag">{flags.length} flagged requirements</span>
      </div>
      <div style={{ padding: 13, overflowY: 'auto', flex: 1 }}>
        <div className="callout warn" style={{ marginBottom: 13 }}>
          <div>
            <strong>These requirements could not be confidently matched</strong> to Sectona Specs or any historical
            proposal. They are left blank in the draft and must be manually reviewed.
          </div>
        </div>

        {isLoading && <div style={{ color: 'var(--txt3)', fontSize: 12 }}>Loading…</div>}
        {!isLoading && flags.length === 0 && <div style={{ color: 'var(--txt3)', fontSize: 12 }}>No flagged requirements right now.</div>}

        {flags.map((f) => (
          <div className="miss-req" key={`${f.proposalId}-${f.sectionId}`}>
            <FlagIcon size={16} color="var(--orange)" />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 2 }}>{f.title}</div>
              <div style={{ fontSize: 10.5, color: 'var(--amber-txt)', marginBottom: 5 }}>{f.proposalTitle} · {f.org}</div>
              <div style={{ fontSize: 11.5, lineHeight: 1.6, marginBottom: 8 }}>{f.rfpReq}</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="resp-no">No</span>
                <button className="btn btn-sm" onClick={() => showToast('Marked for manual input')}>Add Response</button>
                <button className="btn btn-sm" onClick={() => showToast('Escalated to product team')}>Escalate</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
