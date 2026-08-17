import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Download, ExternalLink, Copy, FileCheck2, AlertTriangle, ArrowRight, Undo2,
  RefreshCw, CloudDownload, LogIn, Send, FolderOpen
} from 'lucide-react';
import {
  getProposal, getHandoffConfig, confirmHandoff, reopenHandoff, importFlowResults, rfpFileUrl,
  convertXlsxToPdf
} from '../api/proposals.api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import useResultPoll from '../hooks/useResultPoll';
import { candidateResultNames } from '../utils/resultFile';
import PipelineLane from '../components/handoff/PipelineLane';
import HandoffSteps from '../components/handoff/HandoffSteps';
import UploadResultsPanel from '../components/handoff/UploadResultsPanel';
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
  const auth = useAuth();

  const [now, setNow] = useState(() => Date.now());
  const [importError, setImportError] = useState('');
  const [converting, setConverting] = useState(false);
  const convertInputRef = useRef(null);

  const { data: proposal, isLoading, isError } = useQuery({
    queryKey: ['proposal', id],
    queryFn: () => getProposal(id)
  });
  const { data: config } = useQuery({ queryKey: ['handoffConfig'], queryFn: getHandoffConfig });

  // Only the "waiting for results" clock needs this. It used to tick forever,
  // re-rendering the page (embedded PDF and all) once a second long after the
  // import had finished and nothing was counting.
  const ticking = !!proposal?.handoffConfirmedAt && !(proposal?.sections?.length > 0);
  useEffect(() => {
    if (!ticking) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);

  const handoffMutation = useMutation({
    mutationFn: () => confirmHandoff(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['proposal', id], updated);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      showToast(`Analysis started — results are usually ready in about ${config?.minWaitMinutes ?? 5} minutes.`, 5000);
    },
    onError: (err) => showToast(err.response?.data?.message || 'Could not save')
  });

  const reopenMutation = useMutation({
    mutationFn: () => reopenHandoff(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['proposal', id], updated);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      showToast('Marked as not sent — the document and folder links are back.');
    },
    onError: (err) => showToast(err.response?.data?.message || 'Could not undo that')
  });

  const importMutation = useMutation({
    mutationFn: (json) => importFlowResults(id, json),
    onSuccess: (data) => {
      setImportError('');
      queryClient.setQueryData(['proposal', id], data.proposal);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      showToast(
        data.warnings?.length
          ? `Imported ${data.imported} requirements with ${data.warnings.length} note(s)`
          : `Imported ${data.imported} requirements`
      );
      navigate(`/proposals/${id}/compliance`);
    },
    // react-query funnels a throw from onSuccess into onError too, so an error
    // with no `response` is a bug in here, not a bad file — saying "could not
    // import that JSON" would send the user off editing perfectly good input.
    onError: (err) =>
      setImportError(
        err.response?.data?.message ||
          (err.response
            ? 'Could not import that JSON'
            : `The import ran but the page failed to update (${err.message}). Reload to see whether it landed.`)
      )
  });

  // Derived up here, above the loading/error returns, because the auto-fetch
  // hook below must not sit behind a conditional return — React needs the hook
  // order to be identical on every render.
  const imported = (proposal?.sections?.length || 0) > 0;
  const sent = !!proposal?.handoffConfirmedAt;
  // The flow names its output after the document it processed. candidateResultNames
  // owns that rule so the auto-fetch and the upload panel's advisory name check
  // can't drift apart.
  const handoffName = proposal?.handoffFileName || proposal?.rfpFileName || '';
  const expectedResultName = candidateResultNames(handoffName)[0] || '';

  /**
   * The autonomous half: watch the results folder as the signed-in user and
   * import the moment the file lands. Strictly additive — every failure path
   * leaves the manual upload panel below untouched and usable.
   *
   * Disabled while an import is in flight so a slow POST can't be started twice.
   */
  const autoFetch = useResultPoll({
    enabled: sent && !imported && !importMutation.isPending,
    outputFolderUrl: config?.outputFolderUrl,
    handoffFileName: handoffName,
    notBefore: proposal?.createdAt,
    onFound: (text) => {
      setImportError('');
      importMutation.mutate(text);
    }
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

  const folderName = config?.inputFolderName || 'RFP Gen';
  const wasConverted = /\.xlsx$/i.test(proposal.rfpFileName || '');
  // Only when the watcher is genuinely running — otherwise lane 2 must keep
  // telling people to go and fetch the file themselves.
  const autoWatching = auth.configured && auth.signedIn && autoFetch.watching;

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

        <div style={{ fontSize: 11.5, color: 'var(--txt3)', margin: '10px 0 16px', lineHeight: 1.6 }}>
          It&apos;s safe to close this page and come back to it from the dashboard — nothing is lost.
        </div>

        {/* Step 2 is the one the app can't do for you, so the bar exists mainly
            to make that visible before you go looking for a button that isn't
            there. Step 1 is complete by definition: you're here. */}
        <HandoffSteps current={imported ? 3 : sent ? 3 : 2} done={imported} />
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
              'The analysis runs in OneDrive, so the document has to be put there by hand. Three steps:'
            )
          }
          /* Once sent this collapses back to a compact row — the buttons stay
             available (a confirm is one unguarded click, and a drop can fail
             silently) but they're no longer what the page is asking for. */
          actions={
            sent && (
              <>
                <a className="btn btn-sm" href={rfpFileUrl(proposal)} download={proposal.handoffFileName || proposal.rfpFileName}>
                  <Download size={12} />
                  Download {proposal.handoffFileName || proposal.rfpFileName}
                </a>
                {config?.inputFolderUrl && (
                  <button className="btn btn-sm" onClick={() => window.open(config.inputFolderUrl, '_blank')}>
                    <ExternalLink size={12} />
                    Open {folderName}
                  </button>
                )}
                {!imported && (
                  <button
                    className="btn btn-sm"
                    onClick={() => reopenMutation.mutate()}
                    disabled={reopenMutation.isPending}
                    title="Puts this back to “not sent yet”"
                  >
                    <Undo2 size={12} />
                    {reopenMutation.isPending ? 'Undoing…' : "I hadn't actually sent it"}
                  </button>
                )}
              </>
            )
          }
        >
          {/* Conversion notices come first: they change what you're about to
              download in step 1, so reading them afterwards is too late. */}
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

          {/* The instructions and the buttons that carry them out, in one
              block, in order, at a size you can read. They used to be a
              paragraph of 11.5px prose with the buttons in a separate row
              underneath, which read as commentary rather than as the thing
              the page is asking you to do. */}
          {!sent && (
            <div className="cta">
              <div className="cta-hdr">
                <Send size={16} />
                Send the document to OneDrive
              </div>
              <ol className="cta-list">
                <li>
                  <span className="cta-n">1</span>
                  <div className="cta-do">
                    Download the PDF we prepared for you.
                    <div className="cta-btns">
                      <a
                        className="btn btn-primary btn-lg"
                        href={rfpFileUrl(proposal)}
                        download={proposal.handoffFileName || proposal.rfpFileName}
                      >
                        <Download size={15} />
                        Download {proposal.handoffFileName || proposal.rfpFileName}
                      </a>
                    </div>
                  </div>
                </li>
                <li>
                  <span className="cta-n">2</span>
                  <div className="cta-do">
                    Open the <strong>{folderName}</strong> folder in OneDrive and drop that file into it.
                    <div className="cta-note">
                      The analysis starts the moment a PDF is <em>added</em>. Re-running the same document?
                      Rename it first (e.g. add <code>-v2</code>) — otherwise OneDrive counts it as an edit
                      and nothing happens.
                    </div>
                    {config?.inputFolderUrl ? (
                      <div className="cta-btns">
                        <button
                          className="btn btn-primary btn-lg"
                          onClick={() => window.open(config.inputFolderUrl, '_blank')}
                        >
                          <ExternalLink size={15} />
                          Open the {folderName} folder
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
                      </div>
                    ) : (
                      <div className="callout warn" style={{ marginTop: 9, marginBottom: 0 }}>
                        <AlertTriangle size={15} />
                        <div>
                          The folder link isn&apos;t configured, so there&apos;s nothing to open here. Ask your
                          administrator to set <code>ONEDRIVE_INPUT_FOLDER_URL</code>, or find the{' '}
                          <strong>{folderName}</strong> folder in OneDrive yourself.
                        </div>
                      </div>
                    )}
                  </div>
                </li>
                <li>
                  <span className="cta-n">3</span>
                  <div className="cta-do">
                    Come back here and confirm — that starts the clock and the results watch.
                    <div className="cta-btns">
                      <button
                        className="btn btn-success btn-lg"
                        onClick={() => handoffMutation.mutate()}
                        disabled={handoffMutation.isPending}
                      >
                        {handoffMutation.isPending ? 'Saving…' : "I've added it to OneDrive"}
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  </div>
                </li>
              </ol>
            </div>
          )}

          {/* Check it's the right document before it goes anywhere — collapsed
              once sent, since by then it's a record rather than a decision. */}
          {/* Keyed on `sent` so it actually re-collapses once the document is
              out — defaultOpen is read on mount only, and by then attention
              belongs on the results lane below. */}
          <DocumentPreview
            key={sent ? 'sent' : 'unsent'}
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
                  ? 'Your results should be ready'
                  : 'Your document is being analysed'
          }
          subtitle={
            imported ? (
              'Every requirement is editable in the review table.'
            ) : !sent ? (
              'Waiting for the document to be added first.'
            ) : pastMinimum ? (
              autoWatching ? (
                <>
                  Nothing in the folder yet. Large documents can take longer — this page keeps checking and
                  will import the results itself, so you can leave it.
                </>
              ) : (
                <>
                  Enough time has passed that the results should be waiting for you. Two steps to bring them
                  in:
                </>
              )
            ) : (
              <>
                Usually ready in about {config?.minWaitMinutes ?? 5} minutes; a 100-page RFP can take 15–20.
                <strong> You can close this page</strong> — it&apos;ll be waiting on your dashboard.
              </>
            )
          }
          actions={
            imported && (
              <button className="btn btn-primary btn-sm" onClick={() => navigate(`/proposals/${id}/compliance`)}>
                Open compliance review
                <ArrowRight size={12} />
              </button>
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

          {/* ---- autonomous fetch: the folder is watched so nobody has to.
               Shown only when there's an app registration to use; without one
               this whole block disappears and the upload panel is the flow. */}
          {sent && !imported && auth.configured && config?.outputFolderUrl && (
            <div
              className={`callout${autoFetch.status === 'error' ? ' warn' : autoFetch.status === 'found' ? ' success' : ''}`}
              style={{ marginTop: 10, marginBottom: 0, alignItems: 'flex-start' }}
            >
              {autoFetch.status === 'found' ? <FileCheck2 size={15} /> : <CloudDownload size={15} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                {!auth.signedIn || autoFetch.status === 'needsSignIn' ? (
                  <>
                    <div style={{ fontWeight: 700, marginBottom: 3 }}>
                      {autoFetch.status === 'needsSignIn' && auth.signedIn
                        ? 'Microsoft needs you to sign in again'
                        : 'Fetch the results automatically'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--txt2)', marginBottom: 8 }}>
                      Sign in with your Sectona ID and this page will watch the results folder and import
                      <code> {expectedResultName}</code> the moment it appears — no downloading or uploading.
                      It reads that one folder as you, and nothing else.
                    </div>
                    <button className="btn btn-primary btn-sm" onClick={auth.signIn}>
                      <LogIn size={12} />
                      Sign in with Sectona ID
                    </button>
                  </>
                ) : autoFetch.status === 'found' ? (
                  // Deliberately not `|| importMutation.isPending` — a manual
                  // upload sets that too, and claiming we found it would be a lie.
                  <div style={{ fontWeight: 600 }}>Found it — importing the results now…</div>
                ) : (
                  <>
                    <div style={{ fontWeight: 700, marginBottom: 3 }}>
                      {autoFetch.status === 'error' ? 'Automatic fetch is not working' : 'Watching the results folder'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--txt2)', marginBottom: 8 }}>
                      {autoFetch.status === 'error' ? (
                        <>
                          {autoFetch.error} — you can still upload the file below, which always works.
                        </>
                      ) : (
                        <>
                          Looking for <code>{expectedResultName}</code> as {auth.username}. It&apos;ll import
                          itself the moment it lands, so there&apos;s nothing for you to do here.
                          {autoFetch.lastCheckedAt && (
                            <> Last checked {new Date(autoFetch.lastCheckedAt).toLocaleTimeString()}.</>
                          )}
                        </>
                      )}
                    </div>
                    <button className="btn btn-sm" onClick={autoFetch.checkNow} disabled={autoFetch.checking}>
                      <RefreshCw size={12} />
                      {autoFetch.checking ? 'Checking…' : 'Check now'}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Where the file is and what it's called — the two facts you need
              before the upload panel below is any use at all. It lived inside
              that panel as an 11.5px note; here it's the instruction, sized
              like one, and it's loud only when the manual route is the live
              one. With the watcher running it's a fallback and reads as such. */}
          {sent && !imported &&
            (autoWatching ? (
              <div style={{ fontSize: 11.5, color: 'var(--txt2)', marginTop: 12, lineHeight: 1.6 }}>
                Don&apos;t want to wait for the watcher? Open the results folder, grab{' '}
                <code>{expectedResultName}</code> and upload it yourself — that always works.
                {config?.outputFolderUrl && (
                  <button
                    className="btn btn-sm"
                    style={{ marginLeft: 8 }}
                    onClick={() => window.open(config.outputFolderUrl, '_blank')}
                  >
                    <ExternalLink size={12} />
                    Open results folder
                  </button>
                )}
              </div>
            ) : (
              <div className="cta">
                <div className="cta-hdr">
                  <FolderOpen size={16} />
                  Bring your results in
                </div>
                <ol className="cta-list">
                  <li>
                    <span className="cta-n">1</span>
                    <div className="cta-do">
                      Open the results folder in OneDrive and download{' '}
                      {expectedResultName ? <code>{expectedResultName}</code> : 'the newest .json file'}.
                      <div className="cta-note">
                        The analysis names its output after your document. If it isn&apos;t there yet, give it
                        a few more minutes — long RFPs can take 15–20.
                      </div>
                      {config?.outputFolderUrl ? (
                        <div className="cta-btns">
                          <button
                            className="btn btn-primary btn-lg"
                            onClick={() => window.open(config.outputFolderUrl, '_blank')}
                          >
                            <ExternalLink size={15} />
                            Open the results folder
                          </button>
                        </div>
                      ) : (
                        <div className="callout warn" style={{ marginTop: 9, marginBottom: 0 }}>
                          <AlertTriangle size={15} />
                          <div>
                            The results folder link isn&apos;t configured. Ask your administrator to set{' '}
                            <code>ONEDRIVE_OUTPUT_FOLDER_URL</code>, or open the folder in OneDrive yourself.
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                  <li>
                    <span className="cta-n">2</span>
                    <div className="cta-do">
                      Upload that file here and the requirements load straight into the review table.
                    </div>
                  </li>
                </ol>
              </div>
            ))}

          {/* Always available once the document is out — handing over the
              results is the only thing left to do, so it shouldn't be behind
              a button. Kept even when the watcher above is running: it is the
              fallback for a revoked share, a blocked pop-up, or an unshared
              folder, none of which should strand anyone. */}
          {sent && !imported && (
            <UploadResultsPanel
              pending={importMutation.isPending}
              error={importError}
              expectedFileName={expectedResultName}
              onImport={(json) => importMutation.mutate(json)}
            />
          )}
        </PipelineLane>
      </div>
    </div>
  );
}
