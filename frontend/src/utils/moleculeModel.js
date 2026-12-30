// ---------------------------------------------------------------------------
// Molekül-Modell: macht aus einer Aufgabe (SMILES) ein räumliches
// Kugel-Stab-Modell, das ohne 3D-Bibliothek gezeichnet werden kann.
//
//   1. Graph       SMILES → Atome und Bindungen, Wasserstoffe aus der Valenz
//   2. Geometrie   ideale Bindungslängen und -winkel, dann Relaxation
//   3. Pose        Blickrichtung, in der sich möglichst wenig verdeckt
//   4. Projektion  Kugeln und Stäbe, nach Tiefe sortiert
//
// Alles ist deterministisch: dieselbe Lektion sieht immer gleich aus.
// ---------------------------------------------------------------------------
import { parseSmiles } from "./smilesUtils";
import { ELEMENTS, valenceOf } from "./elements";

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

// ---------------------------------------------------------------------------
// 1. Graph
// ---------------------------------------------------------------------------

/**
 * Ergänzt fehlende Wasserstoffe, bis jede Valenz abgesättigt ist.
 */
export function fillHydrogens(atoms, bonds) {
  const outAtoms = atoms.map((atom) => ({ type: atom.type }));
  const outBonds = bonds.map(({ a, b, order = 1 }) => ({ a, b, order }));
  atoms.forEach((atom, i) => {
    if (atom.type === "hydrogen") return;
    const used = bonds.reduce(
      (sum, bond) => (bond.a === i || bond.b === i ? sum + (bond.order ?? 1) : sum),
      0
    );
    for (let k = used; k < valenceOf(atom.type, used); k++) {
      outBonds.push({ a: i, b: outAtoms.length, order: 1 });
      outAtoms.push({ type: "hydrogen" });
    }
  });
  return { atoms: outAtoms, bonds: outBonds };
}

/**
 * Liest das Zielmolekül einer Lektion. Liefert null, wenn die Lektion keins hat
 * (Quiz, Tutorial) oder die SMILES nicht lesbar ist.
 */
export function moleculeFromChallenge(challenge) {
  if (!challenge?.target_smiles) return null;
  try {
    const { atoms, bonds } = parseSmiles(challenge.target_smiles);
    if (atoms.length === 0) return null;
    return fillHydrogens(atoms, bonds);
  } catch {
    return null;
  }
}

/**
 * Summenformel in Hill-Reihenfolge (C, H, dann alphabetisch), z. B. "CH₄O".
 */
export function sumFormula(atoms) {
  const counts = new Map();
  atoms.forEach(({ type }) => {
    const symbol = ELEMENTS[type]?.symbol ?? "?";
    counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
  });
  const rank = (s) => (counts.has("C") ? (s === "C" ? 0 : s === "H" ? 1 : 2) : 2);
  return [...counts.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([symbol, n]) => symbol + (n > 1 ? toSubscript(n) : ""))
    .join("");
}

export function toSubscript(n) {
  return String(n).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d]);
}

// ---------------------------------------------------------------------------
// 2. Geometrie
// ---------------------------------------------------------------------------
const bondLength = (a, b, order) =>
  a === "hydrogen" || b === "hydrogen" ? 1.08 : order === 3 ? 1.24 : order === 2 ? 1.38 : 1.54;

const DEG = Math.PI / 180;

/**
 * Winkel um Schwefel und Phosphor nach VSEPR. Beide tragen mehr als vier
 * Bindungen und haben, anders als Kohlenstoff, oft noch ein freies Elektronenpaar.
 * Liefert (i, j) → Winkel zwischen dem i-ten und j-ten Nachbarn, sonst null.
 */
