import { Component, type ErrorInfo, type ReactNode } from "react";

type State = { error: Error | null };

/** Si una pantalla se rompe, muestra qué pasó en vez de dejar la página en blanco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Error en la interfaz:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center p-4">
        <div role="alert" className="w-full max-w-md rounded-lg border border-danger/50 bg-surface p-6">
          <p className="text-xs font-bold uppercase tracking-wide text-danger">Error en la pantalla</p>
          <h1 className="mt-2 text-xl font-bold text-text">Esta pantalla dejó de funcionar</h1>
          <p className="mt-3 text-sm text-text-muted">Ocurrió un error en la página y no se pudo mostrar. Detalle del error:</p>
          <pre className="mt-3 overflow-x-auto rounded-md bg-bg p-3 text-xs whitespace-pre-wrap text-danger">{this.state.error.message}</pre>
          <p className="mt-3 text-sm text-text-muted">Probá recargar. Si vuelve a pasar, mandale este detalle a soporte.</p>
          <button className="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-bold text-on-accent" onClick={() => window.location.reload()}>
            Recargar la página
          </button>
        </div>
      </div>
    );
  }
}
