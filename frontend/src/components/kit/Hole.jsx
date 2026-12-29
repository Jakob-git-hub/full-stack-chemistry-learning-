import { UnitBall } from "./Paint";

/**
 * Rundes Loch für eine Kugel: Auswahl, Tage, Schalter. Kugel drin heißt „ja“.
 * ball  Farbe der Kugel (siehe Paint), ohne Angabe bleibt das Loch leer
 * core  Bis auf den Kern geschnitten: Hier fehlt als Nächstes eine Kugel
 */
export default function Hole({ ball, core = false, drop = false, className = "" }) {
  return (
    <svg viewBox="-17 -17 34 34" className={`block shrink-0 overflow-visible ${className}`} aria-hidden="true">
      <circle cx=".8" cy="1.6" r="17" fill="oklch(var(--foam-lip))" />
      <circle r="17" fill={core ? "oklch(var(--core-wall))" : "oklch(var(--foam-wall))"} />
      <circle cx=".9" cy="2.2" r="15" fill={core ? "oklch(var(--core))" : "oklch(var(--foam-deep))"} />
      {ball && (
        <g className={drop ? "drop" : undefined}>
          <g transform="scale(15.5)">
            <UnitBall token={ball} />
          </g>
        </g>
      )}
    </svg>
  );
}
