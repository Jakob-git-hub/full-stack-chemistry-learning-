import { useState, useEffect, useRef, useCallback } from "react";
import { useMotionValue, useTransform, useSpring, motion, AnimatePresence } from "framer-motion";
import UserMenu from "./UserMenu";

// ---------------------------------------------------------------------------
// ThemeToggle – sonnig / dunkel-Modus-Umschalter mit sanftem Icon-Wechsel
// ---------------------------------------------------------------------------
function ThemeToggle({ isDark, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? "Hellmodus aktivieren" : "Dunkelmodus aktivieren"}
      className="btn-press p-2 rounded-xl text-sm font-medium transition-all flex items-center gap-1.5 group"
    >
      <AnimatePresence mode="wait">
        {isDark ? (
          <motion.span
            key="sun"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            className="text-amber-500 group-hover:text-amber-400"
          >
            ☀️
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            className="text-indigo-400 group-hover:text-indigo-300"
          >
            🌙
          </motion.span>
        )}
      </AnimatePresence>
      <span className="hidden sm:block">{isDark ? "Hell" : "Dunkel"}</span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Header – Fluid & Contextual Navigation
//
// Sticky header that hides on scroll down and reveals on scroll up.
// Sticky header with glass backdrop, pressed-state buttons, mobile drawer.
// ---------------------------------------------------------------------------
export default function Header({ view, onMenuItem, onLogin, onProfile, user, isAdmin }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    // Initialisiere aus dem selben persistierten Quellwert wie App (localStorage),
    // damit der Umschalter sofort den tatsächlichen Theme widerspiegelt und nicht
    // von der Render-/Effect-Reihenfolge zwischen App und Header abhaengt.
    let saved = "light";
    if (typeof document !== "undefined" && document.documentElement) {
      const dom = document.documentElement.dataset.theme;
      if (dom) saved = dom;
    }
    if (typeof localStorage !== "undefined") {
      try {
        const ls = localStorage.getItem("chemvibe_theme");
        if (ls) saved = ls;
      } catch {
        // localStorage nicht verfuegbar (z. B. privater Modus) -> Fallback bleibt
      }
    }
    return saved;
  });
  const isDark = theme === "dark";
  const scrollY = useMotionValue(0);
  const lastScrollY = useRef(0);
  const ticking = useRef(false);

  const [scrolled, setScrolled] = useState(false);

  // Theme persistence: write the actual theme value (incl. "warm") to
  // localStorage + data-theme attribute on change. Never overwrites a saved
  // "warm" preference with "light".
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("chemvibe_theme", theme);
    } catch {
      // localStorage nicht verfügbar → ignorieren
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  // Hide-on-scroll-down / reveal-on-scroll-up via a spring-bound translateY.
  const scrollProgress = useTransform(scrollY, [0, 1], [0, 1]);
  const headerShift = useSpring(scrollProgress, { stiffness: 300, damping: 30 });

  const handleScroll = useCallback(() => {
    const y = window.scrollY;
    if (!ticking.current) {
      window.requestAnimationFrame(() => {
        const direction = y > lastScrollY.current && y > 60 ? "down" : "up";
        if (direction === "down" && y > lastScrollY.current) {
          scrollY.set(y);
        } else if (direction === "up") {
          scrollY.set(y);
        } else {
          scrollY.set(y);
        }
        lastScrollY.current = y;
        setScrolled(y > 10);
        ticking.current = false;
      });
      ticking.current = true;
    }
  }, [scrollY]);

  useEffect(() => {
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [handleScroll]);

  // When transform hits a threshold, fully hide the header on scroll-down.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const unsub = scrollY.on("change", (latest) => {
      const goingDown = latest > lastScrollY.current;
      setHidden(goingDown && latest > 120);
      lastScrollY.current = latest;
    });
    return () => unsub();
  }, [scrollY]);

  const navigationItems = [
    { id: "badges", label: "Erfolge", onClick: () => onMenuItem("badges") },
    { id: "settings", label: "Einstellungen", onClick: () => onMenuItem("settings") },
    { id: "history", label: "Verlauf", onClick: () => onMenuItem("history") },
  ];

  return (
    <motion.header
      initial={false}
      animate={{
        y: hidden ? -60 : 0,
      }}
      transition={{ type: "spring", stiffness: 400, damping: 28, duration: 0.25 }}
      className={`sticky top-0 z-40 ${
        scrolled ? "glass-strong" : "bg-white/85 backdrop-blur-md"
      } border-b border-white/70`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2">
        {/* Brand */}
        <div
          onClick={() => onMenuItem("skilltree")}
          className="flex items-center gap-2 sm:gap-3 cursor-pointer select-none group"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && onMenuItem("skilltree")}
          aria-label="Zurück zum Lernpfad"
        >
          <div className="w-10 h-10 shrink-0 rounded-2xl bg-gradient-to-br from-rose-400 via-amber-400 to-indigo-400 flex items-center justify-center text-white font-bold text-xl">
            C
          </div>
          <div className="hidden sm:block">
            <h1 className="font-bold text-[var(--chemvibe-ink)] tracking-tight">ChemVibe</h1>
            <p className="text-[var(--chemvibe-muted)] text-xs">Organische Chemie – Lernpfad</p>
          </div>
        </div>

        {/* Navigation + Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          <nav aria-label="Hauptnavigation" className="hidden md:flex items-center gap-1">
            {navigationItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={view === item.id ? "page" : undefined}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 btn-press ${
                  view === item.id
                    ? "bg-indigo-600 text-white"
                    : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                }`}
              >
                {item.label}
              </button>
            ))}
            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onMenuItem("admin");
                }}
                className="btn-press text-gray-500 hover:text-indigo-600 hover:bg-gray-100 px-3 py-1.5 rounded-xl transition-all"
                title="Admin Dashboard (Ctrl+Shift+A)"
              >
                ⚙️
              </button>
            )}
          </nav>

          <div className="relative md:hidden">
            <button
              type="button"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-navigation"
              aria-label={mobileNavOpen ? "Menü schließen" : "Menü öffnen"}
              onClick={() => setMobileNavOpen((open) => !open)}
              className="btn-press px-3 py-2 rounded-xl text-sm font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-all"
            >
              Menü
            </button>
            {mobileNavOpen && (
              <motion.nav
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                id="mobile-navigation"
                aria-label="Mobile-Navigation"
                className="absolute right-0 mt-2 w-56 rounded-2xl border border-white/70 bg-white/95 backdrop-blur-md p-3 shadow-xl z-50"
              >
                {navigationItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.onClick();
                      setMobileNavOpen(false);
                    }}
                    aria-current={view === item.id ? "page" : undefined}
                    className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-indigo-600 transition-colors"
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onProfile();
                    setMobileNavOpen(false);
                  }}
                  aria-current={view === "profile" ? "page" : undefined}
                  className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-indigo-600 transition-colors"
                >
                  👤 Profil
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onMenuItem("admin");
                      setMobileNavOpen(false);
                    }}
                    className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-colors"
                  >
                    ⚙️ Admin
                  </button>
                )}
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      onLogin();
                      setMobileNavOpen(false);
                    }}
                    className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-colors"
                  >
                    Anmelden
                  </button>
                )}
              </motion.nav>
            )}
          </div>

          <ThemeToggle isDark={isDark} onToggle={handleToggleTheme} />

          <UserMenu onProfile={onProfile} />

          {!user && (
            <button
              type="button"
              onClick={onLogin}
              className="btn-press px-4 py-2.5 rounded-2xl font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
            >
              Anmelden
            </button>
          )}
        </div>
      </div>
    </motion.header>
  );
}