function hypervalent(type, partners) {
  if (type !== "sulfur" && type !== "phosphorus") return null;
  const n = partners.length;
  const used = partners.reduce((sum, { order }) => sum + order, 0);
  const lonePair = used < (type === "sulfur" ? 6 : 5);
  const onlyHydrogen = partners.every((partner) => partner.type === "hydrogen");

  if (n > 4 || (n === 4 && lonePair)) {
    // Fluor und andere Einfachbindungen stehen oben und unten, Doppelbindungen in der Ebene.
    const rank = ({ type: other, order }) => (order > 1 ? 2 : other === "fluorine" ? 0 : 1);
    const seats = partners.map((_, i) => i).sort((i, j) => rank(partners[i]) - rank(partners[j]) || i - j);
    const seat = partners.map((_, i) => seats.indexOf(i));
    if (n > 5) return (i, j) => (seat[i] >> 1 === seat[j] >> 1 ? 180 : 90) * DEG; // Oktaeder
    return (i, j) => {
      const poles = (seat[i] < 2) + (seat[j] < 2);
      return (poles === 2 ? 180 : poles ? 90 : n === 4 ? 102 : 120) * DEG; // trigonale Bipyramide, SF₄ als Wippe
    };
  }
  let angle = 109.47;
  if (n === 3) angle = !lonePair ? 120 : onlyHydrogen ? 93.5 : type === "sulfur" ? 106 : 100;
  if (n === 2) angle = partners.every(({ order }) => order > 1) ? 119 : onlyHydrogen ? 92 : type === "sulfur" && used === 2 ? 100 : 109.47;
  return () => angle * DEG;
}

function idealAngle(type, orders) {
  if (orders.includes(3) || orders.filter((o) => o === 2).length > 1) return Math.PI;
  if (orders.includes(2)) return (120 * Math.PI) / 180;
  if (type === "oxygen") return (104.5 * Math.PI) / 180;
  if (type === "nitrogen") return (107 * Math.PI) / 180;
  return (109.47 * Math.PI) / 180;
}

const thirdSide = (p, q, angle) => Math.sqrt(p * p + q * q - 2 * p * q * Math.cos(angle));

/**
 * Auf welcher Seite der Doppelbindung a=b ein Nachbar sitzt: 0 oder 1, je Nachbar.
 * Gezeichnete Atome geben sie vor, ergänzte Wasserstoffe nehmen die freie Seite.
 */
function sidesOf(a, b, near, drawn) {
  const [p, q] = [drawn?.[a], drawn?.[b]];
  const side = near.map(({ to }) => {
    const r = drawn?.[to];
    if (!p || !q || !r) return null;
    const cross = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    // In einer Linie mit der Doppelbindung sagt die Zeichnung nichts.
    return Math.abs(cross) < 0.2 * Math.hypot(q.x - p.x, q.y - p.y) * Math.hypot(r.x - p.x, r.y - p.y) ? null : Number(cross > 0);
  });
  if (side.every((s) => s === null) || (near.length === 2 && side[0] === side[1])) return null;
  return side.map((s, i) => s ?? 1 - side[1 - i]);
}

/** Kürzester Weg von l nach r an der Bindung a=b vorbei; Infinity, wenn sie in keinem Ring liegt. */
function detour(l, r, a, b, neighbours) {
  const steps = new Map([[l, 0], [a, Infinity], [b, Infinity]]);
  const queue = [l];
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    if (i === r) return steps.get(i);
    neighbours[i].forEach(({ to }) => {
      if (steps.has(to)) return;
      steps.set(to, steps.get(i) + 1);
      queue.push(to);
    });
  }
  return Infinity;
}

/**
 * Berechnet Koordinaten für alle Atome (Positionsdynamik auf Abständen).
 * drawn: flache Orte { x, y } der ersten Atome; sie entscheiden über cis und trans.
 */
