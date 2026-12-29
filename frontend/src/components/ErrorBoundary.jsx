import { Component } from "react";
import CutOut from "./kit/CutOut";

/** Fängt Abstürze und nicht ladbare Programmteile ab, statt eine leere Seite zu zeigen. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error("Ansicht konnte nicht angezeigt werden:", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-5">
        <CutOut shape="flask" width={300} height={200} className="max-w-64" />
        <div>
          <h1 className="title">Hier ist etwas zerbrochen</h1>
          <p className="mt-2 text-mute">Dein Fortschritt ist gespeichert. Lade die Seite neu, dann geht es weiter.</p>
        </div>
        <button type="button" className="btn btn-core justify-self-start" onClick={() => window.location.reload()}>
          Seite neu laden
        </button>
      </main>
    );
  }
}
