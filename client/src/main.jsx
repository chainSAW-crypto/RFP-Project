import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import App from './App.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import ErrorBoundary from './components/common/ErrorBoundary.jsx';

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } }
});

/**
 * True when this window is holding a Microsoft auth response.
 *
 * The app registration's only redirect URI is the app's own origin, so MSAL's
 * sign-in popup lands back here — and must NOT boot a second copy of the whole
 * application. In msal-browser v5 the popup returns its response to the opener
 * over a BroadcastChannel bridge rather than the opener reading the popup's
 * URL, so this window has one job: run that bridge. Rendering <App /> instead
 * both showed the user a duplicate UI and left the opener's loginPopup()
 * promise unresolved forever, which is what pinned the button on "Signing in…".
 *
 * Detection is on the response params rather than window.opener, because a
 * ctrl-clicked same-origin link also gets an opener and must still load the app.
 */
function hasAuthResponse() {
  return [window.location.hash.replace(/^#/, ''), window.location.search.replace(/^\?/, '')].some(
    (raw) => {
      if (!raw) return false;
      const params = new URLSearchParams(raw);
      // MSAL always round-trips `state`; the rest covers the code, error and
      // encrypted-response shapes it can come back in.
      return (
        params.has('state') && ['code', 'error', 'id_token', 'ear_jwe'].some((key) => params.has(key))
      );
    }
  );
}

const container = document.getElementById('root');

if (hasAuthResponse()) {
  container.textContent = 'Completing sign-in…';
  import('@azure/msal-browser/redirect-bridge')
    .then(({ broadcastResponseToMainFrame }) => broadcastResponseToMainFrame())
    .catch((err) => {
      // A silent blank popup is the worst outcome here — say what happened so
      // the window isn't just sitting there looking broken.
      container.textContent = `Sign-in could not be completed: ${err?.message || err}. You can close this window.`;
    });
} else {
  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        {/* Inside QueryClientProvider: AuthProvider reads the Entra app
            registration from the same /api/config/handoff query the handoff page
            already makes, so sign-in costs no extra request. */}
        <AuthProvider>
          <ToastProvider>
            <BrowserRouter>
              <ErrorBoundary>
                <App />
              </ErrorBoundary>
            </BrowserRouter>
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </StrictMode>
  );
}
