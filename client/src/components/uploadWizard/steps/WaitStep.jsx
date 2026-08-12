import { useEffect, useState } from 'react';
import { Clock, ExternalLink } from 'lucide-react';

function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Elapsed time is derived from the server's handoffConfirmedAt, not from a
 * timestamp captured when this mounted — that's what makes the timer still
 * correct after the user closes the tab and comes back.
 */
export default function WaitStep({ proposal, config, onReady, onClose }) {
  const [now, setNow] = useState(() => Date.now());
  const [nudge, setNudge] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const startedAt = proposal.handoffConfirmedAt ? new Date(proposal.handoffConfirmedAt).getTime() : now;
  const elapsedMs = now - startedAt;
  const minWaitMs = (config?.minWaitMinutes ?? 5) * 60_000;
  const ratio = Math.min(1, elapsedMs / minWaitMs);
  const pastMinimum = elapsedMs >= minWaitMs;

  return (
    <>
      <div className="modal-body">
        <div className="callout warn">
          <Clock size={16} />
          <div>
            The analysis usually takes <strong>5 minutes or more</strong>, and longer for large documents — a
            100-page RFP can take 15–20 minutes. <strong>You can close this window</strong>; the proposal will
            be waiting on your dashboard.
          </div>
        </div>

        <div style={{ textAlign: 'center', padding: '10px 0 16px' }}>
          <div style={{ fontSize: 30, fontWeight: 700, color: 'var(--navy)', letterSpacing: '-.02em' }}>
            {formatElapsed(elapsedMs)}
          </div>
          <div style={{ fontSize: 11, color: 'var(--txt3)', marginTop: 2 }}>
            elapsed since you added the file
          </div>
        </div>

        <div style={{ background: 'var(--border)', borderRadius: 4, overflow: 'hidden', height: 7, marginBottom: 12 }}>
          <div
            style={{
              width: `${ratio * 100}%`,
              height: '100%',
              background: pastMinimum
                ? 'linear-gradient(90deg,var(--green),#4E9E42)'
                : 'linear-gradient(90deg,var(--blue),var(--blue-l))',
              transition: 'width 1s linear'
            }}
          />
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--txt2)', marginBottom: 12 }}>
          {pastMinimum
            ? 'The result file should be there by now — check the output folder for the newest .json.'
            : `Give it at least ${config?.minWaitMinutes ?? 5} minutes before checking the output folder.`}
        </div>

        {nudge && !pastMinimum && (
          <div className="callout warn">
            It&apos;s only been {formatElapsed(elapsedMs)} — the result file probably isn&apos;t there yet. If
            you can already see it, carry on.
          </div>
        )}

        {config?.outputFolderUrl && (
          <button className="btn btn-sm" onClick={() => window.open(config.outputFolderUrl, '_blank')}>
            <ExternalLink size={12} />
            Open results folder
          </button>
        )}
      </div>

      <div className="modal-ftr">
        <button className="btn btn-sm" onClick={onClose}>
          Close — I&apos;ll come back
        </button>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => {
            // Nudge rather than block: some runs genuinely finish early.
            if (!pastMinimum && !nudge) setNudge(true);
            else onReady();
          }}
        >
          The result file is ready →
        </button>
      </div>
    </>
  );
}
