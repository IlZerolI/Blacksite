import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[blacksite] unhandled render error", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex h-screen items-center justify-center bg-canvas p-8">
        <div className="w-full max-w-lg border border-line bg-panel p-5">
          <div className="flex items-center gap-2 text-danger">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <p className="text-[13px] font-semibold tracking-[0.08em] uppercase">
              Interface error
            </p>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            The workspace interface stopped rendering. Reload the application to recover.
            No investigation data was modified.
          </p>
          <pre className="mt-3 max-h-40 overflow-auto border border-line bg-inset p-2 font-mono text-2xs text-faint">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 h-8 border border-accent-dim bg-accent px-3 text-xs font-medium text-white hover:bg-accent-strong"
          >
            Reload workspace
          </button>
        </div>
      </div>
    );
  }
}
