import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  override render() {
    if (this.state.hasError) {
      let parsedMsg = this.state.message;
      try {
        const obj = JSON.parse(this.state.message);
        if (obj?.error) {
          parsedMsg = `${obj.error} (${obj.operationType ?? 'operation'} on ${obj.path ?? 'database'})`;
        }
      } catch {
        // plain text error
      }

      return (
        <div className="min-h-screen bg-navy-950 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-navy-850 border border-navy-700 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white">Portal Access Notice</h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">{parsedMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 text-sm font-medium text-white bg-navy-500 rounded-lg hover:bg-navy-600 transition-colors"
            >
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
