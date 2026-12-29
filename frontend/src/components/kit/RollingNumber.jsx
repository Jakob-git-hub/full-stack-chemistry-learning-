import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

// ---------------------------------------------------------------------------
// Zahlen und Formeln rollen Zeichen für Zeichen, und nur die Zeichen, die sich
// ändern. Größer steigt, kleiner fällt. Prinzip: Bögen und Staging, die
// Bewegung sagt „mehr“ oder „weniger“.
// ---------------------------------------------------------------------------
const EASE = [0.33, 1, 0.68, 1];
const ROLL = { duration: 0.34, ease: EASE };
const GLIDE = { duration: 0.22, ease: EASE };

const roll = {
  enter: (dir) => ({ y: `${0.6 * dir}em`, opacity: 0, filter: "blur(0.1em)" }),
  center: { y: "0em", opacity: 1, filter: "blur(0em)" },
  leave: (dir) => ({
    y: `${-0.6 * dir}em`,
    opacity: 0,
    filter: "blur(0.1em)",
    transition: { ...ROLL, opacity: { duration: 0.24, ease: EASE } },
  }),
};
const fade = { enter: { opacity: 0 }, center: { opacity: 1 }, leave: { opacity: 0 } };

/**
 * text      was dasteht, z. B. "CH₃O" oder "150"
 * order     Zahl, die die Richtung bestimmt (Standard: der Zahlenwert des Texts)
 * fromLeft  Formeln vergleichen von links, Zahlen von rechts
 */
export default function RollingNumber({ text, order, fromLeft = false, live = false }) {
  const reduce = useReducedMotion();
  const rank = order ?? Number.parseFloat(text);
  const [last, setLast] = useState({ rank, direction: 1 });
  if (rank !== last.rank && !Number.isNaN(rank)) setLast({ rank, direction: rank < last.rank ? -1 : 1 });
  const { direction } = last;

  const chars = [...text].map((char) => (char === " " ? "\u00a0" : char));
  return (
    <span className="rolling">
      <span className="sr-only" aria-live={live ? "polite" : undefined}>
        {text}
      </span>
      <span aria-hidden="true">
        {chars.map((char, i) => (
          <motion.span
            key={fromLeft ? i : chars.length - i}
            className="cell"
            layout={reduce ? false : "position"}
            transition={GLIDE}
          >
            <AnimatePresence mode="popLayout" initial={false} custom={direction}>
              <motion.span
                key={char}
                className="glyph"
                custom={direction}
                variants={reduce ? fade : roll}
                initial="enter"
                animate="center"
                exit="leave"
                transition={reduce ? { duration: 0.15 } : ROLL}
              >
                {char}
              </motion.span>
            </AnimatePresence>
          </motion.span>
        ))}
      </span>
    </span>
  );
}
