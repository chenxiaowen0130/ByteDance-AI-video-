'use client';

import { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    const message =
      error instanceof Error ? error.message : 'An unexpected error occurred.';
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown, info: { componentStack: string }) {
    console.error('[ErrorBoundary] Caught error:', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div className="flex flex-col items-center justify-center h-full min-h-[200px] gap-4 p-8 bg-studio-surface rounded-lg border border-studio-border">
          <p className="text-studio-accent font-semibold text-lg">Something went wrong</p>
          <p className="text-studio-muted text-sm max-w-md text-center">{this.state.message}</p>
          <button
            onClick={this.handleReload}
            className="px-4 py-2 rounded bg-studio-accent text-white text-sm hover:opacity-80 transition-opacity"
          >
            Reload panel
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
