import { elementOf } from "../../utils/elements";
import { MODEL_SCALE, project } from "../../utils/moleculeModel";
import { blend, combine, fromMatrix, ringsOf, toMatrix, turn } from "../../utils/unfold";

/* ---------------------------------------------------------------------------
   DREHBUCH (ms ab dem ersten Bild)

      0   Das eigene Molekül liegt flach da, wo es gebaut wurde      (Staging)
    160   klappt von der Mitte nach außen in den Raum auf            (Overlapping action)
    160   hebt ab, wandert im Bogen über sein Fach und dreht sich    (Arcs, Solid drawing)
          dabei einmal; die letzten Grad langsam                     (Slow out)
   1400   fällt ins Fach, wird dabei schneller                       (Slow in: Schwerkraft)
   1570   schlägt auf: Klacken, kleiner Rückprall, Szene geht weiter (Follow through)
   ------------------------------------------------------------------------ */
const TIMES = { hold: 160, open: 440, ring: 45, travel: 760, turn: 1240, drop: 170, hop: 150 };
const RISE = 30; // so hoch schwebt es, in px
const TAU = Math.PI * 2;

const clamp = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => a + (b - a) * t;
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const settle = (t) => 1 - (1 - t ** 1.5) ** 2.8;
const near = (now, goal, dt, tau) => now + (goal - now) * (1 - Math.exp(-dt / tau));
const f2 = (v) => Math.round(v * 100) / 100;

// Mehrfachbindungen auf der Arbeitsfläche: Breite und Abstand der Striche.
const FLAT = { 1: { w: 15, at: [0] }, 2: { w: 11, at: [-8.5, 8.5] }, 3: { w: 8.5, at: [-12, 0, 12] } };

/**
 * Bewegt das Modell auf der Bühne.
 *
 * model   räumliches Modell mit Ruhelage (pose)
 * place   { x, y, k, depth } Nullpunkt, Maßstab und Schnitttiefe in Bühnenpixeln
 * nodes   { part, shade, inside, outside, items: Map(key → { part, shade, letter }) }
 * flat    null oder { atoms: [{ x, y, r }], unit, start, scale } je Modell-Atom
 * onLand  wird bei jedem Aufschlag gerufen
 */
