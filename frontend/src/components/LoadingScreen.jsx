import { Mark } from "./kit/Logo";

/** Kurzes Laden bleibt still; Text und Kreisel kommen erst nach 300 ms dazu. */
export default function LoadingScreen({ message }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid min-h-[80dvh] place-items-center px-5">
      <div className="grid justify-items-center gap-5">
        <Mark size={72} />
        <p className="late flex items-center gap-3 text-mute">
          <span className="spinner" aria-hidden="true" />
          {message}
        </p>
      </div>
    </div>
  );
}
