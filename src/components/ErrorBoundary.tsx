import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { AppDataError } from '../domain/sanitizers';

interface ErrorBoundaryProps {
  children: React.ReactNode;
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
    if (error instanceof AppDataError) {
      return { hasError: true, message: error.message };
    }
    return {
      hasError: true,
      message: 'Beklenmeyen bir uygulama hatası oluştu. Sayfayı yenileyerek devam edebilirsiniz.',
    };
  }

  componentDidCatch(error: Error): void {
    if (import.meta.env.DEV) {
      console.error('[OtoKarne] ErrorBoundary caught:', error);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh cockpit-canvas text-[#F8FAFC] flex items-center justify-center p-4 sm:p-6">
          <div className="cockpit-panel-crimson max-w-md w-full rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#EF4444]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-semibold text-[#F8FAFC]">Bir Sorun Oluştu</h2>
            </div>
            <p className="text-sm text-[#94A3B8] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cockpit-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