export function createShow({ model, place, nodes, flat, onLand }) {
  const rest = fromMatrix(model.pose);
  const rings = ringsOf(model);
  const last = Math.max(...rings);

  let q = rest;
  let lift = 0;
  let origin = [place.x, place.y];
  let k = place.k;
  let opening = null; // je Atom 0 (flach) bis 1 (räumlich); null: ganz offen
  let phase = null;
  let frame = 0;
  let drawn = [];

  const stickWhileFlat = (item, e) => {
    const [index, s] = item.key.slice(1).split("-").map(Number);
    const { a, b, order } = model.bonds[index];
    const [p, r] = [flat.atoms[a], flat.atoms[b]];
    const { w, at } = FLAT[order] ?? FLAT[1];
    const [dx, dy] = [r.x - p.x, r.y - p.y];
    const l = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / l, dy / l];
    const side = (at[s] ?? 0) * flat.unit;
    const x1 = p.x + ux * p.r * 0.85 - uy * side;
    const y1 = p.y + uy * p.r * 0.85 + ux * side;
    const x2 = r.x - ux * r.r * 0.85 - uy * side;
    const y2 = r.y - uy * r.r * 0.85 + ux * side;
    const goal = { x1, y1, x2, y2, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, width: w * flat.unit };
    return Object.fromEntries(Object.entries(goal).map(([key, value]) => [key, mix(value, item[key], e)]));
  };

  const draw = () => {
    const size = k * (1 + 0.12 * lift);
    const [ox, oy] = [origin[0], origin[1] - RISE * lift];
    const onStage = (item) =>
      item.kind === "ball"
        ? { ...item, x: ox + item.x * size, y: oy + item.y * size, r: item.r * size }
        : {
            ...item, x1: ox + item.x1 * size, y1: oy + item.y1 * size, x2: ox + item.x2 * size, y2: oy + item.y2 * size,
            cx: ox + item.cx * size, cy: oy + item.cy * size, width: item.width * size,
          };
    let items = project(model, toMatrix(q), { scale: MODEL_SCALE }).map(onStage);
    if (opening) {
      items = items
        .map((item) => {
          if (item.kind === "ball") {
            const from = flat.atoms[item.index];
            const e = opening[item.index];
            return { ...item, x: mix(from.x, item.x, e), y: mix(from.y, item.y, e), r: mix(from.r, item.r, e), z: from.hidden ? item.z - (1 - e) * 6 : item.z };
          }
          const { a, b } = model.bonds[Number(item.key.slice(1).split("-")[0])];
          const e = Math.min(opening[a], opening[b]);
          // Flach liegen Verbinder unter den Kugeln, im Raum daneben.
          return { ...item, ...stickWhileFlat(item, e), z: item.z - (1 - e) * 5 };
        })
        .sort((u, v) => u.z - v.z);
    }

    items.forEach((item) => {
      const node = nodes.items.get(item.key);
      if (!node) return;
      if (item.kind === "ball") {
        node.part.setAttribute("transform", `translate(${f2(item.x)} ${f2(item.y)}) scale(${f2(item.r)})`);
        node.shade.setAttribute("cx", f2(item.x));
        node.shade.setAttribute("cy", f2(item.y));
        node.shade.setAttribute("r", f2(item.r));
        const ink = opening ? 1 - clamp(opening[item.index] * 2.4) : 0;
        node.letter.style.opacity = flat?.atoms[item.index].hidden ? 0 : ink;
        return;
      }
      const d = `M${f2(item.x1)} ${f2(item.y1)}Q${f2(item.cx)} ${f2(item.cy)} ${f2(item.x2)} ${f2(item.y2)}`;
      const w = item.width;
      const [low, body, high] = node.part.children;
      [low, body, high, node.shade].forEach((path) => path.setAttribute("d", d));
      low.setAttribute("stroke-width", f2(w));
      node.shade.setAttribute("stroke-width", f2(w));
      body.setAttribute("stroke-width", f2(w * 0.72));
      body.setAttribute("transform", `translate(${f2(-w * 0.08)} ${f2(-w * 0.1)})`);
      high.setAttribute("stroke-width", f2(w * 0.22));
      high.setAttribute("transform", `translate(${f2(-w * 0.14)} ${f2(-w * 0.2)})`);
    });

    // Was vorn liegt, steht im SVG hinten.
    const order = items.map((item) => item.key);
    if (order.some((key, i) => key !== drawn[i])) {
      nodes.part.append(...order.map((key) => nodes.items.get(key).part));
      drawn = order;
    }

    // Der Schatten bleibt am Boden, während das Teil steigt.
    const open = opening ? inOut(clamp(opening.reduce((sum, e) => sum + e, 0) / opening.length)) : 1;
    const unit = flat?.unit ?? 1;
    const sx = mix(5 * unit, place.depth * (0.7 + 1.2 * lift), open);
    const sy = mix(8 * unit, place.depth * (1.15 + 1.6 * lift) + RISE * lift, open);
    nodes.shade.setAttribute("transform", `translate(${f2(sx)} ${f2(sy)})`);
    nodes.inside.style.opacity = opening ? 0.2 : mix(0.28, 0.2, clamp(lift * 2));
    nodes.outside.style.opacity = opening ? mix(0.2, 0.15, open) : 0.15 * clamp(lift * 4);
  };

  const loop = (now) => {
    frame = 0;
    const going = phase?.(now);
    draw();
    if (going && !frame) frame = requestAnimationFrame(loop);
  };
  const run = (step) => {
    phase = step;
    if (!frame) frame = requestAnimationFrame(loop);
  };
  /** Eine Phase mit eigener Uhr, die beim ersten Bild losläuft. */
  const timed = (step) => {
    let begun = 0;
    let before = 0;
    run((now) => {
      begun ||= now;
      const dt = before ? now - before : 16;
      before = now;
      return step(now - begun, dt);
    });
  };

  const atRest = () => {
    q = rest;
    lift = 0;
    origin = [place.x, place.y];
    k = place.k;
    opening = null;
  };

  const drop = () => {
    const from = lift;
    let landed = false;
    timed((t) => {
      if (t < TIMES.drop) {
        lift = from * (1 - (t / TIMES.drop) ** 2);
        return true;
      }
      if (!landed) {
        landed = true;
        atRest();
        onLand();
      }
      const u = (t - TIMES.drop) / TIMES.hop;
      lift = u < 1 ? 0.07 * Math.sin(Math.PI * u) : 0;
      return u < 1;
    });
  };

  const hover = (dt) => {
    lift = near(lift, 1, dt, 45);
    k = near(k, place.k, dt, 90);
    origin = [near(origin[0], place.x, dt, 90), near(origin[1], place.y, dt, 90)];
  };

  return {
    /** Liegt still in seinem Fach. */
    rest() {
      cancelAnimationFrame(frame);
      frame = 0;
      phase = null;
      atRest();
      draw();
    },

    /** Der große Auftritt. Ohne flaches Molekül beginnt er schwebend. */
    play() {
      const start = flat?.start ?? rest;
      const from = flat ? [flat.x, flat.y] : [place.x, place.y];
      const pose = (t) => {
        opening = flat ? rings.map((ring) => inOut(clamp((t - ring * TIMES.ring) / TIMES.open))) : null;
        if (opening && t > TIMES.open + last * TIMES.ring) opening = null;
        const way = inOut(clamp(t / TIMES.travel));
        const s = settle(clamp(t / TIMES.turn));
        q = combine(turn([0, 1, 0], TAU * (s - 1)), blend(start, rest, s));
        // Der Weg wölbt sich nach oben, 12 % der Strecke.
        const arc = Math.sin(Math.PI * way) * Math.hypot(place.x - from[0], place.y - from[1]) * 0.12;
        origin = [mix(from[0], place.x, way), mix(from[1], place.y, way) - arc];
        k = mix(flat?.scale || place.k, place.k, way);
        lift = inOut(clamp(t / TIMES.open));
      };
      pose(0);
      draw();
      timed((t) => {
        pose(Math.max(0, t - TIMES.hold));
        if (t >= TIMES.hold + TIMES.turn) drop();
        return true;
      });
    },

    /** Noch flach oder gerade am Aufklappen: Dann lässt es sich nicht greifen. */
    get busy() {
      return Boolean(opening);
    },

    grab(still) {
      if (still) {
        lift = 1;
        draw();
        return;
      }
      timed((_, dt) => {
        hover(dt);
        return true;
      });
    },

    /** Dreht um eine Strecke auf dem Bildschirm, wie eine Kugel unter dem Finger. */
    turnBy(dx, dy, redraw) {
      q = combine(turn([dy, dx, 0], Math.hypot(dx, dy)), q);
      if (redraw) draw();
    },

    /** Losgelassen: läuft aus, dreht sich zurück und fällt ins Fach. Ohne Schwung: eine Runde. stay: bleibt schweben, wie es liegt. */
    release({ axis, speed, tap, stay = false }) {
      const from = q;
      const tau = 220;
      if (stay && !tap) {
        timed((t, dt) => {
          hover(dt);
          q = combine(turn(axis, speed * tau * (1 - Math.exp(-t / tau))), from);
          return t < 1400;
        });
        return;
      }
      const left = 2 * Math.acos(Math.min(1, Math.abs(q.reduce((sum, v, i) => sum + v * rest[i], 0))));
      const length = tap ? 900 : 380 + 130 * left;
      timed((t, dt) => {
        hover(dt);
        const u = clamp(t / length);
        if (tap) q = combine(turn([0, 1, 0], TAU * (settle(u) - 1)), blend(from, rest, settle(u)));
        else q = blend(combine(turn(axis, speed * tau * (1 - Math.exp(-t / tau))), from), rest, inOut(u));
        if (u >= 1) drop();
        return true;
      });
    },

    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}

