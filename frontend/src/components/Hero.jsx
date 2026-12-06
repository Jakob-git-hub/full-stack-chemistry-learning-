import { useState, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

// ---------------------------------------------------------------------------
// Hero – Full-bleed top fold
//
// Organic Fluidity: soft floating orbs, deep rounded corners, glassmorphism,
// fluid clamp typography with cascading character-by-character entrance.
// ---------------------------------------------------------------------------
export default function Hero({ onStartLesson, onViewLearningPath = () => {} }) {
  const [isVisible, setIsVisible] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const id = setTimeout(() => setIsVisible(true), 100);
    return () => clearTimeout(id);
  }, [reduced]);

  const headline = "Organische Chemie\nspielerisch meistern.";
  const lines = headline.split("\n");

  const charVariants = {
    hidden: {
      opacity: 0,
      y: reduced ? 0 : 40,
      rotateX: reduced ? 0 : 45,
    },
    visible: {
      opacity: 1,
      y: 0,
      rotateX: 0,
      transition: reduced
        ? { duration: 0.2 }
        : { type: "spring", stiffness: 400, damping: 22 },
    },
  };

  const lineVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.6, ease: "easeOut" },
    },
  };

  return (
    <section
      className="relative min-h-[100dvh] w-full overflow-hidden flex flex-col"
      aria-label="Hero"
    >
      <div className="noise-overlay" />

      {/* Depth layer: floating organic orbs behind the copy. */}
      <div className="absolute inset-0 -z-10 pointer-events-none overflow-hidden">
        <div
          className="absolute top-[-10%] left-[-10%] w-[45vw] h-[45vw] rounded-full bg-rose-200/60 blur-[120px] will-transform"
          style={{ animation: "orbFloat 14s ease-in-out infinite alternate" }}
        />
        <div
          className="absolute bottom-[-15%] right-[-12%] w-[50vw] h-[50vw] rounded-full bg-indigo-200/50 blur-[140px] will-transform"
          style={{ animation: "orbFloat 18s ease-in-out infinite alternate-reverse" }}
        />
        <div
          className="absolute top-[30%] left-[45%] w-[30vw] h-[30vw] rounded-full bg-amber-200/45 blur-[100px] will-transform"
          style={{ animation: "orbFloat 11s ease-in-out infinite alternate" }}
        />
      </div>

      <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isVisible ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={{ duration: reduced ? 0 : 0.7, ease: "easeOut" }}
          className="inline-flex items-center gap-2 rounded-2xl bg-white/60 backdrop-blur-sm border border-white/60 px-4 py-2 mb-8 shadow-sm"
        >
          <span className="text-indigo-600 font-bold text-xs tracking-wider uppercase">
            Neue Lektion verfügbar
          </span>
        </motion.div>

        <h1 className="mb-4 text-fluid-display font-black text-gray-900 tracking-tight text-balance">
          {lines.map((line, li) => (
            <motion.div
              key={li}
              className="block mb-1"
              initial={{ opacity: 0, y: 20 }}
              animate={isVisible ? "visible" : "hidden"}
              variants={lineVariants}
              transition={{ delay: reduced ? 0 : 0.15 * li }}
            >
              {line.split("").map((char, ci) => (
                <motion.span
                  key={`${li}-${ci}`}
                  className="inline-block"
                  initial="hidden"
                  animate="visible"
                  variants={charVariants}
                  transition={{ delay: reduced ? 0 : 0.15 * li + 0.04 * ci }}
                >
                  {char === " " ? "\u00A0" : char}
                </motion.span>
              ))}
            </motion.div>
          ))}
        </h1>

        <motion.p
          className="max-w-xl mb-10 text-fluid-lg text-gray-600 text-balance"
          initial={{ opacity: 0, y: 20 }}
          animate={isVisible ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={{ delay: reduced ? 0 : 0.5, duration: reduced ? 0 : 0.6 }}
        >
          Baue Moleküle, sammle XP und wachse deinen Streak – Lektion für
          Lektion zum Chemie-Profi.
        </motion.p>

        <AnimatePresence initial={false}>
          {isVisible && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-sm w-full">
              <button
                type="button"
                onClick={onStartLesson}
                className="magnetic group relative w-full py-4 rounded-2xl font-semibold bg-gradient-to-br from-rose-400 via-rose-500 to-amber-500 text-white shadow-lg shadow-rose-400/30 transition-all hover:-translate-y-1 hover:shadow-rose-500/40 active:scale-95 flex items-center justify-center gap-2"
              >
                <span className="flex items-center gap-1.5">
                  Erste Lektion starten ▸
                </span>
              </button>
              <button
                type="button"
                onClick={onViewLearningPath}
                className="magnetic group w-full py-4 rounded-2xl font-semibold glass text-gray-700 border border-white/60 transition-all hover:-translate-y-1 hover:bg-white/80 active:scale-95 flex items-center justify-center gap-2"
              >
                <span className="flex items-center gap-1.5">
                  Lernpfad ansehen 🗺️
                </span>
              </button>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Subtle scroll hint at the bottom edge. */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2, duration: 0.8 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-[bounce_2s_infinite] text-gray-400 text-sm"
      >
        ▾
      </motion.div>
    </section>
  );
}
