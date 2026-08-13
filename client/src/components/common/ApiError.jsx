import { AlertTriangle } from 'lucide-react';

/**
 * Shown where a list failed to load.
 *
 * Several pages destructured `data = []` with no error branch, so a server that
 * was down rendered as "no entries yet" — the one reading that most needs
 * distinguishing from a genuinely empty list.
 */
export default function ApiError({ what = 'this list', onRetry }) {
  return (
    <div className="callout warn" style={{ alignItems: 'flex-start' }}>
      <AlertTriangle size={15} />
      <div>
        <strong>Couldn&apos;t load {what}.</strong> The server didn&apos;t respond — this isn&apos;t the same
        as there being nothing here. Check that it&apos;s running, then try again.
        {onRetry && (
          <div style={{ marginTop: 8 }}>
            <button className="btn btn-sm" onClick={onRetry}>
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
