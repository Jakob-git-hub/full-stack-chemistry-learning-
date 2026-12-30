import { useCallback, useSyncExternalStore } from "react";

/** Passt die Medienabfrage gerade? Ohne matchMedia (Tests) gilt fallback. */
export default function useMedia(query, fallback = true) {
  const subscribe = useCallback(
    (onChange) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener("change", onChange);
      return () => list?.removeEventListener("change", onChange);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? fallback);
}
