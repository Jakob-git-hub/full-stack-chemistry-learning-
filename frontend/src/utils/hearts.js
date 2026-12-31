import { useEffect, useState } from "react";
import { useReconnect } from "./network";
import useEvent from "./useEvent";

export const MAX_HEARTS = 3;
export const HEART_MINUTES = 30;
const REFILL = HEART_MINUTES * 60 * 1000;

/** Zeitpunkt, zu dem das nächste Herz fällig ist, oder null bei vollen Herzen. */
export function nextHeartAt(profile) {
  if (!profile || (profile.hearts ?? MAX_HEARTS) >= MAX_HEARTS) return null;
  const since = Date.parse(profile.lastHeartRegen ?? "");
  return Number.isFinite(since) ? since + REFILL : 0; // 0: Die Uhr läuft noch nicht
}

/**
 * Herzen füllen sich von selbst: beim Öffnen der App und sobald die Zeit um ist.
 * refill prüft selbst, wie viele Herzen fällig sind (regenerateHearts).
 */
export function useHeartRefill(profile, refill) {
  const due = nextHeartAt(profile);
  const run = useEvent(async () => {
    try {
      await refill?.();
    } catch (err) {
      console.warn("Herzen konnten nicht aufgefüllt werden:", err?.message);
    }
  });
  useEffect(() => {
    if (due === null) return undefined;
    const id = setTimeout(run, Math.max(0, due - Date.now()) + 50);
    return () => clearTimeout(id);
  }, [due, run]);
  // Ohne Netz ging der Versuch ins Leere, und due ändert sich dadurch nicht.
  useReconnect(() => {
    if (due !== null && due <= Date.now()) run();
  });
}

/** Minuten bis zum nächsten Herz, zählt mit. */
export function useMinutesToHeart(profile) {
  const [now, setNow] = useState(() => Date.now());
  const due = nextHeartAt(profile);
  useEffect(() => {
    if (!due) return undefined;
    const id = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(id);
  }, [due]);
  if (due === null) return null;
  return due ? Math.min(HEART_MINUTES, Math.max(1, Math.ceil((due - now) / 60000))) : HEART_MINUTES;
}
