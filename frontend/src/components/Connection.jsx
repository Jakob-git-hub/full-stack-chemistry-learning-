import { useState } from "react";
import { useOnline, useReconnect } from "../utils/network";
import CutOut from "./kit/CutOut";

/** Ohne Verbindung geht es hier nicht weiter. Versucht es von selbst, sobald das Netz zurück ist. */
export function Unreachable({ title = "Keine Verbindung", text, onRetry, other }) {
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onRetry();
    } finally {
      setBusy(false);
    }
  };
  useReconnect(retry);
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-6 px-5">
      <CutOut shape="flask" width={300} height={200} className="max-w-64" />
      <div role="alert">
        <h1 className="title">{title}</h1>
        <p className="mt-2 text-mute">{text}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="btn btn-core" disabled={busy} onClick={retry}>
          {busy ? "Verbinde …" : "Erneut versuchen"}
        </button>
        {other && (
          <button type="button" className="btn-quiet" onClick={other.go}>{other.label}</button>
        )}
      </div>
    </main>
  );
}

/** Schmale Zeile ganz oben, solange das Netz weg ist. */
export function OfflineNotice({ saves }) {
  const online = useOnline();
  return (
    <div role="status">
      {!online && (
        <p className="bg-ink px-5 py-2 text-center text-caption font-[650] text-foam">
          Keine Verbindung.{saves && " Lern weiter, fertige Lektionen speichern wir später."}
        </p>
      )}
    </div>
  );
}

/** Meldung am unteren Rand mit einem Weg weiter. */
export function Toast({ children, onClose, action }) {
  return (
    <div role="alert" className="paper fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-sheet py-3 pl-5 pr-3 shadow-dialog">
      <p className="font-[600]">{children}</p>
      <div className="flex flex-wrap gap-1">
        {onClose && <button type="button" className="btn-quiet" onClick={onClose.go ?? onClose}>{onClose.label ?? "Schließen"}</button>}
        <button type="button" className={`btn ${action.main ? "btn-core" : "btn-foam"}`} onClick={action.go}>{action.label}</button>
      </div>
    </div>
  );
}
