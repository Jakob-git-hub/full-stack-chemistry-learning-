import { useSyncExternalStore } from "react";
import { dayKey } from "./streak";

function subscribe(onChange) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** Der heutige UTC-Tag. Wer die App über Nacht offen lässt, bekommt beim Zurückkommen den neuen. */
export default function useToday() {
  return useSyncExternalStore(subscribe, () => dayKey(Date.now()));
}
