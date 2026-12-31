import { useEffect, useSyncExternalStore } from "react";
import useEvent from "./useEvent";

// ---------------------------------------------------------------------------
// Verbindung: Was tun, wenn das Netz weg ist, hängt oder der Server ausfällt?
// Appwrite meldet den HTTP-Status als code, das eigene Backend als status.
// ---------------------------------------------------------------------------
const statusOf = (err) => Number(err?.status ?? err?.code) || 0;

/** Bricht das Warten ab: Ein Netz, das hängt, meldet von allein nie einen Fehler. */
export function withTimeout(promise, ms) {
  let id;
  const limit = new Promise((_, reject) => {
    id = setTimeout(() => reject(Object.assign(new Error("Zeitüberschreitung"), { timedOut: true })), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(id));
}

/** Die Anfrage kam nicht durch. Chrome, Safari und Firefox sagen das jeweils anders. */
export const isConnectionError = (err) =>
  Boolean(err?.timedOut) ||
  (!statusOf(err) && /failed to fetch|load failed|networkerror|network request failed|connection was lost|appears to be offline/i.test(err?.message ?? ""));

/** Geht vorbei: Ein späterer Versuch kann gelingen. */
export const isTemporary = (err) => isConnectionError(err) || [408, 429].includes(statusOf(err)) || statusOf(err) >= 500;

/** Die Sitzung ist abgelaufen oder wurde woanders beendet. */
export const isSignedOut = (err) => statusOf(err) === 401;

/** Ein Programmteil ließ sich nicht nachladen: kein Netz, oder es gibt inzwischen eine neue Version. */
export const isChunkError = (err) =>
  /dynamically imported module|importing a module script failed|unable to preload css|valid javascript mime type/i.test(err?.message ?? "");

function subscribe(onChange) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine !== false);

/** Ruft handler auf, sobald das Netz zurück ist. */
export function useReconnect(handler) {
  const run = useEvent(handler);
  useEffect(() => {
    const onOnline = () => run();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [run]);
}
