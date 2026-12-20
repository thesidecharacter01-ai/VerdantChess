import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected rendering issue.' };
  }

  componentDidCatch(error: Error) {
    console.error('[VerdantChess] Caught UI error:', error);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="card"
          style={{
            maxWidth: 540,
            margin: '3rem auto',
            padding: '1.6rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '0.75rem',
          }}
        >
          <AlertTriangle size={28} color="var(--warning)" />
          <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>Something hiccuped while opening that view</div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Your saved progress and theme are completely safe. Click below to recover cleanly.
          </div>
          {this.state.message && (
            <code style={{ fontSize: '0.74rem', color: 'var(--text-muted)', background: 'var(--surface-inset)', padding: '0.35rem 0.65rem', borderRadius: 8 }}>
              {this.state.message}
            </code>
          )}
          <div style={{ display: 'flex', gap: '0.55rem', marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => this.setState({ hasError: false, message: '' })}
            >
              <RotateCcw size={14} /> Retry View
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => window.location.reload()}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
