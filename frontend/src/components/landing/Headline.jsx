import { useEffect, useId, useRef } from "react";
import { prefersReducedMotion } from "../../utils/motion";
import { GLYPHS, LINES } from "./letters";

const PITCH = 800; // Zeilenabstand in Tausendstel Geviert
const LEFT = 31; // Vorbreite des C, damit die Zeile bündig beginnt
const DEPTH = [34, 62];
const WIDTH = 7400;
const TOP = -752;
const HEIGHT = 2 * PITCH - TOP + 40;

// Der Punkt hinter „stecken“ ist ein Loch, in dem das lose Wasserstoffatom liegt.
const DOT = { x: 5178, y: 2 * PITCH - 268, r: 280 };
export const DOT_BOX = {
  left: `${((DOT.x - LEFT - DOT.r) / WIDTH) * 100}%`,
  top: `${((DOT.y - DOT.r - TOP) / HEIGHT) * 100}%`,
  width: `${((DOT.r * 2) / WIDTH) * 100}%`,
};

// Von hier breitet sich das Licht aus: der Stelle, an der das Atom einrastet.
const SOURCE = [6300, 1500];
const LETTERS = LINES.flatMap((line, row) =>
  line.map(([char, x], i) => ({
    key: `${row}-${i}`,
    d: GLYPHS[char],
    x,
    y: row * PITCH,
    delay: Math.max(0, Math.round((Math.hypot(x + 350 - SOURCE[0], row * PITCH - 300 - SOURCE[1]) - 1100) * 0.085)),
  }))
);
// Der Trennstrich hinter „Zusammen“ ist ein Verbinder: Er hält das Wort zusammen.
const BOND = { x: 6905, y: PITCH - 262, w: 470, h: 176 };
const SLOT = `M${BOND.h / 2} 0H${BOND.w - BOND.h / 2}A${BOND.h / 2} ${BOND.h / 2} 0 0 1 ${BOND.w - BOND.h / 2} ${BOND.h}H${BOND.h / 2}A${BOND.h / 2} ${BOND.h / 2} 0 0 1 ${BOND.h / 2} 0Z`;
const ROUND = `M${-DOT.r} 0A${DOT.r} ${DOT.r} 0 1 1 ${DOT.r} 0A${DOT.r} ${DOT.r} 0 1 1 ${-DOT.r} 0Z`;

/** Man sieht dem Zeiger nach in die Buchstaben hinein. Prinzip: Solid Drawing. */
function useDepth(svg) {
  useEffect(() => {
    const node = svg.current;
    if (!node || prefersReducedMotion() || !window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return undefined;
    let frame = 0;
    const now = [0, 0];
    const goal = [0, 0];
    const tick = () => {
      now.forEach((value, i) => (now[i] = value + (goal[i] - value) * 0.12));
      const still = Math.abs(goal[0] - now[0]) + Math.abs(goal[1] - now[1]) < 0.004;
      node.style.setProperty("--look-x", (-now[0] * 26).toFixed(1));
      node.style.setProperty("--look-y", (-now[1] * 26).toFixed(1));
      frame = still ? 0 : requestAnimationFrame(tick);
    };
    const onMove = (event) => {
      goal[0] = (event.clientX / window.innerWidth) * 2 - 1;
      goal[1] = Math.min(1, (event.clientY / window.innerHeight) * 2 - 1);
      if (!frame && window.scrollY < window.innerHeight) frame = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, [svg]);
}

/** „Chemie zum Zusammenstecken“, tief in den Schaumstoff geschnitten. lit: Der Kern leuchtet durch. */
export default function Headline({ lit }) {
  const id = `h${useId().replace(/\W/g, "")}`;
  const svg = useRef(null);
  useDepth(svg);
  const cuts = [...LETTERS, { key: "bond", d: SLOT, x: BOND.x, y: BOND.y, delay: 60 }, { key: "dot", d: ROUND, x: DOT.x, y: DOT.y, delay: 0 }];
  return (
    <svg
      ref={svg}
      viewBox={`${LEFT} ${TOP} ${WIDTH} ${HEIGHT}`}
      className={`headline block w-full overflow-visible ${lit ? "is-lit" : ""}`}
      aria-hidden="true"
    >
      {cuts.map(({ key, d, x, y, delay }) => (
        <g key={key} transform={`translate(${x} ${y})`} style={{ "--wait": `${delay}ms` }} className={key === "dot" ? "is-core" : undefined}>
          <clipPath id={`${id}-${key}`}>
            <path d={d} />
          </clipPath>
          <path d={d} transform="translate(9 17)" fill="oklch(var(--foam-lip))" />
          <path d={d} className="glyph-wall" />
          <g clipPath={`url(#${id}-${key})`}>
            <g transform={`translate(${DEPTH.join(" ")})`}>
              <path d={d} className="glyph-floor" />
            </g>
          </g>
        </g>
      ))}
      <g transform={`translate(${BOND.x + 40} ${BOND.y + 34})`}>
        <rect x="16" y="30" width={BOND.w - 62} height="112" rx="56" fill="#000" opacity=".28" />
        <rect width={BOND.w - 62} height="112" rx="56" fill="var(--stick-lo)" />
        <rect x="3" y="4" width={BOND.w - 70} height="88" rx="44" fill="var(--stick)" />
        <rect x="42" y="18" width={BOND.w - 150} height="22" rx="11" fill="var(--stick-hi)" />
      </g>
    </svg>
  );
}