export function embed3d({ atoms, bonds }, drawn = null) {
  const n = atoms.length;
  const neighbours = Array.from({ length: n }, () => []);
  bonds.forEach(({ a, b, order = 1 }) => {
    neighbours[a].push({ to: b, order });
    neighbours[b].push({ to: a, order });
  });
  const len = (i, j, order) => bondLength(atoms[i].type, atoms[j].type, order);

  // Startpositionen: jedes Atom neben seinem Vorgänger, Richtungen gleichmäßig
  // auf der Kugel verteilt (Fibonacci-Gitter).
  const pos = Array.from({ length: n }, () => null);
  let placed = 0;
  for (let root = 0; root < n; root++) {
    if (pos[root]) continue;
    pos[root] = [root * 3, 0, 0];
    const queue = [root];
    while (queue.length) {
      const i = queue.shift();
      for (const { to, order } of neighbours[i]) {
        if (pos[to]) continue;
        placed++;
        const y = 1 - (2 * ((placed * 0.618) % 1) || 0.1);
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const t = GOLDEN * placed;
        const l = len(i, to, order);
        pos[to] = [
          pos[i][0] + Math.cos(t) * r * l,
          pos[i][1] + y * l,
          pos[i][2] + Math.sin(t) * r * l,
        ];
        queue.push(to);
      }
    }
  }

  // Topologische Abstände (bis 3 Bindungen reichen für die Regeln unten).
  const hops = Array.from({ length: n }, (_, i) => {
    const d = Array(n).fill(9);
    d[i] = 0;
    const queue = [i];
    while (queue.length) {
      const k = queue.shift();
      for (const { to } of neighbours[k]) {
        if (d[to] > d[k] + 1) {
          d[to] = d[k] + 1;
          queue.push(to);
        }
      }
    }
    return d;
  });

  const rules = []; // [i, j, Abstand, Gewicht]
  bonds.forEach(({ a, b, order = 1 }) => rules.push([a, b, len(a, b, order), 1]));
  for (let c = 0; c < n; c++) {
    const list = neighbours[c];
    const shaped = hypervalent(atoms[c].type, list.map(({ to, order }) => ({ type: atoms[to].type, order })));
    const usual = shaped ? 0 : idealAngle(atoms[c].type, list.map((x) => x.order));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const { to: p, order: op } = list[i];
        const { to: q, order: oq } = list[j];
        if (hops[p][q] === 1) continue; // Dreiring
        const angle = shaped ? shaped(i, j) : usual;
        rules.push([p, q, thirdSide(len(c, p, op), len(c, q, oq), angle), angle > 3 || (shaped && list.length > 4) ? 1 : 0.6]);
      }
    }
  }
  // Doppelbindungen sind flach: Substituenten bekommen cis- und trans-Abstände.
  const flat = new Set(); // Paare mit festem Abstand; sie weichen einander nicht aus
  bonds.forEach(({ a, b, order }) => {
    if (order !== 2) return;
    const left = neighbours[a].filter((x) => x.to !== b);
    const right = neighbours[b].filter((x) => x.to !== a);
    // S=O und P=O sind nicht flach, und an einem geraden Atom (C=C=C) gibt es keine Seiten.
    if (left.length > 2 || right.length > 2 || [...left, ...right].some((x) => x.order > 1)) return;
    // Im Ring liegen die Ringatome auf derselben Seite, sonst entscheidet die Zeichnung.
    // Ohne beides steht das Gerüst trans: Wasserstoffe kommen in der Liste zuletzt.
    const [ring] = left
      .flatMap((l, li) => right.map((r, ri) => [li, ri, detour(l.to, r.to, a, b, neighbours)]))
      .filter(([, , steps]) => steps < Infinity)
      .sort((u, v) => u[2] - v[2]);
    const drawnSides = !ring && [sidesOf(a, b, left, drawn), sidesOf(a, b, right, drawn)];
    const sameSide = (li, ri) => {
      if (ring) return (li === ring[0]) === (ri === ring[1]);
      if (drawnSides[0] && drawnSides[1]) return drawnSides[0][li] === drawnSides[1][ri];
      return li !== ri;
    };
    left.forEach((l, li) =>
      right.forEach((r, ri) => {
        if (hops[l.to][r.to] < 3) return;
        const d = len(a, b, 2);
        const p = len(a, l.to, l.order);
        const q = len(b, r.to, r.order);
        const dx = d + (p + q) / 2;
        const s = Math.sin(Math.PI / 3);
        const dy = sameSide(li, ri) ? (p - q) * s : (p + q) * s;
        rules.push([l.to, r.to, Math.hypot(dx, dy), 0.8]);
        flat.add(Math.min(l.to, r.to) * n + Math.max(l.to, r.to));
      })
    );
  });

  for (let step = 0; step < 420; step++) {
    const cool = 1 - step / 420;
    for (const [i, j, target, weight] of rules) push(pos[i], pos[j], target, weight * 0.5);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (hops[i][j] < 3 || flat.has(i * n + j)) continue;
        const small = atoms[i].type === "hydrogen" || atoms[j].type === "hydrogen";
        // Ketten strecken sich, nahe Wasserstoffe weichen einander aus.
        const across = hops[i][j] === 3 && neighbours[i].filter(({ to }) => hops[to][j] === 2).length > 1;
        // Im Sechsring liegen sich zwei Atome gegenüber: Der Sessel lässt ihnen 2,95 Å.
        const min = across ? 2.95 : hops[i][j] === 3 ? (small ? 2.5 : 3.9) : small ? 2.6 : 4.2;
        const [x, y, z] = delta(pos[i], pos[j]);
        if (x * x + y * y + z * z < min * min) push(pos[i], pos[j], min, 0.12 * cool);
      }
    }
  }

  const centre = [0, 1, 2].map((k) => pos.reduce((s, p) => s + p[k], 0) / n);
  return {
    atoms: atoms.map((atom, i) => ({
      type: atom.type,
      p: pos[i].map((v, k) => v - centre[k]),
    })),
    bonds: bonds.map(({ a, b, order = 1 }) => ({ a, b, order })),
  };
}

