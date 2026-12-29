// ---------------------------------------------------------------------------
// Vom Flachen in den Raum. Findet zu jedem Atom des räumlichen Modells das
// gebaute Atom und die Drehung, in der beide sich am ähnlichsten sehen. So
// klappt das Molekül auf, statt dass die Atome durcheinanderfliegen.
//
// Drehungen sind Quaternionen [w, x, y, z]: Sie lassen sich ohne Umwege
// zwischen zwei Lagen überblenden.
// ---------------------------------------------------------------------------
import { elementOf } from "./elements";

const symbolOf = (atom) => elementOf(atom.type, atom).symbol;
const isHydrogen = (atom) => atom.type === "hydrogen";

// --- Drehungen -------------------------------------------------------------
export const turn = ([x, y, z], angle) => {
  const l = Math.hypot(x, y, z) || 1;
  const s = Math.sin(angle / 2) / l;
  return [Math.cos(angle / 2), x * s, y * s, z * s];
};

export const combine = ([a, b, c, d], [e, f, g, h]) => [
  a * e - b * f - c * g - d * h,
  a * f + b * e + c * h - d * g,
  a * g - b * h + c * e + d * f,
  a * h + b * g - c * f + d * e,
];

const normal = (q) => {
  const l = Math.hypot(...q) || 1;
  return q.map((v) => v / l);
};

/** Kürzester Weg zwischen zwei Lagen, t von 0 bis 1. */
export function blend(from, to, t) {
  let dot = from.reduce((sum, v, i) => sum + v * to[i], 0);
  const goal = dot < 0 ? to.map((v) => -v) : to;
  dot = Math.min(1, Math.abs(dot));
  const angle = Math.acos(dot);
  if (angle < 1e-4) return normal(from.map((v, i) => v + (goal[i] - v) * t));
  const [p, q] = [Math.sin((1 - t) * angle) / Math.sin(angle), Math.sin(t * angle) / Math.sin(angle)];
  return from.map((v, i) => v * p + goal[i] * q);
}

/** Als 3×3-Matrix, wie project() sie erwartet. */
export const toMatrix = ([w, x, y, z]) => [
  1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
  2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
  2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y),
];

export function fromMatrix(m) {
  const trace = m[0] + m[4] + m[8];
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    return normal([s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s]);
  }
  if (m[0] > m[4] && m[0] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]);
    return normal([(m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s]);
  }
  if (m[4] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]);
    return normal([(m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s]);
  }
  const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]);
  return normal([(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4]);
}

// --- Zuordnung -------------------------------------------------------------
function neighbours({ atoms, bonds }) {
  const near = atoms.map(() => new Map());
  bonds.forEach(({ a, b, order = 1 }) => {
    near[a].set(b, order);
    near[b].set(a, order);
  });
  return near;
}

/** Reihenfolge, in der jedes Atom an ein schon genanntes grenzt; begonnen wird in der Mitte. */
function outward(near, wanted) {
  const list = wanted.length ? [wanted.reduce((best, i) => (near[i].size > near[best].size ? i : best))] : [];
  const seen = new Set(list);
  for (let k = 0; k < list.length; k++) {
    for (const next of near[list[k]].keys()) {
      if (seen.has(next) || !wanted.includes(next)) continue;
      seen.add(next);
      list.push(next);
    }
  }
  return list;
}

/** Zuordnungen Modell-Atom → gebautes Atom; −1, wo ein Wasserstoff nicht gebaut wurde. */
function matchings(model, built, limit = 60) {
  const [near, mine] = [neighbours(model), neighbours(built)];
  const bare = !built.atoms.some(isHydrogen);
  const wanted = model.atoms.map((_, i) => i).filter((i) => !bare || !isHydrogen(model.atoms[i]));
  const order = outward(near, wanted);
  if (order.length !== built.atoms.length) return [];

  const found = [];
  const map = Array(model.atoms.length).fill(-1);
  const used = new Set();
  let steps = 0;
  const place = (k) => {
    if (k === order.length) return found.push([...map]);
    const i = order[k];
    for (let j = 0; j < built.atoms.length && found.length < limit && steps < 20000; j++) {
      steps++;
      if (used.has(j) || symbolOf(model.atoms[i]) !== symbolOf(built.atoms[j])) continue;
      if ([...near[i]].some(([n, bond]) => map[n] >= 0 && mine[map[n]].get(j) !== bond)) continue;
      map[i] = j;
      used.add(j);
      place(k + 1);
      used.delete(j);
      map[i] = -1;
    }
    return undefined;
  };
  place(0);
  return found;
}

