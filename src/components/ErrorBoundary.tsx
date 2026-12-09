import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { AppLanguage } from '../types/domain';
import { translate } from '../i18n/useTranslation';

interface ErrorBoundaryProps {
  children: ReactNode;
  lang: AppLanguage;
  onRestoreCleanState?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error captured cleanly by boundary; avoid noisy raw console traces
  }

  handleRecover = () => {
    try {
      this.props.onRestoreCleanState?.();
    } catch {
      // ignore cleanup failures
    }
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const { lang } = this.props;
      return (
        <div
          role="alert"
          className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6 text-[#1C1917]"
        >
          <div className="w-full max-w-md rounded-lg border border-[#DDD6CB] bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 text-[#991B1B]">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h1 className="text-base font-bold text-[#1C1917]">
                {translate(lang, 'errorBoundaryTitle')}
              </h1>
            </div>
            <p className="text-sm text-[#44403C]">
              {translate(lang, 'errorBoundaryDesc')}
            </p>
            <button
              type="button"
              onClick={this.handleRecover}
              className="inline-flex items-center gap-2 rounded-md bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3D21]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              {translate(lang, 'restoreCleanStateBtn')}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
