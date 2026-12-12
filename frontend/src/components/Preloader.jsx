import { useEffect, useState, useCallback } from "react";

// ---------------------------------------------------------------------------
// Preloader – Entry sequence
//
// Labor-Tagebuch Eintritt: Spaltentür-Enthüllung + gestaffeltes ChemVibe
// Wortmark mit Lab-Tinten-Gradient. Hinter der App montiert, sodass es nie
// einen weißen/leeren Bildschirm gibt. Sobald die Schriftarten geladen sind
// und die Animation abgeschlossen ist, feuert `onFinish` und der Caller blendet
// das Overlay aus.
// ---------------------------------------------------------------------------
export default function Preloader({ onFinish }) {
  const [fontsReady, setFontsReady] = useState(false);
  const [finished, setFinished] = useState(false);

  // Warte auf initiale Schriften (Inter), damit die Wortmarke nie in einem
  // Fallback aufblitzt.
  const handleFonts = useCallback(() => {
    const timer = setTimeout(() => setFontsReady(true), 400);
    if (document.fonts) {
      document.fonts
        .ready
        .then(() => setFontsReady(true))
        .catch(() => setFontsReady(true));
    }
    return () => clearTimeout(timer);
  }, []);

  useEffect(handleFonts, [handleFonts]);

  // Start Exit-Sequenz, sobald Schriften bereit und Wortmarke abgespielt.
  useEffect(() => {
    if (!fontsReady) return;
    const id = setTimeout(() => {
      setFinished(true);
      const t = setTimeout(() => onFinish?.(), 1300); // Tür-Split-Dauer
      return () => clearTimeout(t);
    }, 1400); // Charakter-Stagger-Ende
    return () => clearTimeout(id);
  }, [fontsReady, onFinish]);

  const word = "ChemVibe";

  return (
    <div
      role="region"
      aria-label="Ladebildschirm"
      aria-busy={!finished}
      className={`preloader ${finished ? "exiting" : ""} fixed inset-0 z-[60] flex items-center justify-center bg-[var(--chemvibe-bg)]`}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="preloader__door preloader__door--left" aria-hidden="true" />
        <div className="preloader__door preloader__door--right" aria-hidden="true" />

        <div className="preloader__wordmark relative z-10">
          <span
            className="preloader__word font-serif font-black text-fluid-xl italic tracking-tighter text-[var(--chemvibe-ink)]"
            aria-hidden={true}
          >
            {word.split("").map((char, i) => (
              <span
                key={i}
                className="preloader__char inline-block"
                style={{ animationDelay: `${70 * (i + 1)}ms` }}
              >
                {char}
              </span>
            ))}
          </span>
        </div>

        <div className="preloader__tagline text-[var(--chemvibe-muted)] text-xs font-medium uppercase tracking-widest">
          Labor-Tagebuch &middot; Organische Chemie
        </div>
      </div>
    </div>
  );
}
