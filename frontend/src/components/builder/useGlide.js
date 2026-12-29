import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../../utils/motion";
import { moveStick } from "./parts";

const SETTLE = 190;
const FLIGHT = 320;
const easeOut = (t) => 1 - (1 - t) ** 4;
// Geworfen: Die Kugel ist im ersten Bild schon unterwegs und bremst lange aus.
const easeThrow = (t) => 1 - (1 - t ** 1.35) ** 3.2;

/** Ort und Höhe eines Teils. Aus der Ablage fliegt es im Bogen, sonst rückt es gerade zurecht. */
function along({ from, flies }, to, t) {
  if (t >= 1) return { ...to, lift: 0 };
  const e = flies ? easeThrow(t) : easeOut(t);
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const lift = flies ? Math.sin(Math.PI * e) : 0;
  // Der Bogen wölbt sich nach oben, 12 % der Strecke.
  return { x: from.x + dx * e, y: from.y + dy * e - lift * Math.hypot(dx, dy) * 0.12, lift };
}

/**
 * Lässt Kugeln und Verbinder gemeinsam an ihren Platz gleiten.
 *
 * React setzt sofort die endgültigen Koordinaten. Dieser Hook verschiebt nur,
 * was man sieht: Er startet dort, wo das Teil gerade zu sehen war, und lässt
 * den Rest auslaufen. Jede neue Bewegung beginnt aus der laufenden heraus.
 * Neue Teile meldet launch(id, Startpunkt, { flies }) an, bevor sie entstehen.
 */
export default function useGlide({ atoms, bonds, held, instant }) {
  const [nodes] = useState(() => new Map());
  const [sticks] = useState(() => new Map());
  const [launches] = useState(() => new Map());
  const motions = useRef(new Map()); // id → { from, to, flies, begun, length }
  const shown = useRef(new Map());
  const frame = useRef(0);

  useLayoutEffect(() => {
    const goal = new Map(atoms.map((atom) => [atom.id, atom]));
    const still = instant || prefersReducedMotion();
    const next = new Map();
    goal.forEach((atom, id) => {
      const to = { x: atom.x, y: atom.y };
      const running = motions.current.get(id);
      const launched = launches.get(id);
      launches.delete(id);
      if (still || held.has(id)) return;
      if (running && running.to.x === to.x && running.to.y === to.y) return next.set(id, running);
      const from = launched?.from ?? shown.current.get(id);
      if (!from || Math.abs(from.x - to.x) + Math.abs(from.y - to.y) < 0.5) return;
      const flies = Boolean(launched?.flies);
      next.set(id, { from, to, flies, begun: 0, length: flies ? FLIGHT : SETTLE });
    });
    motions.current = next;

    const paint = (now) => {
      const places = new Map();
      goal.forEach((atom, id) => {
        const motion = motions.current.get(id);
        if (!motion) return places.set(id, { x: atom.x, y: atom.y, lift: 0 });
        motion.begun ||= now;
        // Der Zeitstempel eines Bildes kann knapp vor performance.now() liegen.
        const t = Math.max(0, Math.min(1, (now - motion.begun) / motion.length));
        places.set(id, along(motion, motion.to, t));
        if (t >= 1) motions.current.delete(id);
      });
      shown.current = places;
      places.forEach((p, id) => {
        const glide = nodes.get(id)?.firstElementChild;
        if (!glide) return;
        const [dx, dy] = [p.x - goal.get(id).x, p.y - goal.get(id).y];
        glide.style.transform = dx || dy ? `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)` : "";
        glide.style.setProperty("--lift", p.lift.toFixed(3));
        glide.classList.toggle("is-flying", p.lift > 0.001);
      });
      bonds.forEach(({ key, atom1, atom2 }) => {
        const [p, q] = [places.get(atom1), places.get(atom2)];
        const stick = sticks.get(key);
        if (p && q) moveStick(stick, p, q);
        // Der Verbinder rastet erst ein, wenn die geworfene Kugel angekommen ist.
        const thrown = motions.current.get(atom1)?.flies || motions.current.get(atom2)?.flies;
        if (stick) stick.style.opacity = thrown ? 0 : "";
      });
    };

    cancelAnimationFrame(frame.current);
    const tick = (now) => {
      paint(now);
      if (motions.current.size) frame.current = requestAnimationFrame(tick);
    };
    // Das erste Bild zeigt den Startpunkt; die Uhr läuft ab dem nächsten.
    paint(performance.now());
    if (motions.current.size) frame.current = requestAnimationFrame(tick);
  }, [atoms, bonds, held, instant, nodes, sticks, launches]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const [register] = useState(() => {
    const into = (map) => (id, node) => {
      if (node) map.set(id, node);
      else map.delete(id);
    };
    return { atom: into(nodes), stick: into(sticks), launch: (id, from, options) => launches.set(id, { from, ...options }) };
  });
  return register;
}