const delta = (p, q) => [q[0] - p[0], q[1] - p[1], q[2] - p[2]];

function push(p, q, target, weight) {
  const [x, y, z] = delta(p, q);
  const d = Math.sqrt(x * x + y * y + z * z) || 1e-6;
  const f = ((d - target) / d) * weight;
  p[0] += x * f;
  p[1] += y * f;
  p[2] += z * f;
  q[0] -= x * f;
  q[1] -= y * f;
  q[2] -= z * f;
}

// ---------------------------------------------------------------------------
// 3. Pose. Drehungen sind 3×3-Matrizen (zeilenweise, 9 Zahlen).
// ---------------------------------------------------------------------------
export const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function rotation(ax, ay, az = 0) {
  const [cx, sx, cy, sy, cz, sz] = [ax, ay, az].flatMap((a) => [Math.cos(a), Math.sin(a)]);
  return multiply(
    [cz, -sz, 0, sz, cz, 0, 0, 0, 1],
    multiply([cy, 0, sy, 0, 1, 0, -sy, 0, cy], [1, 0, 0, 0, cx, -sx, 0, sx, cx])
  );
}

export function multiply(a, b) {
  const out = Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6];
    }
  }
  return out;
}

const apply = (m, [x, y, z]) => [
  m[0] * x + m[1] * y + m[2] * z,
  m[3] * x + m[4] * y + m[5] * z,
  m[6] * x + m[7] * y + m[8] * z,
];

/**
 * Sucht die Blickrichtung, in der die Atome am weitesten auseinanderliegen,
 * und kippt sie ein wenig, damit das Modell räumlich wirkt.
 */
export function bestPose(model, tilt = [0.34, -0.3]) {
  const { atoms } = model;
  let best = IDENTITY;
  let bestScore = -Infinity;
  for (let k = 0; k < 480; k++) {
    const y = 1 - (2 * (k + 0.5)) / 480;
    const m = rotation(Math.acos(y), GOLDEN * k, (k * 0.7548) % TAU);
    const pts = atoms.map((atom) => apply(m, atom.p));
    let nearest = Infinity;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const gap =
          Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) -
          (radiusOf(atoms[i].type) + radiusOf(atoms[j].type)) * 0.9;
        if (gap < nearest) nearest = gap;
      }
    }
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    const score = Math.min(nearest, 0.35) + (w - h) * 0.07;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return multiply(rotation(tilt[0], tilt[1]), best);
}

// ---------------------------------------------------------------------------
// 4. Projektion
// ---------------------------------------------------------------------------
export const radiusOf = (type) => ELEMENTS[type]?.ball ?? 0.44;

/**
 * Projiziert das Modell. Liefert Kugeln und Stäbe von hinten nach vorn, in
 * Einheiten der Zeichenfläche (scale = Pixel pro Ångström).
 */
