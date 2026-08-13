import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';

/**
 * Last line of defence: a render-time throw anywhere below this used to blank
 * the page entirely, with no hint that anything had happened. Losing the app to
 * a white screen mid-review is much worse than losing it to a message that says
 * what broke and lets you back out.
 *
 * Class component because React exposes no hook equivalent of
 * componentDidCatch.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Nothing ships logs anywhere yet, but the console trace is what makes a
    // bug report actionable.
    console.error('Unhandled UI error:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div style={{ padding: 32, maxWidth: 620 }}>
        <div className="callout warn" style={{ alignItems: 'flex-start' }}>
          <AlertTriangle size={16} />
          <div>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Something went wrong on this screen</div>
            <div style={{ marginBottom: 10 }}>
              Your saved work isn&apos;t affected — requirement edits are written to the server as you make
              them. Reloading usually clears this.
            </div>
            <code style={{ fontSize: 10.5, wordBreak: 'break-word', display: 'block', marginBottom: 12 }}>
              {this.state.error?.message || String(this.state.error)}
            </code>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
                Reload the page
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  this.setState({ error: null });
                  window.location.assign('/');
                }}
              >
                Back to pipeline
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
