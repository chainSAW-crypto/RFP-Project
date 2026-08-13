import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { downloadItemText, getChildByName, resolveSharedFolder } from '../services/graph';
import { candidateResultNames, isFreshEnough } from '../utils/resultFile';

const POLL_MS = 20_000;

/**
 * MSAL surfaces "this needs a real user in front of it" as an error object with
 * an errorCode, rather than a distinct type we can rely on across versions.
 */
function isAuthError(err) {
  return Boolean(err?.errorCode) || err?.name === 'InteractionRequiredAuthError';
}

/**
 * Watches the shared results folder for this proposal's output file.
 *
 * Runs in the browser, not on the server, and that is a deliberate limit: a SPA
 * refresh token is capped at 24 non-sliding hours and a closed tab polls
 * nothing at all. Server-side watching would mean storing long-lived Microsoft
 * refresh tokens, which is a materially bigger security proposition than this
 * feature is worth. Instead the poll fires immediately on mount — so returning
 * to the page after walking away lands the results at once — and every 20s
 * while the tab is open and visible.
 *
 * Purely additive: every failure path leaves the manual upload panel untouched.
 */
export default function useResultPoll({ enabled, outputFolderUrl, handoffFileName, notBefore, onFound }) {
  const { signedIn, getToken } = useAuth();

  const [status, setStatus] = useState('idle'); // idle | watching | found | needsSignIn | error
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState(null);

  // Resolved once per page visit and kept in memory only. Caching {driveId,
  // itemId} across visits looks tempting but is a trap: a stale folder id makes
  // Graph return the same 404 as "the file isn't there yet", so the poll would
  // wait forever on a folder that had moved.
  const folderRef = useRef(null);
  const doneRef = useRef(false);
  const inFlightRef = useRef(false);

  const onFoundRef = useRef(onFound);
  useEffect(() => {
    onFoundRef.current = onFound;
  }, [onFound]);

  const active = Boolean(enabled && signedIn && outputFolderUrl && handoffFileName);

  const runCheck = useCallback(
    async ({ interactive = false } = {}) => {
      if (!active || doneRef.current || inFlightRef.current) return;

      inFlightRef.current = true;
      setChecking(true);

      try {
        const token = await getToken({ interactive });
        if (!token) {
          setStatus('needsSignIn');
          return;
        }

        if (!folderRef.current) {
          folderRef.current = await resolveSharedFolder(token, outputFolderUrl);
        }
        const { driveId, itemId } = folderRef.current;

        for (const name of candidateResultNames(handoffFileName)) {
          const item = await getChildByName(token, driveId, itemId, name);
          // A 404 here is the ordinary "not ready yet" case, not a failure.
          if (!item) continue;
          // Right name, wrong run — an older result for the same document.
          if (!isFreshEnough(item, notBefore)) continue;

          const text = await downloadItemText(token, item);
          doneRef.current = true;
          setStatus('found');
          setError('');
          onFoundRef.current?.(text, item);
          return;
        }

        setStatus('watching');
        setError('');
      } catch (err) {
        if (isAuthError(err)) {
          setStatus('needsSignIn');
          setError('');
        } else {
          // Re-resolve the folder next time round: a revoked or re-issued share
          // link is the most likely cause of a sudden failure here.
          folderRef.current = null;
          setStatus('error');
          setError(err?.message || 'Could not check the results folder');
        }
      } finally {
        inFlightRef.current = false;
        setChecking(false);
        setLastCheckedAt(Date.now());
      }
    },
    [active, getToken, outputFolderUrl, handoffFileName, notBefore]
  );

  // A new proposal (or a re-opened handoff) gets a fresh watch.
  useEffect(() => {
    doneRef.current = false;
    folderRef.current = null;
    setStatus('idle');
    setError('');
  }, [handoffFileName, outputFolderUrl]);

  useEffect(() => {
    if (!active) {
      setStatus('idle');
      return undefined;
    }

    runCheck();

    const timer = setInterval(() => {
      // Background tabs throttle timers anyway; skipping explicitly keeps the
      // request log honest about when we actually looked.
      if (!document.hidden) runCheck();
    }, POLL_MS);

    // Coming back to the tab is the single most likely moment for the results
    // to already be sitting there — check straight away rather than waiting out
    // the remainder of the interval.
    const onVisible = () => {
      if (!document.hidden) runCheck();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active, runCheck]);

  return {
    status,
    error,
    checking,
    lastCheckedAt,
    watching: active && (status === 'watching' || status === 'idle'),
    /**
     * Driven by a click, so a popup is allowed here where the timer must never
     * open one. Clearing doneRef also makes this the way out of a failed
     * auto-import: the timer deliberately won't retry one (that would loop on a
     * malformed file), but the user asking explicitly should always be honoured.
     */
    checkNow: () => {
      doneRef.current = false;
      return runCheck({ interactive: true });
    }
  };
}