/** Rechnet das gebaute Molekül (Fensterpixel) in Bühnenpixel um, je Atom des Modells. */
export function flatOn(stage, built, fit, model) {
  if (!built || !fit) return null;
  const box = stage.getBoundingClientRect();
  const unit = built.unit;
  const parent = (i) => {
    const bond = model.bonds.find(({ a, b }) => a === i || b === i);
    return bond && (bond.a === i ? bond.b : bond.a);
  };
  const spot = (i) => {
    const mine = built.atoms[fit.index[i]];
    const radius = elementOf(model.atoms[i].type, mine).radius * unit;
    if (mine) return { x: mine.x - box.left, y: mine.y - box.top, r: radius };
    // Nicht gebaute Wasserstoffe kommen hinter ihrem Atom hervor.
    const host = built.atoms[fit.index[parent(i)]];
    return { x: host.x - box.left, y: host.y - box.top, r: radius * 0.6, hidden: true };
  };
  const atoms = model.atoms.map((_, i) => spot(i));
  const seen = atoms.filter((atom) => !atom.hidden);
  const middle = (key) => seen.reduce((sum, atom) => sum + atom[key], 0) / seen.length;
  // Einzelne Atome geben keinen Maßstab her; dann gilt der des Rasters.
  return { atoms, unit, start: fit.start, scale: (fit.scale || 110 * unit) / MODEL_SCALE, x: middle("x"), y: middle("y") };
}
