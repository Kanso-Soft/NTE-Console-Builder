import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { I18nContext, type I18nContextValue } from '../i18n';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public static contextType = I18nContext;
  declare context: I18nContextValue;

  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught UI error caught by ErrorBoundary:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const { t } = this.context;
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center select-none bg-[var(--canvas-bg)] p-8 text-[var(--text-primary)]">
          <div className="bento-card max-w-md w-full flex flex-col items-center text-center p-8 border-rose-500/30 bg-[var(--surface-elevated)] shadow-soft-elevated">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/15 text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.2)]">
              <AlertTriangle size={32} />
            </div>
            <h2 className="mb-1 text-base font-bold text-white uppercase tracking-wider">
              {t.errorBoundaryTitle}
            </h2>
            <p className="mb-6 font-mono text-xs text-rose-300/80 bg-rose-500/10 p-3 rounded-xl border border-rose-500/20 w-full break-words">
              {this.state.error?.message || t.errorBoundaryFallback}
            </p>
            <button
              onClick={this.handleReload}
              className="primary-button w-full justify-center"
            >
              <RotateCcw size={15} />
              <span>{t.errorBoundaryReload}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
