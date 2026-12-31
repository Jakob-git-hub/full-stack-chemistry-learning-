import { useEffect, useState } from "react";
import { Mark } from "./kit/Logo";

const TOO_LONG = 10000;

/** Kurzes Laden bleibt still; Text und Kreisel kommen erst nach 300 ms dazu, ein Ausweg nach 10 s. */
export default function LoadingScreen({ message }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), TOO_LONG);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="grid min-h-[80dvh] place-items-center px-5">
      <div className="grid justify-items-center gap-5 text-center">
        <Mark size={72} />
        <p role="status" aria-live="polite" aria-busy="true" className="late flex items-center gap-3 text-mute">
          <span className="spinner" aria-hidden="true" />
          {slow ? "Das dauert länger als sonst. Prüfe deine Verbindung." : message}
        </p>
        {slow && (
          <button type="button" className="btn btn-foam" onClick={() => window.location.reload()}>Seite neu laden</button>
        )}
      </div>
    </div>
  );
}
