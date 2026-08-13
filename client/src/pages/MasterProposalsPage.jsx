import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Library, Plus } from 'lucide-react';
import {
  getMasterProposals,
  createMasterProposal,
  setDefaultMasterProposal,
  archiveMasterProposal,
  restoreMasterProposal
} from '../api/masterProposals.api';
import Kpi from '../components/common/Kpi';
import ApiError from '../components/common/ApiError';
import { useToast } from '../context/ToastContext';

const emptyForm = { name: '', version: 'v1.0', industry: 'All Industries', productLine: 'PAM Core', owner: '' };

export default function MasterProposalsPage() {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const queryClient = useQueryClient();
  const showToast = useToast();

  // Fetched whole and filtered here: re-querying per keystroke made the list
  // flicker, and the KPIs below are meant to describe the repository rather
  // than whatever the search happens to match.
  const { data: allItems = [], isError } = useQuery({
    queryKey: ['masterProposals'],
    queryFn: () => getMasterProposals()
  });

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((p) =>
      `${p.name || ''} ${p.owner || ''} ${p.industry || ''} ${p.productLine || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [allItems, search]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['masterProposals'] });
  const onMutationError = (fallback) => (err) =>
    showToast(err?.response?.data?.message || fallback);

  const createMutation = useMutation({
    mutationFn: createMasterProposal,
    onSuccess: () => { invalidate(); setShowForm(false); setForm(emptyForm); showToast('Master proposal saved and indexed ✓'); },
    onError: onMutationError('Could not save that master proposal')
  });
  const setDefaultMutation = useMutation({
    mutationFn: setDefaultMasterProposal,
    onSuccess: () => { invalidate(); showToast('Default proposal template updated'); },
    onError: onMutationError('Could not set that as the default')
  });
  const archiveMutation = useMutation({
    mutationFn: archiveMasterProposal,
    onSuccess: () => { invalidate(); showToast('Proposal archived'); },
    onError: onMutationError('Could not archive')
  });
  const restoreMutation = useMutation({
    mutationFn: restoreMasterProposal,
    onSuccess: () => { invalidate(); showToast('Proposal restored to active'); },
    onError: onMutationError('Could not restore')
  });

  const total = allItems.length;
  const active = allItems.filter((p) => p.status === 'active').length;
  const archived = allItems.filter((p) => p.status === 'archived').length;
  const def = allItems.filter((p) => p.isDefault).length;

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="ph">
        <span className="ph-title"><Library size={14} color="var(--navy)" />Master Proposal Repository</span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search proposals…"
            style={{ border: '1px solid var(--border2)', borderRadius: 'var(--r-sm)', padding: '4px 9px', fontSize: 11, width: 170 }}
          />
          <button className="btn btn-primary btn-sm" onClick={() => setShowForm((v) => !v)}><Plus size={12} color="#fff" />Add Master Proposal</button>
        </div>
      </div>

      <div style={{ padding: 14, overflowY: 'auto', flex: 1, background: 'var(--bg)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, marginBottom: 16 }}>
          <Kpi color="var(--navy)" value={total} label="Total Master Proposals" />
          <Kpi color="var(--blue)" value={def} label="Default Template" />
          <Kpi color="var(--green)" value={active} label="Active Sources" />
          <Kpi color="#C48010" value={archived} label="Archived" />
        </div>

        {showForm && (
          <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', padding: 16, marginBottom: 16, boxShadow: 'var(--sh-sm)' }}>
            <div className="form-row single">
              <div className="form-group">
                <label className="form-label">Proposal Name</label>
                <input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Sectona PAM — Healthcare Sector" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Version</label>
                <input className="form-input" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Owner</label>
                <input className="form-input" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} placeholder="e.g. Rohan M." />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-sm" onClick={() => setShowForm(false)}>Cancel</button>
              <button className="btn btn-primary btn-sm" disabled={!form.name.trim()} onClick={() => createMutation.mutate(form)}>Save &amp; Index</button>
            </div>
          </div>
        )}

        <div style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', overflow: 'hidden', boxShadow: 'var(--sh-sm)' }}>
          <div style={{ background: 'var(--bg2)', borderBottom: '1px solid var(--border)', display: 'grid', gridTemplateColumns: '2.4fr 90px 130px 130px 90px 90px 160px', padding: '8px 14px', fontSize: 10, fontWeight: 700, color: 'var(--txt2)', textTransform: 'uppercase' }}>
            <span>Proposal Name</span><span>Version</span><span>Industry</span><span>Product Line</span><span>Owner</span><span>Status</span><span>Actions</span>
          </div>
          {isError && (
            <div style={{ padding: 14 }}>
              <ApiError what="the master proposal repository" onRetry={invalidate} />
            </div>
          )}
          {!isError && items.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--txt3)', fontSize: 12 }}>
              {search.trim() ? `No master proposals match “${search.trim()}”.` : 'No master proposals yet.'}
            </div>
          )}
          {items.map((p) => {
            const archivedRow = p.status === 'archived';
            return (
              <div key={p._id} style={{ display: 'grid', gridTemplateColumns: '2.4fr 90px 130px 130px 90px 90px 160px', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid var(--border)', fontSize: 11.5, background: archivedRow ? 'var(--bg2)' : 'var(--white)' }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: archivedRow ? 'var(--txt3)' : undefined }}>
                    {p.name}{p.isDefault && <span style={{ fontSize: 9, background: 'var(--navy)', color: '#fff', padding: '1px 6px', borderRadius: 4, marginLeft: 5 }}>DEFAULT</span>}
                  </div>
                </div>
                <div style={{ color: 'var(--txt2)' }}>{p.version}</div>
                <div style={{ color: 'var(--txt2)', fontSize: 11 }}>{p.industry}</div>
                <div style={{ color: 'var(--txt2)', fontSize: 11 }}>{p.productLine}</div>
                <div style={{ color: 'var(--txt2)' }}>{p.owner}</div>
                <div>
                  {archivedRow
                    ? <span style={{ fontSize: 9.5, background: '#E0E6F0', color: 'var(--txt3)', padding: '2px 8px', borderRadius: 10 }}>Archived</span>
                    : p.isDefault
                      ? <span style={{ fontSize: 9.5, background: '#DFF0FB', color: '#0E5A9A', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>Default</span>
                      : <span style={{ fontSize: 9.5, background: 'var(--green-bg)', color: 'var(--green-txt)', padding: '2px 8px', borderRadius: 10 }}>Active</span>}
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {archivedRow ? (
                    <button className="btn btn-sm" style={{ fontSize: 10 }} onClick={() => restoreMutation.mutate(p._id)}>Restore</button>
                  ) : (
                    <>
                      {!p.isDefault && <button className="btn btn-sm" style={{ fontSize: 10 }} onClick={() => setDefaultMutation.mutate(p._id)}>Set Default</button>}
                      <button className="btn btn-sm" style={{ fontSize: 10 }} onClick={() => archiveMutation.mutate(p._id)}>Archive</button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
