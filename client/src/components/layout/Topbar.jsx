import { useEffect, useState } from 'react';
import { Shield, Bell, HelpCircle, LogIn, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

/** "Tanay Kulkarni" -> "TK", "automation.rfp@sectona.com" -> "AR". */
function initials(name, username) {
  const source = (name || '').trim() || (username || '').split('@')[0].replace(/[._-]+/g, ' ');
  const parts = source.split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

export default function Topbar() {
  const { configured, ready, signedIn, name, username, signIn, signOut, error } = useAuth();
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  // A failed sign-in used to show only as a tooltip on a button the user had
  // already stopped looking at. Blocked pop-ups in particular need saying out loud.
  useEffect(() => {
    if (error) showToast(error, 6000);
  }, [error, showToast]);

  async function handleSignIn() {
    setBusy(true);
    try {
      await signIn();
    } finally {
      // Always reached: signIn resolves rather than throwing, so the button can
      // never be left stuck mid-flight the way it was before.
      setBusy(false);
    }
  }

  return (
    <div className="topbar">
      <div className="topbar-l">
        <Shield size={20} color="#fff" />
        <span className="topbar-brand">AI Proposal Response Automation</span>
        <span className="topbar-sub">Sectona · Enterprise</span>
      </div>
      <div className="topbar-r">
        <span className="topbar-icon"><Bell size={17} color="rgba(255,255,255,.6)" /></span>
        <span className="topbar-icon"><HelpCircle size={17} color="rgba(255,255,255,.6)" /></span>

        {/* Entra unconfigured is a supported state, not a broken one — the whole
            app still works through the manual upload flow, so sign-in simply
            isn't offered rather than sitting there dead. */}
        {!configured || !ready ? null : signedIn ? (
          <>
            <div style={{ textAlign: 'right', lineHeight: 1.25, minWidth: 0 }}>
              <div style={{ fontSize: 11.5, color: '#fff', fontWeight: 600 }}>{name}</div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,.55)' }}>{username}</div>
            </div>
            <div className="av" title={username}>{initials(name, username)}</div>
            <span className="topbar-icon" title="Sign out of this app" onClick={signOut} role="button">
              <LogOut size={15} color="rgba(255,255,255,.6)" />
            </span>
          </>
        ) : (
          <button
            className="btn btn-sm"
            onClick={handleSignIn}
            disabled={busy}
            title={error || 'Sign in to fetch results from OneDrive automatically'}
            style={{
              background: 'rgba(255,255,255,.12)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,.22)'
            }}
          >
            <LogIn size={13} />
            {busy ? 'Signing in…' : 'Sign in with Sectona ID'}
          </button>
        )}
      </div>
    </div>
  );
}
