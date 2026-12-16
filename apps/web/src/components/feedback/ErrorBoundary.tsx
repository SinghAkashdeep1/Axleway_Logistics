import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { clearChunkReloadGuard, isChunkLoadError } from '@/lib/lazyLoad';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const chunkError = isChunkLoadError(new Error(this.state.message));
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F3F1EC] p-6">
          <div className="max-w-md rounded-[20px] border border-[#FECACA] bg-white p-6 text-center shadow-sm">
            <AlertTriangle className="mx-auto h-10 w-10 text-[#DC2626]" />
            <h1 className="mt-3 text-lg font-semibold text-[#111827]">
              {chunkError ? 'Application update available' : 'Something went wrong'}
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              {chunkError
                ? 'A newer version of the application was deployed or a page module failed to load. Please reload to continue.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                clearChunkReloadGuard();
                window.location.reload();
              }}
              className="mt-4 rounded-full bg-[#111827] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1F2937]"
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