export function project(model, matrix = IDENTITY, { scale = 60, distance = 11 } = {}) {
  const pts = model.atoms.map((atom) => apply(matrix, atom.p));
  const toScreen = ([x, y, z]) => {
    const f = distance / (distance - z);
    return { x: x * f * scale, y: -y * f * scale, z, f };
  };
  const flat = pts.map(toScreen);
  const items = model.atoms.map((atom, i) => ({
    kind: "ball",
    key: `a${i}`,
    type: atom.type,
    index: i,
    x: flat[i].x,
    y: flat[i].y,
    z: flat[i].z,
    r: radiusOf(atom.type) * flat[i].f * scale,
  }));
  model.bonds.forEach(({ a, b, order }, k) => {
    // Stäbe beginnen an der Kugeloberfläche, sonst laufen sie bis in die Mitte.
    const [dx3, dy3, dz3] = delta(pts[a], pts[b]);
    const l3 = Math.hypot(dx3, dy3, dz3) || 1e-6;
    const inset = (type) => (radiusOf(type) * 0.88) / l3;
    const [sa, sb] = [inset(model.atoms[a].type), inset(model.atoms[b].type)];
    const p = toScreen(pts[a].map((v, i) => v + [dx3, dy3, dz3][i] * sa));
    const q = toScreen(pts[b].map((v, i) => v - [dx3, dy3, dz3][i] * sb));
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const l = Math.hypot(dx, dy) || 1e-6;
    const width = 0.17 * scale * ((p.f + q.f) / 2);
    // Mehrfachbindungen sind im Modell gebogene Verbinder, die sich nach außen wölben.
    const bows = order === 1 ? [0] : order === 2 ? [-1, 1] : [-1, 0, 1];
    bows.forEach((bow, s) => {
      const offset = bow * 0.3 * scale;
      items.push({
        kind: "stick",
        key: `b${k}-${s}`,
        order,
        z: (p.z + q.z) / 2 - 0.02 + bow * 0.001,
        x1: p.x - (dy / l) * offset * 0.45,
        y1: p.y + (dx / l) * offset * 0.45,
        x2: q.x - (dy / l) * offset * 0.45,
        y2: q.y + (dx / l) * offset * 0.45,
        cx: (p.x + q.x) / 2 - (dy / l) * offset * 1.35,
        cy: (p.y + q.y) / 2 + (dx / l) * offset * 1.35,
        width,
      });
    });
  });
  return items.sort((u, v) => u.z - v.z);
}

export function boundsOf(items, margin = 0) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const it of items) {
    if (it.kind !== "ball") continue;
    x0 = Math.min(x0, it.x - it.r - margin);
    y0 = Math.min(y0, it.y - it.r - margin);
    x1 = Math.max(x1, it.x + it.r + margin);
    y1 = Math.max(y1, it.y + it.r + margin);
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

// ---------------------------------------------------------------------------
// 5. Aussparung: der Umriss, den ein Schaumstoffschneider fräsen würde.
//    Kugeln und Stäbe werden als Abstandsfeld weich vereinigt (runde Kehlen
//    statt Schlitze) und die Randlinie mit Marching Squares abgetastet.
// ---------------------------------------------------------------------------
const f1 = (v) => Math.round(v * 10) / 10;

function segmentDistance(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
}

const smoothMin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

// Kanten, die eine Zelle schneidet: 0 oben, 1 rechts, 2 unten, 3 links.
const CELL_EDGES = [
  [], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], [[3, 0], [1, 2]], [[0, 2]], [[3, 2]],
  [[2, 3]], [[2, 0]], [[0, 1], [2, 3]], [[2, 1]], [[1, 3]], [[1, 0]], [[0, 3]], [],
];

