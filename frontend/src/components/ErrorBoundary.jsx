import { Component } from "react";
import { clearDraft } from "../utils/draft";
import { forgetFailures } from "../utils/lazyView";
import { isChunkError } from "../utils/network";
import CutOut from "./kit/CutOut";

/** Alles vergessen, was denselben Absturz gleich wieder auslösen könnte. Gespeicherter Fortschritt bleibt. */
function startOver() {
  clearDraft();
  window.history.replaceState(null, "");
  window.location.assign("/");
}

/**
 * Fängt Abstürze und nicht ladbare Programmteile ab, statt eine leere Seite zu zeigen.
 * inside    die Kopfzeile darüber steht noch
 * resetKey  ändert er sich, war es eine andere Ansicht: neuer Versuch
 */
export default class ErrorBoundary extends Component {
  state = { error: null, online: true };

  static getDerivedStateFromError(error) {
    return { error: error ?? new Error("Unbekannter Fehler"), online: navigator.onLine !== false };
  }

  componentDidCatch(error, info) {
    console.error("Ansicht konnte nicht angezeigt werden:", error, info.componentStack);
  }

  componentDidMount() {
    window.addEventListener("online", this.onOnline);
  }

  componentDidUpdate(last) {
    if (this.state.error && last.resetKey !== this.props.resetKey) this.retry();
  }

  componentWillUnmount() {
    window.removeEventListener("online", this.onOnline);
  }

  onOnline = () => {
    if (this.state.error && isChunkError(this.state.error)) this.retry();
  };

  retry = () => {
    forgetFailures();
    this.setState({ error: null });
  };

  render() {
    const { error, online } = this.state;
    if (!error) return this.props.children;
    const missing = isChunkError(error);
    const Tag = this.props.inside ? "div" : "main";
    return (
      <Tag className={`mx-auto grid max-w-md content-center gap-6 px-5 ${this.props.inside ? "min-h-[80dvh]" : "min-h-dvh"}`}>
        <CutOut shape="flask" width={300} height={200} className="max-w-64" />
        <div role="alert">
          <h1 className="title">{missing ? "Das ließ sich nicht laden" : "Hier ist etwas zerbrochen"}</h1>
          <p className="mt-2 text-mute">
            {!missing && "Dein gespeicherter Fortschritt ist sicher. Lade die Seite neu, dann geht es weiter."}
            {missing && (online ? "Vielleicht gibt es eine neue Version von ChemVibe. Lade die Seite neu, dann geht es weiter." : "Du hast gerade keine Verbindung. Sobald sie zurück ist, geht es weiter.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {missing && !online ? (
            <button type="button" className="btn btn-core" onClick={this.retry}>Erneut versuchen</button>
          ) : (
            <button type="button" className="btn btn-core" onClick={() => window.location.reload()}>Seite neu laden</button>
          )}
          {!missing && (
            <button type="button" className="btn-quiet" onClick={startOver}>Zum Lernpfad</button>
          )}
        </div>
      </Tag>
    );
  }
}
