import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Download, ExternalLink, Copy, FileCheck2, AlertTriangle, ArrowRight
} from 'lucide-react';
import {
  getProposal, getHandoffConfig, confirmHandoff, importFlowResults, rfpFileUrl, convertXlsxToPdf
} from '../api/proposals.api';
import { useToast } from '../context/ToastContext';
import PipelineLane from '../components/handoff/PipelineLane';
import PasteResultsPanel from '../components/handoff/PasteResultsPanel';
import DocumentPreview from '../components/handoff/DocumentPreview';

function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * The handoff status board.
 *
 * A full page rather than a modal on purpose: the middle of this flow is a
 * 5–20 minute wait the user is meant to walk away from, and a modal signals the
 * opposite ("finish this now"). A page is bookmarkable, survives a refresh, and
 * can be returned to from the dashboard.
 *
 * The flow is two artefacts, not five steps: the document going out and the
 * results file coming back. Each is a lane whose state tells you at a glance
 * which half is outstanding.
 */
export default function HandoffPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const queryClient = useQueryClient();

  const [now, setNow] = useState(() => Date.now());
  const [pasting, setPasting] = useState(false);
  const [importError, setImportError] = useState('');
  const [converting, setConverting] = useState(false);
  const convertInputRef = useRef(null);

  const { data: proposal, isLoading, isError } = useQuery({
    queryKey: ['proposal', id],
    queryFn: () => getProposal(id)
  });
  const { data: config } = useQuery({ queryKey: ['handoffConfig'], queryFn: getHandoffConfig });

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const handoffMutation = useMutation({
    mutationFn: () => confirmHandoff(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['proposal', id], updated);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      showToast(`Analysis started — results are usually ready in about ${config?.minWaitMinutes ?? 5} minutes.`, 5000);
    },
    onError: (err) => showToast(err.response?.data?.message || 'Could not save')
  });

  const importMutation = useMutation({
    mutationFn: (json) => importFlowResults(id, json),
    onSuccess: (data) => {
      setImportError('');
      setPasting(false);
      queryClient.setQueryData(['proposal', id], data.proposal);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      showToast(
        data.warnings?.length
          ? `Imported ${data.imported} requirements with ${data.warnings.length} note(s)`
          : `Imported ${data.imported} requirements`
      );
      navigate(`/proposals/${id}/compliance`);
    },
    onError: (err) => setImportError(err.response?.data?.message || 'Could not import that JSON')
  });

  async function handleConvert(file) {
    if (!file) return;
    setConverting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { blob, warning } = await convertXlsxToPdf(formData);
      downloadBlob(blob, `${file.name.replace(/\.xlsx$/i, '')}.pdf`);
      showToast(warning || 'Converted — check your downloads');
    } catch (err) {
      let message = 'Conversion failed';
      try {
        message = JSON.parse(await err.response?.data?.text())?.message || message;
      } catch { /* keep the fallback */ }
      showToast(message);
    } finally {
      setConverting(false);
    }
  }

  if (isLoading) {
    return <div style={{ padding: 24, color: 'var(--txt3)', fontSize: 12 }}>Loading…</div>;
  }
  if (isError || !proposal) {
    return (
      <div style={{ padding: 24, color: 'var(--red)', fontSize: 12 }}>
        Could not load this proposal — is the server running?
      </div>
    );
  }

  const imported = (proposal.sections?.length || 0) > 0;
  const sent = !!proposal.handoffConfirmedAt;
  const folderName = config?.inputFolderName || 'RFP Gen';
  const wasConverted = /\.xlsx$/i.test(proposal.rfpFileName || '');

  // The flow names its output after the document it processed.
  const handoffName = proposal.handoffFileName || proposal.rfpFileName || '';
  const expectedResultName = handoffName ? `${handoffName.replace(/\.[^.]+$/, '')}.json` : '';

  const minWaitMs = (config?.minWaitMinutes ?? 5) * 60_000;
  const elapsedMs = sent ? now - new Date(proposal.handoffConfirmedAt).getTime() : 0;
  const pastMinimum = elapsedMs >= minWaitMs;

  // Lane 2 only becomes "yours to act on" once the wait has elapsed; before
  // that it is genuinely just waiting, and nagging would be noise.
  const resultsState = imported ? 'done' : !sent ? 'idle' : pastMinimum ? 'attn' : 'active';

  return (
    <div style={{ padding: 20, overflowY: 'auto', height: '100%' }}>
      <Link
        to="/"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--txt2)', textDecoration: 'none', marginBottom: 12 }}
      >
        <ArrowLeft size={13} />
        Back to pipeline
      </Link>

      {/* Same max-width as the lanes, so the status badge sits over the content
          column instead of drifting to the far edge of a wide screen. */}
      <div className="pipe">
        <div style={{ marginBottom: 6, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{proposal.title}</div>
            <div style={{ fontSize: 11.5, color: 'var(--txt2)', marginTop: 2 }}>
              {proposal.org} · {proposal.rfpFileName}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <span className={`badge ${imported ? 'b-fin' : sent ? 'b-gen' : 'b-pending'}`}>{proposal.status}</span>
            {imported && (
              <button className="btn btn-primary btn-sm" onClick={() => navigate(`/proposals/${id}/compliance`)}>
                Compliance review
                <ArrowRight size={12} />
              </button>
            )}
          </div>
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--txt3)', margin: '10px 0 18px', lineHeight: 1.6 }}>
          Two things have to happen: your document goes into the shared OneDrive folder, and the results file
          comes back. This page tracks both — it&apos;s safe to close and come back to.
        </div>
      </div>

      <div className="pipe">
        {/* ---------------------------------------------- lane 1: document out */}
        <PipelineLane
          state={sent ? 'done' : 'attn'}
          title={sent ? 'RFP document sent' : 'Send the RFP document'}
          subtitle={
            sent ? (
              <>Added to the <strong>{folderName}</strong> folder{proposal.handoffConfirmedAt && ` at ${new Date(proposal.handoffConfirmedAt).toLocaleTimeString()}`}.</>
            ) : (
              <>
                Download the file below and drop it into the <strong>{folderName}</strong> folder in OneDrive.
                The analysis starts the moment a PDF is <em>added</em> — so if you&apos;re re-running the same
                document, rename it first (e.g. add <code>-v2</code>), otherwise it counts as an edit and
                nothing happens.
              </>
            )
          }
          actions={
            !sent && (
              <>
                <a className="btn btn-primary btn-sm" href={rfpFileUrl(proposal)} download={proposal.handoffFileName || proposal.rfpFileName}>
                  <Download size={12} />
                  Download {proposal.handoffFileName || proposal.rfpFileName}
                </a>
                {config?.inputFolderUrl && (
                  <>
                    <button className="btn btn-sm" onClick={() => window.open(config.inputFolderUrl, '_blank')}>
                      <ExternalLink size={12} />
                      Open {folderName}
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(config.inputFolderUrl);
                        showToast('Folder link copied');
                      }}
                    >
                      <Copy size={12} />
                      Copy link
                    </button>
                  </>
                )}
                <button
                  className="btn btn-success btn-sm"
                  onClick={() => handoffMutation.mutate()}
                  disabled={handoffMutation.isPending}
                >
                  {handoffMutation.isPending ? 'Saving…' : "I've added it"}
                  <ArrowRight size={12} />
                </button>
              </>
            )
          }
        >
          {!sent && wasConverted && (
            <div className="callout success" style={{ marginTop: 10, marginBottom: 0 }}>
              <FileCheck2 size={15} />
              <div>
                Your spreadsheet was converted to a PDF automatically — send that, not the original
                <code> .xlsx</code>. The analysis only starts for PDFs.
              </div>
            </div>
          )}

          {!sent && proposal.handoffConversionWarning && (
            <div className="callout warn" style={{ marginTop: 10, marginBottom: 0 }}>
              <AlertTriangle size={15} />
              <div>{proposal.handoffConversionWarning}</div>
            </div>
          )}

          {!sent && !config?.inputFolderUrl && (
            <div className="callout warn" style={{ marginTop: 10, marginBottom: 0 }}>
              <AlertTriangle size={15} />
              <div>
                The OneDrive folder link isn&apos;t configured. Ask your administrator to set
                <code> ONEDRIVE_INPUT_FOLDER_URL</code>, or open the <strong>{folderName}</strong> folder
                yourself.
              </div>
            </div>
          )}

          {/* Check it's the right document before it goes anywhere — collapsed
              once sent, since by then it's a record rather than a decision. */}
          <DocumentPreview
            url={rfpFileUrl(proposal)}
            filename={proposal.handoffFileName || proposal.rfpFileName}
            defaultOpen={!sent}
            height={sent ? 300 : 440}
          />

          {!sent && (
            <details style={{ marginTop: 11 }}>
              <summary style={{ fontSize: 11, color: 'var(--txt3)', cursor: 'pointer' }}>
                Convert a different spreadsheet to PDF
              </summary>
              <button
                className="btn btn-sm"
                style={{ marginTop: 8 }}
                disabled={converting}
                onClick={() => convertInputRef.current?.click()}
              >
                {converting ? 'Converting…' : 'Choose an .xlsx'}
              </button>
              <input
                ref={convertInputRef}
                type="file"
                accept=".xlsx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  handleConvert(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </details>
          )}
        </PipelineLane>

        {/* --------------------------------------------- lane 2: results back */}
        <PipelineLane
          state={resultsState}
          title={
            imported
              ? `Results imported — ${proposal.sections.length} requirements`
              : !sent
                ? 'Results file'
                : pastMinimum
                  ? 'Results should be ready'
                  : 'Analysing your document'
          }
          subtitle={
            imported ? (
              'Every requirement is editable in the review table.'
            ) : !sent ? (
              'Waiting for the document to be added first.'
            ) : pastMinimum ? (
              <>
                Open the results folder and look for the newest <code>.json</code>, then paste it here. Large
                documents can take longer — if it isn&apos;t there yet, give it a few more minutes.
              </>
            ) : (
              <>
                Usually ready in about {config?.minWaitMinutes ?? 5} minutes; a 100-page RFP can take 15–20.
                <strong> You can close this page</strong> — it&apos;ll be waiting on your dashboard.
              </>
            )
          }
          actions={
            imported ? (
              <button className="btn btn-primary btn-sm" onClick={() => navigate(`/proposals/${id}/compliance`)}>
                Open compliance review
                <ArrowRight size={12} />
              </button>
            ) : (
              sent &&
              !pasting && (
                <>
                  <button className="btn btn-primary btn-sm" onClick={() => setPasting(true)}>
                    Paste results
                  </button>
                  {config?.outputFolderUrl && (
                    <button className="btn btn-sm" onClick={() => window.open(config.outputFolderUrl, '_blank')}>
                      <ExternalLink size={12} />
                      Open results folder
                    </button>
                  )}
                </>
              )
            )
          }
        >
          {sent && !imported && (
            <>
              <div className="wait-bar">
                <div
                  className={`wait-fill${pastMinimum ? ' ready' : ''}`}
                  // Floor of 3% so the bar reads as "started" in the first
                  // seconds rather than looking broken/empty.
                  style={{ width: `${Math.min(100, Math.max(3, (elapsedMs / minWaitMs) * 100))}%` }}
                />
              </div>
              <div style={{ fontSize: 11, color: 'var(--txt2)', marginTop: 6 }}>
                <span className="elapsed">{formatElapsed(elapsedMs)}</span> elapsed
                {!pastMinimum && ` · checking is worthwhile after ${config?.minWaitMinutes ?? 5}:00`}
              </div>
            </>
          )}

          {pasting && !imported && (
            <PasteResultsPanel
              pending={importMutation.isPending}
              error={importError}
              outputFolderUrl={config?.outputFolderUrl}
              expectedFileName={expectedResultName}
              onImport={(json) => importMutation.mutate(json)}
              onCancel={() => {
                setPasting(false);
                setImportError('');
              }}
            />
          )}
        </PipelineLane>
      </div>
    </div>
  );
}
