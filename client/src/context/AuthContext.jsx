import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BrowserAuthError, PublicClientApplication } from '@azure/msal-browser';
import { getHandoffConfig } from '../api/proposals.api';

/**
 * Delegated scopes only. The app acts *as the signed-in user* and can therefore
 * never reach a file that person couldn't already open in their own browser —
 * which is the entire reason this works without the tenant-wide application
 * consent that was declined.
 */
export const GRAPH_SCOPES = ['User.Read', 'Files.ReadWrite.All'];

const AuthContext = createContext(null);

/**
 * MSAL error codes that mean "the user shut the window", not "this failed".
 * Deliberately narrow: a blocked pop-up and a stuck interaction lock both used
 * to land here and get swallowed, which is how a broken sign-in ended up
 * looking like nothing happening at all.
 */
function isUserCancellation(err) {
  return err instanceof BrowserAuthError && /user_cancelled/.test(err.errorCode || '');
}

function describe(err) {
  const code = err?.errorCode || '';
  if (/popup_window_error|empty_window_error/.test(code)) {
    return 'The sign-in window was blocked — allow pop-ups for this site and try again.';
  }
  if (/timed_out|timeout/.test(code)) {
    return 'The sign-in window timed out before it finished. Try again.';
  }
  if (/consent_required|interaction_required|login_required/.test(code)) {
    return 'Microsoft needs you to sign in again.';
  }
  return err?.errorMessage || err?.message || 'Sign-in failed';
}

/**
 * MSAL refuses to start a second interaction while it thinks one is still
 * running, and a popup that dies without ever reaching the redirect bridge
 * leaves that flag set. Every later click on "Sign in" then fails instantly
 * with interaction_in_progress until browser storage is cleared by hand, so
 * clear it ourselves and retry once rather than stranding the user.
 */
function clearStaleInteraction() {
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      Object.keys(store)
        .filter((key) => key.includes('interaction.status'))
        .forEach((key) => store.removeItem(key));
    } catch {
      /* storage unavailable — nothing to recover from in that case */
    }
  }
}

export function AuthProvider({ children }) {
  // Shares the cache entry with HandoffPage's own useQuery, so this costs no
  // extra request. staleTime Infinity because the app registration and folder
  // links only change when someone edits .env and restarts the server.
  const { data: config } = useQuery({
    queryKey: ['handoffConfig'],
    queryFn: getHandoffConfig,
    staleTime: Infinity
  });

  const entra = config?.entra;
  const configured = Boolean(entra?.configured);

  // Holds the *promise*, not the instance. Two callers can reach getInstance
  // before the first has finished initialize() — under StrictMode's double
  // effect invocation they reliably do — and caching the resolved value would
  // let both construct a PublicClientApplication against the same cache.
  const instanceRef = useRef({ key: '', promise: null });
  const [account, setAccount] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  /**
   * Built on first use rather than at module load: the client ID arrives from
   * the API, and constructing MSAL eagerly would make the whole app wait on a
   * network round trip just to render the dashboard.
   */
  const getInstance = useCallback(async () => {
    if (!configured) return null;

    const key = `${entra.tenantId}|${entra.clientId}`;
    if (instanceRef.current.key !== key || !instanceRef.current.promise) {
      // Assigned synchronously, before the first await, so a concurrent caller
      // sees the in-flight promise rather than starting a second one.
      instanceRef.current = {
        key,
        promise: (async () => {
          const instance = new PublicClientApplication({
            auth: {
              clientId: entra.clientId,
              authority: `https://login.microsoftonline.com/${entra.tenantId}`,
              // Must match the SPA redirect URI on the app registration exactly.
              // Deriving it from the running origin keeps dev and prod honest.
              redirectUri: window.location.origin,
              navigateToLoginRequestUrl: false
            },
            cache: {
              // localStorage, not the MSAL default of sessionStorage: the handoff
              // is a 5-20 minute wait the user is explicitly told they can close
              // the page during. Session-scoped tokens would sign them out
              // exactly when they came back to collect their results.
              cacheLocation: 'localStorage',
              storeAuthStateInCookie: false
            }
          });
          await instance.initialize();
          return instance;
        })()
      };
    }
    return instanceRef.current.promise;
  }, [configured, entra?.clientId, entra?.tenantId]);

  // Pick up an existing session on load so a returning user is already signed in.
  useEffect(() => {
    let cancelled = false;

    if (config && !configured) {
      setReady(true);
      return undefined;
    }
    if (!configured) return undefined;

    (async () => {
      try {
        const instance = await getInstance();
        const existing = instance.getActiveAccount() || instance.getAllAccounts()[0] || null;
        if (existing && !cancelled) {
          instance.setActiveAccount(existing);
          setAccount(existing);
        }
      } catch (err) {
        if (!cancelled) setError(describe(err));
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [config, configured, getInstance]);

  const signIn = useCallback(async () => {
    const instance = await getInstance();
    if (!instance) return null;

    const attempt = () => instance.loginPopup({ scopes: GRAPH_SCOPES, prompt: 'select_account' });

    try {
      let result;
      try {
        result = await attempt();
      } catch (err) {
        if (err?.errorCode !== 'interaction_in_progress') throw err;
        clearStaleInteraction();
        result = await attempt();
      }
      instance.setActiveAccount(result.account);
      setAccount(result.account);
      setError('');
      return result.account;
    } catch (err) {
      if (isUserCancellation(err)) {
        setError('');
        return null;
      }
      setError(describe(err));
      return null;
    }
  }, [getInstance]);

  /**
   * Local sign-out only — deliberately not logoutPopup, which would end the
   * user's Microsoft session for every other M365 tab in the browser. Here it
   * only needs to mean "stop using my account in this app".
   */
  const signOut = useCallback(async () => {
    const instance = await getInstance();
    if (!instance) return;
    try {
      await instance.clearCache();
    } catch {
      /* clearing is best-effort; dropping the account below is what matters */
    }
    instance.setActiveAccount(null);
    setAccount(null);
    setError('');
  }, [getInstance]);

  /**
   * `interactive` defaults to false on purpose. The background poller runs on a
   * timer with no user gesture behind it, so a popup would either be blocked by
   * the browser or ambush someone mid-wait. Callers that *are* driven by a click
   * pass interactive: true; the poller instead reports needsSignIn and lets the
   * user choose.
   */
  const getToken = useCallback(
    async ({ interactive = false } = {}) => {
      const instance = await getInstance();
      if (!instance) return null;

      const active = instance.getActiveAccount() || instance.getAllAccounts()[0];
      if (!active) return null;

      try {
        const result = await instance.acquireTokenSilent({ scopes: GRAPH_SCOPES, account: active });
        return result.accessToken;
      } catch (err) {
        if (!interactive) throw err;
        if (isUserCancellation(err)) return null;
        const result = await instance.acquireTokenPopup({ scopes: GRAPH_SCOPES, account: active });
        instance.setActiveAccount(result.account);
        setAccount(result.account);
        return result.accessToken;
      }
    },
    [getInstance]
  );

  const value = useMemo(
    () => ({
      configured,
      ready,
      error,
      account,
      signedIn: Boolean(account),
      name: account?.name || account?.username || '',
      username: account?.username || '',
      signIn,
      signOut,
      getToken
    }),
    [configured, ready, error, account, signIn, signOut, getToken]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
