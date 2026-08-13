import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, XCircle, PlusCircle } from 'lucide-react';
import { getQaEntries, getPendingQaEntries, createQaEntry, approveQaEntry, rejectQaEntry } from '../api/qa.api';
import { useToast } from '../context/ToastContext';
import useDebouncedValue from '../hooks/useDebouncedValue';
import ApiError from '../components/common/ApiError';

const emptyForm = { question: '', answer: '', category: '', area: '', tags: '', owner: '' };

export default function QaPage() {
  const [tab, setTab] = useState('browse');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyForm);
  const queryClient = useQueryClient();
  const showToast = useToast();

  // Debounced so the list isn't re-queried (and blanked) on every keystroke.
  const debouncedSearch = useDebouncedValue(search, 300);

  const { data: entries = [], isError: entriesError } = useQuery({
    queryKey: ['qa', debouncedSearch],
    queryFn: () => getQaEntries({ q: debouncedSearch }),
    placeholderData: keepPreviousData
  });
  const { data: pending = [], isError: pendingError } = useQuery({
    queryKey: ['qaPending'],
    queryFn: getPendingQaEntries
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['qa'] });
    queryClient.invalidateQueries({ queryKey: ['qaPending'] });
  };

  const onMutationError = (fallback) => (err) =>
    showToast(err?.response?.data?.message || fallback);

  const createMutation = useMutation({
    mutationFn: (payload) => createQaEntry(payload),
    // A draft is not a submission: sending the user to Pending with
    // "Submitted for approval" dropped them on a tab their entry wasn't on.
    onSuccess: (_data, payload) => {
      invalidate();
      setForm(emptyForm);
      if (payload.status === 'Pending') {
        setTab('pending');
        showToast('Submitted for approval');
      } else {
        setTab('browse');
        showToast('Saved as a draft — submit it for approval when it’s ready');
      }
    },
    onError: onMutationError('Could not save that entry')
  });
  const approveMutation = useMutation({
    mutationFn: approveQaEntry,
    onSuccess: () => { invalidate(); showToast('Q&A entry approved and added to knowledge base ✓'); },
    onError: onMutationError('Could not approve that entry')
  });
  const rejectMutation = useMutation({
    mutationFn: rejectQaEntry,
    onSuccess: () => { invalidate(); showToast('Entry rejected'); },
    onError: onMutationError('Could not reject that entry')
  });

  function submit(asPending) {
    if (!form.question.trim() || !form.answer.trim()) return showToast('Question and Answer are both required');
    createMutation.mutate({
      question: form.question,
      answer: form.answer,
      category: form.category || 'General',
      area: form.area || 'PAM Core',
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      owner: form.owner || 'You',
      status: asPending ? 'Pending' : 'Draft'
    });
  }

  const approvedCount = entries.filter((e) => e.status === 'Approved').length;

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', background: 'var(--white)', borderBottom: '1px solid var(--border)', padding: '0 14px', alignItems: 'center' }}>
        {/* Buttons, not divs — these were unreachable by keyboard entirely. */}
        <button type="button" role="tab" aria-selected={tab === 'browse'} className={`tab${tab === 'browse' ? ' ac' : ''}`} onClick={() => setTab('browse')}>Browse Q&amp;A</button>
        <button type="button" role="tab" aria-selected={tab === 'add'} className={`tab${tab === 'add' ? ' ac' : ''}`} onClick={() => setTab('add')}>Add New Entry</button>
        <button type="button" role="tab" aria-selected={tab === 'pending'} className={`tab${tab === 'pending' ? ' ac' : ''}`} onClick={() => setTab('pending')}>Pending Approval</button>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 7, padding: '6px 4px' }}>
          <span className="badge b-gen">{approvedCount} Approved</span>
          <span className="badge b-rev">{pending.length} Pending</span>
        </div>
      </div>

      {tab === 'browse' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: 14, background: 'var(--bg)' }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions, answers, tags…"
            style={{ border: '1px solid var(--border2)', borderRadius: 'var(--r-sm)', padding: '6px 11px', fontSize: 11.5, width: '100%', marginBottom: 12 }}
          />
          {entriesError && (
            <ApiError
              what="the Q&A library"
              onRetry={() => queryClient.invalidateQueries({ queryKey: ['qa'] })}
            />
          )}
          {!entriesError && entries.length === 0 && (
            <div style={{ color: 'var(--txt3)', fontSize: 12, textAlign: 'center', padding: 30 }}>
              {search.trim() ? `No Q&A entries match “${search.trim()}”.` : 'No Q&A entries yet.'}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {entries.map((e) => (
              <div key={e._id} style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', overflow: 'hidden', boxShadow: 'var(--sh-sm)' }}>
                <div style={{ padding: '9px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg2)' }}>
                  <div style={{ display: 'flex', gap: 7 }}>
                    <span style={{ fontSize: 9.5, background: 'var(--purple-bg)', color: 'var(--purple-txt)', padding: '2px 8px', borderRadius: 4, fontWeight: 700 }}>{e.category}</span>
                    <span style={{ fontSize: 9.5, background: 'var(--blue-xl)', color: 'var(--blue)', padding: '2px 8px', borderRadius: 4 }}>{e.area}</span>
                  </div>
                  <span style={{ fontSize: 9.5, background: e.status === 'Approved' ? 'var(--green-bg)' : 'var(--amber-bg)', color: e.status === 'Approved' ? 'var(--green-txt)' : 'var(--amber-txt)', padding: '2px 9px', borderRadius: 4, fontWeight: 700 }}>{e.status}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr' }}>
                  <div style={{ padding: '12px 14px', borderRight: '1px solid var(--border)', background: 'var(--bg2)' }}>
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--txt2)', marginBottom: 6, textTransform: 'uppercase' }}>Question</div>
                    <div style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.6 }}>{e.question}</div>
                  </div>
                  <div style={{ padding: '12px 14px' }}>
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--txt2)', marginBottom: 6, textTransform: 'uppercase' }}>Standard Answer</div>
                    <div style={{ fontSize: 11.5, lineHeight: 1.7 }}>{e.answer}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'add' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: 14, background: 'var(--bg)' }}>
          <div style={{ maxWidth: 760, margin: '0 auto', background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', padding: 18, boxShadow: 'var(--sh-md)' }}>
            <div className="callout" style={{ marginBottom: 14 }}>
              <div>
                Capture SME knowledge not covered in proposal documents. Only <strong>Approved</strong>{' '}
                entries are used during AI generation.
              </div>
            </div>
            <div className="form-row single">
              <div className="form-group">
                <label className="form-label">Question</label>
                <textarea className="edit-area" rows={2} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} placeholder="e.g. Does Sectona support Just-In-Time Access?" />
              </div>
            </div>
            <div className="form-row single">
              <div className="form-group">
                <label className="form-label">Standard Answer</label>
                <textarea className="edit-area" rows={4} value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Category</label>
                <input className="form-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Product Area</label>
                <input className="form-input" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Tags (comma separated)</label>
                <input className="form-input" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Source / Owner</label>
                <input className="form-input" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <button className="btn btn-sm btn-warn" onClick={() => submit(false)}>Save as Draft</button>
              <button className="btn btn-primary btn-sm" onClick={() => submit(true)}><PlusCircle size={11} />Submit for Approval</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'pending' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: 14, background: 'var(--bg)' }}>
          {pendingError && (
            <ApiError
              what="the approval queue"
              onRetry={() => queryClient.invalidateQueries({ queryKey: ['qaPending'] })}
            />
          )}
          {!pendingError && pending.length === 0 && (
            <div style={{ color: 'var(--txt3)', fontSize: 12, textAlign: 'center', padding: 30 }}>No entries pending approval.</div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {pending.map((e) => (
              <div key={e._id} style={{ background: 'var(--white)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', overflow: 'hidden', boxShadow: 'var(--sh-sm)' }}>
                <div style={{ padding: '9px 14px', background: 'var(--amber-bg)', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 9.5, fontWeight: 700 }}>{e.category} · {e.area}</span>
                  <span style={{ fontSize: 10, color: 'var(--txt3)' }}>By {e.owner}</span>
                </div>
                <div style={{ padding: '12px 14px' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>{e.question}</div>
                  <div style={{ fontSize: 11.5, lineHeight: 1.7 }}>{e.answer}</div>
                </div>
                <div style={{ padding: '8px 14px', display: 'flex', gap: 6, background: 'var(--bg2)' }}>
                  <button className="btn btn-success btn-sm" onClick={() => approveMutation.mutate(e._id)}><CheckCircle2 size={10} />Approve &amp; Add to KB</button>
                  <button className="btn btn-danger btn-sm" onClick={() => rejectMutation.mutate(e._id)}><XCircle size={10} />Reject</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
