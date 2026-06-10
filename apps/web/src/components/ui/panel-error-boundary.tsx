'use client';

import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  panelName: string;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Panel-level error boundary — isolates crashes to a single panel.
 * Unlike the app-level ErrorBoundary, this keeps the rest of the
 * application functional when one panel crashes.
 */
export class PanelErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Panel crashed',
    };
  }

  componentDidCatch(error: unknown, info: { componentStack: string }) {
    console.error(`[PanelErrorBoundary:${this.props.panelName}]`, error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div
          className="flex flex-col items-center justify-center h-full min-h-[150px] gap-3 p-6 bg-studio-surface rounded-lg border border-red-500/30"
          role="alert"
          aria-label={`${this.props.panelName} panel error`}
        >
          <p className="text-red-400 font-semibold text-sm">{this.props.panelName} panel crashed</p>
          <p className="text-studio-muted text-xs max-w-md text-center">{this.state.message}</p>
          <button
            onClick={this.handleReload}
            className="px-3 py-1.5 rounded bg-studio-accent text-white text-xs hover:opacity-80 transition-opacity"
            aria-label={`Reload ${this.props.panelName} panel`}
          >
            Reload panel
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
