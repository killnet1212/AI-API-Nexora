import { Component, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface State {
  error: Error | null;
}

/** Global error boundary — a render crash shows a card instead of a white screen. */
export default class ErrorBoundary extends Component<{ children: ReactNode; label?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: any) {
    // keep the crash visible during the build log
    // eslint-disable-next-line no-console
    console.error('[nexora] crash:', error, info?.componentStack ?? '');
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="nx-card max-w-[520px] p-6 text-center">
            <span className="inline-grid place-items-center w-12 h-12 rounded-xl mb-3" style={{ background: 'rgba(239,68,68,0.12)', color: 'var(--color-err)' }}>
              <AlertTriangle size={24} />
            </span>
            <h2 className="text-[17px] font-bold">{this.props.label || 'Раздел временно недоступен'}</h2>
            <p className="text-[13px] text-[var(--color-ink-2)] mt-2 leading-relaxed">
              При рендере интерфейса произошла ошибка — данные на сервере не были затронуты.
            </p>
            <pre className="mt-3 text-left text-[11.5px] leading-relaxed text-[var(--color-ink-3)] bg-black/40 border border-[var(--color-line)] rounded-lg p-3 overflow-auto max-h-40 whitespace-pre-wrap">
              {String(this.state.error?.message || this.state.error)}
            </pre>
            <button className="nx-btn nx-btn-primary mt-4" onClick={() => this.setState({ error: null })}>
              Повторить
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