/**
 * Drehung, die p am besten auf q legt (Horn 1987): der größte Eigenvektor einer
 * 4×4-Matrix, hier mit der Potenzmethode.
 */
function align(p, q) {
  const s = Array.from({ length: 3 }, (_, a) => [0, 1, 2].map((b) => p.reduce((sum, point, i) => sum + point[a] * q[i][b], 0)));
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = s;
  const n = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, yy - xx - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, zz - xx - yy],
  ];
  const shift = 2 * Math.hypot(...s.flat()) + 1e-9;
  let v = [1, 0.13, 0.29, 0.41];
  for (let k = 0; k < 90; k++) v = normal(n.map((row, i) => row.reduce((sum, value, j) => sum + value * v[j], shift * v[i])));
  return { q: v, fit: n.reduce((sum, row, i) => sum + v[i] * row.reduce((part, value, j) => part + value * v[j], 0), 0) };
}

const centred = (points) => {
  const mid = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  return points.map((p) => p.map((v, k) => v - mid[k]));
};

/**
 * @param model  räumliches Modell, atoms[i].p = [x, y, z], y nach oben
 * @param built  gebautes Molekül, atoms[j] = { type, x, y }, y nach unten
 * @returns null, wenn beide nicht zusammenpassen, sonst
 *   index  gebautes Atom je Modell-Atom, −1 für nicht gebaute Wasserstoffe
 *   start  Lage des Modells, die der flachen am nächsten kommt
 *   scale  Bildschirmpixel je Ångström in dieser Lage
 */
export function unfold(model, built) {
  if (!built?.atoms?.length) return null;
  const candidates = matchings(model, built);
  if (!candidates.length) return null;

  const judge = (index) => {
    const pairs = index.flatMap((j, i) => (j < 0 ? [] : [[model.atoms[i].p, [built.atoms[j].x, -built.atoms[j].y, 0]]]));
    const [p, q] = [centred(pairs.map(([a]) => a)), centred(pairs.map(([, b]) => b))];
    return { index, p, ...align(p, q) };
  };
  let best = candidates.map(judge).reduce((a, b) => (b.fit > a.fit ? b : a));

  // Die Wasserstoffe an einem Atom sind austauschbar: tauschen, solange es besser passt.
  const near = neighbours(model);
  const pairs = near.flatMap((list) => {
    const own = [...list.keys()].filter((i) => isHydrogen(model.atoms[i]) && best.index[i] >= 0);
    return own.flatMap((a, k) => own.slice(k + 1).map((b) => [a, b]));
  });
  for (let round = 0; round < 3; round++) {
    let better = false;
    for (const [a, b] of pairs) {
      const index = [...best.index];
      [index[a], index[b]] = [index[b], index[a]];
      const next = judge(index);
      if (next.fit <= best.fit + 1e-6) continue;
      best = next;
      better = true;
    }
    if (!better) break;
  }

  const m = toMatrix(best.q);
  const spread = best.p.reduce((sum, [x, y, z]) => sum + (m[0] * x + m[1] * y + m[2] * z) ** 2 + (m[3] * x + m[4] * y + m[5] * z) ** 2, 0);
  return { index: best.index, start: best.q, scale: spread > 1e-6 ? best.fit / spread : 0 };
}

/** Bindungen bis zur Mitte, damit sich das Molekül von innen nach außen öffnet. */
export function ringsOf({ atoms, bonds }) {
  const near = neighbours({ atoms, bonds });
  const distances = (start) => {
    const rings = Array(atoms.length).fill(Infinity);
    rings[start] = 0;
    const queue = [start];
    while (queue.length) {
      const i = queue.shift();
      near[i].forEach((_, next) => {
        if (rings[next] < Infinity) return;
        rings[next] = rings[i] + 1;
        queue.push(next);
      });
    }
    return rings.map((ring) => (ring === Infinity ? 0 : ring));
  };
  const all = atoms.map((_, i) => distances(i));
  return all.reduce((best, rings) => (Math.max(...rings) < Math.max(...best) ? rings : best));
}
