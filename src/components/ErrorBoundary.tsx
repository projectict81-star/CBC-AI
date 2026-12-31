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
    const raw = error?.message || '';
    const safeMsg =
      raw && raw.length < 260
        ? raw.replace(/\{[\s\S]*\}/g, '').trim() ||
          'An unexpected error occurred. Please reload the page and try again.'
        : 'An unexpected error occurred. Please reload the page and try again.';
    return { hasError: true, message: safeMsg };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Uganda CBC AI runtime error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Something went wrong
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0d6a45] text-white hover:bg-[#0a5236] transition-colors"
            >
              Reload platform
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