export function outlineOf(items, { margin = 10, fillet = 26, step = 4 } = {}) {
  const box = boundsOf(items, margin + step * 2);
  const nx = Math.ceil(box.width / step) + 1;
  const ny = Math.ceil(box.height / step) + 1;
  const field = new Float32Array(nx * ny);
  const balls = items.filter((it) => it.kind === "ball");
  const sticks = items.filter((it) => it.kind === "stick" && !(it.order > 1 && it.key.endsWith("-1")));
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = box.x + i * step;
      const y = box.y + j * step;
      let d = 1e6;
      for (const s of sticks) {
        const half = s.width * (s.order > 1 ? 2 : 0.5);
        d = smoothMin(d, segmentDistance(x, y, s.x1, s.y1, s.x2, s.y2) - half, fillet);
      }
      for (const b of balls) d = smoothMin(d, Math.hypot(x - b.x, y - b.y) - b.r, fillet);
      field[j * nx + i] = d - margin;
    }
  }

  // Schnittpunkte auf Gitterkanten, verkettet zu geschlossenen Linien.
  const links = new Map();
  const points = new Map();
  const edgeId = (i, j, e) =>
    e === 0 ? `h${i},${j}` : e === 2 ? `h${i},${j + 1}` : e === 3 ? `v${i},${j}` : `v${i + 1},${j}`;
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const v = [field[j * nx + i], field[j * nx + i + 1], field[(j + 1) * nx + i + 1], field[(j + 1) * nx + i]];
      const code = (v[0] < 0) | ((v[1] < 0) << 1) | ((v[2] < 0) << 2) | ((v[3] < 0) << 3);
      for (const pair of CELL_EDGES[code]) {
        const ids = pair.map((e) => {
          const id = edgeId(i, j, e);
          if (!points.has(id)) {
            const [p, q, x, y, dx, dy] =
              e === 0 ? [v[0], v[1], i, j, 1, 0]
              : e === 1 ? [v[1], v[2], i + 1, j, 0, 1]
              : e === 2 ? [v[3], v[2], i, j + 1, 1, 0]
              : [v[0], v[3], i, j, 0, 1];
            const t = p / (p - q);
            points.set(id, [box.x + (x + dx * t) * step, box.y + (y + dy * t) * step]);
          }
          return id;
        });
        ids.forEach((id, k) => {
          if (!links.has(id)) links.set(id, []);
          links.get(id).push(ids[1 - k]);
        });
      }
    }
  }
  const seen = new Set();
  const loops = [];
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let at = start;
    while (at && !seen.has(at)) {
      seen.add(at);
      loop.push(points.get(at));
      at = links.get(at).find((next) => !seen.has(next));
    }
    if (loop.length > 6) loops.push(loop);
  }
  const mid = (p, q) => `${f1((p[0] + q[0]) / 2)} ${f1((p[1] + q[1]) / 2)}`;
  const d = loops
    .map((loop) => {
      const pts = loop.filter((_, i) => i % 2 === 0);
      const n = pts.length;
      const curves = pts.map((p, i) => `Q${f1(p[0])} ${f1(p[1])} ${mid(p, pts[(i + 1) % n])}`);
      return `M${mid(pts[n - 1], pts[0])}${curves.join("")}Z`;
    })
    .join("");
  return { d, box: boundsOf(items, margin) };
}

// Modelle sind teuer genug, um sie nur einmal pro SMILES zu berechnen.
const cache = new Map();
export const MODEL_SCALE = 100; // Zeichnungseinheiten pro Ångström

/** Fertiges Modell samt Ruhepose für eine Lektion, oder null. */
export function modelForChallenge(challenge) {
  const key = challenge?.target_smiles;
  if (!key) return null;
  if (!cache.has(key)) {
    const graph = moleculeFromChallenge(challenge);
    cache.set(key, graph && finish(graph));
  }
  return cache.get(key);
}

function finish(graph, drawn) {
  const model = embed3d(graph, drawn);
  const pose = bestPose(model);
  const items = project(model, pose, { scale: MODEL_SCALE });
  return { ...model, pose, items, outline: outlineOf(items), formula: sumFormula(graph.atoms) };
}

/** Modell zu einem frei gebauten Molekül { atoms: [{ type, x, y }], bonds: [{ a, b, order }] }. */
export const modelFromBoard = (built) => finish(fillHydrogens(built.atoms, built.bonds), built.atoms);
