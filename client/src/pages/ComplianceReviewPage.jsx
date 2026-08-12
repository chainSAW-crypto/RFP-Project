import { useCallback, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Combine, Download, Trash2, CheckCircle2, ClipboardPaste } from 'lucide-react';
import {
  getProposal,
  updateSection,
  deleteSection,
  bulkDeleteSections,
  mergeSections,
  finalizeProposal,
  exportProposalXlsxUrl
} from '../api/proposals.api';
import { COMPLIANCE_STATUSES } from '../constants/compliance';
import ComplianceRow from '../components/compliance/ComplianceRow';
import MergeConfirmModal from '../components/compliance/MergeConfirmModal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToast } from '../context/ToastContext';

// Pseudo-filter: unresolved rows, whichever way they're unresolved.
const ATTENTION_FILTER = '__attention';

export default function ComplianceReviewPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const showToast = useToast();

  const [selected, setSelected] = useState(() => new Set());
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState(null); // {type:'delete'|'bulk'|'merge'|'finalise', section?}
  const [flashId, setFlashId] = useState(null);

  const { data: proposal, isLoading, isError } = useQuery({
    queryKey: ['proposal', id],
    queryFn: () => getProposal(id)
  });

  /**
   * Every mutating endpoint returns the whole proposal, so write it straight
   * into the cache instead of invalidating. Invalidating here would refetch a
   * large document on every cell save AND could land mid-typing, wiping the
   * value out of a cell the user is still editing.
   */
  const writeCache = useCallback(
    (updated) => queryClient.setQueryData(['proposal', id], updated),
    [queryClient, id]
  );
  const refreshList = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ['proposals'] }),
    [queryClient]
  );

  // Stable identity so React.memo on the rows actually holds.
  const handleSave = useCallback(
    (sectionId, payload) => updateSection(id, sectionId, payload).then(writeCache),
    [id, writeCache]
  );
  const handleToggle = useCallback((sectionId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }, []);
  const handleDelete = useCallback((section) => setDialog({ type: 'delete', section }), []);

  const structural = {
    onSuccess: (data) => {
      writeCache(data.proposal || data);
      refreshList();
      setSelected(new Set());
      setDialog(null);
    },
    onError: (err) => showToast(err?.response?.data?.message || 'Something went wrong')
  };

  const deleteMutation = useMutation({ mutationFn: (sid) => deleteSection(id, sid), ...structural });
  const bulkMutation = useMutation({ mutationFn: (ids) => bulkDeleteSections(id, ids), ...structural });
  const mergeMutation = useMutation({
    mutationFn: (ids) => mergeSections(id, ids),
    ...structural,
    onSuccess: (data) => {
      structural.onSuccess(data);
      setFlashId(data.mergedSectionId);
      setTimeout(() => {
        document.getElementById(data.mergedSectionId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      setTimeout(() => setFlashId(null), 1800);
    }
  });
  const finaliseMutation = useMutation({
    mutationFn: () => finalizeProposal(id),
    onSuccess: (p) => {
      writeCache(p);
      refreshList();
      setDialog(null);
      showToast('Proposal finalised');
    }
  });

  const sections = useMemo(() => proposal?.sections || [], [proposal]);

  /** A row is unresolved if it's flagged Must Review or still awaiting a merge decision. */
  const needsAttention = (s) => s.reviewFlag === 'Must Review' || s.complianceStatus === 'Needs Decision';

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sections.filter((s) => {
      if (statusFilter === ATTENTION_FILTER) {
        if (!needsAttention(s)) return false;
      } else if (statusFilter !== 'All' && s.complianceStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return `${s.clauseId} ${s.title} ${s.content}`.toLowerCase().includes(q);
    });
  }, [sections, statusFilter, search]);

  const counts = useMemo(() => {
    const byStatus = {};
    COMPLIANCE_STATUSES.forEach((s) => (byStatus[s] = 0));
    let mustReview = 0;
    let attention = 0;
    sections.forEach((s) => {
      byStatus[s.complianceStatus] = (byStatus[s.complianceStatus] || 0) + 1;
      if (s.reviewFlag === 'Must Review') mustReview += 1;
      // Counted per row, not per condition — a merged row is usually both.
      if (needsAttention(s)) attention += 1;
    });
    return { byStatus, mustReview, attention, pendingDecision: byStatus['Needs Decision'] || 0 };
  }, [sections]);

  const selectedSections = useMemo(
    () => sections.filter((s) => selected.has(s._id)),
    [sections, selected]
  );

  const allVisibleSelected = visible.length > 0 && visible.every((s) => selected.has(s._id));
  const toggleAllVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((s) => next.delete(s._id));
      else visible.forEach((s) => next.add(s._id));
      return next;
    });
  };

  function doExport() {
    window.open(exportProposalXlsxUrl(id), '_blank');
    showToast('Exporting compliance sheet as .xlsx…');
  }

  /**
   * Export and finalise both stop if anything is still unresolved. These are
   * the two points where work leaves the building, so an unreviewed row going
   * out to the client is exactly what a warning is for.
   */
  function guard(action) {
    if (counts.attention > 0) {
      setDialog({ type: 'attentionWarn', action });
      return;
    }
    if (action === 'export') doExport();
    else finaliseMutation.mutate();
  }

  /** Shows the user the rows the warning is about, rather than just blocking. */
  function reviewOutstanding() {
    setStatusFilter(ATTENTION_FILTER);
    setSearch('');
    setDialog(null);
  }

  if (isLoading) {
    return <div style={{ padding: 24, textAlign: 'center', color: 'var(--txt3)', fontSize: 12 }}>Loading proposal…</div>;
  }
  if (isError || !proposal) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: 'var(--red)', fontSize: 12 }}>
        Could not reach the API — is the server running?
      </div>
    );
  }

  // Results haven't been pasted in yet — send them back to the handoff wizard.
  if (!sections.length) {
    return (
      <div style={{ padding: 20 }}>
        <div className="ph">
          <div className="ph-title">{proposal.title}</div>
        </div>
        <div className="callout warn" style={{ marginTop: 14 }}>
          <ClipboardPaste size={15} />
          <div>
            No results have been imported for this proposal yet. Finish the OneDrive handoff and paste the
            flow&apos;s result JSON to populate this table.
          </div>
        </div>
        <Link className="btn btn-primary" to={`/proposals/${id}/handoff`}>
          Continue the handoff
        </Link>
      </div>
    );
  }

  return (
    <div style={{ padding: 20 }}>
      <div className="ph" style={{ marginBottom: 10 }}>
        <div>
          <div className="ph-title">{proposal.title}</div>
          <div style={{ fontSize: 11, color: 'var(--txt2)', marginTop: 2 }}>
            {proposal.org} · {sections.length} requirements · {counts.mustReview} must review
            {counts.pendingDecision > 0 && ` · ${counts.pendingDecision} needs decision`}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-export btn-sm" onClick={() => guard('export')}>
            <Download size={12} />
            Export .xlsx
          </button>
          <button
            className="btn btn-success btn-sm"
            onClick={() => guard('finalise')}
            disabled={proposal.stage === 'finalised'}
          >
            <CheckCircle2 size={12} />
            {proposal.stage === 'finalised' ? 'Finalised' : 'Finalise'}
          </button>
        </div>
      </div>

      <div
        className="legend"
        style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}
      >
        <button
          className={`chip-filter${statusFilter === 'All' ? ' ac' : ''}`}
          onClick={() => setStatusFilter('All')}
        >
          All {sections.length}
        </button>
        {counts.attention > 0 && (
          <button
            className={`chip-filter${statusFilter === ATTENTION_FILTER ? ' ac' : ''}`}
            style={
              statusFilter === ATTENTION_FILTER
                ? undefined
                : { borderColor: '#F2C070', color: 'var(--amber-txt)', background: 'var(--amber-bg)' }
            }
            onClick={() => setStatusFilter(ATTENTION_FILTER)}
          >
            Needs attention {counts.attention}
          </button>
        )}
        {COMPLIANCE_STATUSES.map((s) => (
          <button
            key={s}
            className={`chip-filter${statusFilter === s ? ' ac' : ''}`}
            onClick={() => setStatusFilter(s)}
          >
            {s} {counts.byStatus[s] || 0}
          </button>
        ))}

        <input
          className="form-input"
          style={{ width: 220, marginLeft: 'auto', fontSize: 11.5, padding: '5px 9px' }}
          placeholder="Search id, requirement or reason…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <button
          className="btn btn-sm"
          disabled={selected.size < 2}
          onClick={() => setDialog({ type: 'merge' })}
        >
          <Combine size={12} />
          Merge{selected.size >= 2 ? ` ${selected.size}` : ''}
        </button>
        <button
          className="btn btn-danger btn-sm"
          disabled={selected.size < 1}
          onClick={() => setDialog({ type: 'bulk' })}
        >
          <Trash2 size={12} />
          Delete{selected.size ? ` ${selected.size}` : ''}
        </button>
      </div>

      <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-md)', overflow: 'auto', maxHeight: 'calc(100vh - 250px)' }}>
        <table className="q-table compliance">
          <thead>
            <tr>
              <th style={{ width: 32 }}>
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleAllVisible}
                  aria-label="Select all visible rows"
                />
              </th>
              <th style={{ width: 90 }}>Req ID</th>
              <th style={{ minWidth: 260 }}>Requirement</th>
              {/* Wide enough for "Insufficient Evidence" — a select shows the
                  selected option verbatim, so a narrow column just clips it. */}
              <th style={{ width: 176 }}>Compliance</th>
              <th style={{ width: 136 }}>Review Flag</th>
              <th style={{ width: 86 }}>Confidence</th>
              <th style={{ minWidth: 320 }}>Reason / Remark</th>
              <th style={{ width: 56 }} />
            </tr>
          </thead>
          <tbody>
            {visible.map((s) => (
              <ComplianceRow
                key={s._id}
                section={s}
                selected={selected.has(s._id)}
                flash={flashId === s._id}
                onToggle={handleToggle}
                onSave={handleSave}
                onDelete={handleDelete}
              />
            ))}
          </tbody>
        </table>

        {!visible.length && (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--txt3)', fontSize: 12 }}>
            No requirements match this filter.
          </div>
        )}
      </div>

      {dialog?.type === 'delete' && (
        <ConfirmModal
          title="Delete this requirement?"
          confirmLabel="Delete"
          busy={deleteMutation.isPending}
          onCancel={() => setDialog(null)}
          onConfirm={() => deleteMutation.mutate(dialog.section._id)}
        >
          <strong>{dialog.section.clauseId}</strong> — {dialog.section.title.slice(0, 160)}
          <br />
          <br />
          This can&apos;t be undone. You can always re-paste the original JSON to start over.
        </ConfirmModal>
      )}

      {dialog?.type === 'bulk' && (
        <ConfirmModal
          title={`Delete ${selected.size} requirements?`}
          confirmLabel={`Delete ${selected.size}`}
          busy={bulkMutation.isPending}
          onCancel={() => setDialog(null)}
          onConfirm={() => bulkMutation.mutate([...selected])}
        >
          {selectedSections.map((s) => s.clauseId).join(', ')}
          <br />
          <br />
          This can&apos;t be undone. You can always re-paste the original JSON to start over.
        </ConfirmModal>
      )}

      {dialog?.type === 'merge' && (
        <MergeConfirmModal
          sections={selectedSections}
          busy={mergeMutation.isPending}
          onCancel={() => setDialog(null)}
          onConfirm={() => mergeMutation.mutate([...selected])}
        />
      )}

      {dialog?.type === 'attentionWarn' && (
        <ConfirmModal
          title={`${counts.attention} ${counts.attention === 1 ? 'requirement still needs' : 'requirements still need'} review`}
          confirmLabel={dialog.action === 'export' ? 'Export anyway' : 'Finalise anyway'}
          confirmClass={dialog.action === 'export' ? 'btn-export' : 'btn-success'}
          busy={finaliseMutation.isPending}
          extraAction={{ label: 'Review them', onClick: reviewOutstanding }}
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            if (dialog.action === 'export') doExport();
            else finaliseMutation.mutate();
          }}
        >
          <ul style={{ margin: '0 0 10px 16px' }}>
            {counts.mustReview > 0 && (
              <li>
                <strong>{counts.mustReview}</strong> flagged <strong>Must Review</strong> — the analysis
                wasn&apos;t confident enough to answer {counts.mustReview === 1 ? 'it' : 'them'}.
              </li>
            )}
            {counts.pendingDecision > 0 && (
              <li>
                <strong>{counts.pendingDecision}</strong> merged{' '}
                {counts.pendingDecision === 1 ? 'row is' : 'rows are'} marked <strong>Needs Decision</strong> —
                nobody has ruled on the combined requirement yet.
              </li>
            )}
          </ul>
          {dialog.action === 'export'
            ? 'They will go into the spreadsheet with those flags, exactly as they are.'
            : 'Finalising marks this proposal as ready to send with those flags still on it.'}
        </ConfirmModal>
      )}
    </div>
  );
}
