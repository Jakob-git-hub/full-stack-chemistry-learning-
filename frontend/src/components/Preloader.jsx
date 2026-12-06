import { useEffect, useState, useCallback } from "react";

// ---------------------------------------------------------------------------
// Preloader – Entry sequence
//
// Split-door reveal + staggered ChemVibe wordmark with gradient text mark.
// Mounts behind the app so there is never a blank/white screen. Once fonts
// resolve and the animation completes, `onFinish` fires and the caller fades
// the overlay out.
// ---------------------------------------------------------------------------
export default function Preloader({ onFinish }) {
  const [fontsReady, setFontsReady] = useState(false);
  const [finished, setFinished] = useState(false);

  // Wait for initial fonts (Inter) so the wordmark never flashes in a fallback.
  const handleFonts = useCallback(() => {
    const timer = setTimeout(() => setFontsReady(true), 400);
    if (document.fonts) {
      document.fonts.ready.then(() => setFontsReady(true)).catch(() => setFontsReady(true));
    }
    return () => clearTimeout(timer);
  }, []);

  useEffect(handleFonts, [handleFonts]);

  // Start the exit sequence once fonts are ready and the wordmark has played.
  useEffect(() => {
    if (!fontsReady) return;
    const id = setTimeout(() => {
      setFinished(true);
      const t = setTimeout(() => onFinish?.(), 1300); // door-split duration
      return () => clearTimeout(t);
    }, 1400); // char-stagger tail
    return () => clearTimeout(id);
  }, [fontsReady, onFinish]);

  const word = "ChemVibe";

  return (
    <div
      role="region"
      aria-label="Ladebildschirm"
      aria-busy={!finished}
      className={`preloader ${finished ? "exiting" : ""}`}
    >
      <div className="noise-overlay" style={{ opacity: 0.015 }} />

      <div className="preloader__split">
        <div className="preloader__door preloader__door--top" />
        <div className="preloader__door preloader__door--bottom" />
      </div>

      <div className="preloader__wordmark">
        <span className="preloader__word text-gradient font-black text-fluid-xl italic" aria-hidden={true}>
          {word.split("").map((char, i) => (
            <span key={i} className="preloader__char" style={{ animationDelay: `${70 * (i + 1)}ms` }}>
              {char}
            </span>
          ))}
        </span>
      </div>

      <div className="preloader__tagline">
        Organische Chemie entdecken
      </div>
    </div>
  );
}
