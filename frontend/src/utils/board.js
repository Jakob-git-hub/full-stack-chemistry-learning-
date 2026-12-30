// ---------------------------------------------------------------------------
// Arbeitsfläche des Baukastens: Zustand und Regeln, ohne Oberfläche.
//
// Atome liegen auf einem 40er-Raster. Verbundene Atome sitzen auf einem von
// acht Plätzen umeinander. Wer ein Atom nah genug an ein anderes legt, steckt
// es an; wer ein Atom am Rand des Moleküls weit wegzieht, zieht es ab.
// ---------------------------------------------------------------------------
import { elementOf, maxValenceOf, valenceOf } from "./elements";

export const GRID = 40;
export const WORLD = { width: 700, height: 500 };

const SLOTS = [
  [120, 0], [0, -120], [-120, 0], [0, 120],
  [80, -80], [-80, -80], [-80, 80], [80, 80],
];
const CLEAR = 72; // so nah dürfen sich zwei Kugelmitten kommen
const REACH = 165; // bis hier rastet ein losgelassenes Atom ein
const PULL = 230; // ab hier reißt ein Randatom ab
const HISTORY = 60;

export const snap = (value) => Math.round(value / GRID) * GRID;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const orderOf = (bond) => bond.order ?? 1;

/** Mitte der Fläche: der Rasterplatz, auf den das erste Atom fällt. */
export const CENTER = { x: snap(WORLD.width / 2), y: snap(WORLD.height / 2) };

/** Sichtbarer Ausschnitt: immer um dieselbe Mitte, egal wie groß die Fläche ist. */
export const viewOf = ({ width, height }) => ({ x: CENTER.x - width / 2, y: CENTER.y - height / 2, width, height });

/** Rasterplätze, auf denen eine Kugel ganz sichtbar bleibt. */
export function boundsOfView({ x, y, width, height }) {
  const rim = 34;
  return {
    left: Math.ceil((x + rim) / GRID) * GRID,
    right: Math.floor((x + width - rim) / GRID) * GRID,
    top: Math.ceil((y + rim) / GRID) * GRID,
    bottom: Math.floor((y + height - rim) / GRID) * GRID,
  };
}

const inside = (p, b) => p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;
export const clampTo = (p, b) => ({
  x: Math.min(b.right, Math.max(b.left, p.x)),
  y: Math.min(b.bottom, Math.max(b.top, p.y)),
});

// ---------------------------------------------------------------------------
// Bindungen und Bindungsstellen
// ---------------------------------------------------------------------------
export const neighboursOf = (id, bonds) =>
  bonds
    .filter((bond) => bond.atom1 === id || bond.atom2 === id)
    .map((bond) => ({ id: bond.atom1 === id ? bond.atom2 : bond.atom1, order: orderOf(bond) }));

export const usedSites = (id, bonds) => neighboursOf(id, bonds).reduce((sum, { order }) => sum + order, 0);

/** Wie viele Bindungen das Atom noch aufnehmen kann. */
export const freeSites = (atom, bonds) => maxValenceOf(atom.type) - usedSites(atom.id, bonds);

/** Wie viele Löcher noch sichtbar offen sind. */
export function openSites(atom, bonds) {
  const used = usedSites(atom.id, bonds);
  return Math.max(0, valenceOf(atom.type, used) - used);
}

export const bondBetween = (id1, id2, bonds) =>
  bonds.find(
    (bond) => (bond.atom1 === id1 && bond.atom2 === id2) || (bond.atom1 === id2 && bond.atom2 === id1)
  );

export const bondKey = (bond) => `${bond.atom1}|${bond.atom2}`;

/**
 * Winkel (Bogenmaß) der offenen Löcher. Zuerst zeigen sie auf mögliche Partner
 * (facing), der Rest bleibt möglichst weit weg von allem, was schon steckt.
 */
export function holeAngles(atom, atoms, bonds, facing = []) {
  const byId = new Map(atoms.map((item) => [item.id, item]));
  const taken = neighboursOf(atom.id, bonds)
    .map(({ id }) => byId.get(id))
    .filter(Boolean)
    .map((other) => Math.atan2(other.y - atom.y, other.x - atom.x));
  const open = openSites(atom, bonds);
  const angles = facing.slice(0, open).map((other) => Math.atan2(other.y - atom.y, other.x - atom.x));
  for (let k = open - angles.length; k > 0; k--) {
    let best = 0;
    let bestGap = -1;
    SLOTS.forEach(([dx, dy], i) => {
      const angle = Math.atan2(dy, dx);
      const gap = Math.min(
        Math.PI,
        ...[...taken, ...angles].map((other) => {
          const turn = Math.abs(angle - other) % (Math.PI * 2);
          return Math.min(turn, Math.PI * 2 - turn);
        })
      );
      const score = gap - (i > 3 ? 0.85 : 0) - i * 0.001; // gerade Plätze zuerst
      if (score > bestGap) {
        bestGap = score;
        best = angle;
      }
    });
    angles.push(best);
  }
  return angles;
}

/** Alle Atome, die mit diesem zusammenhängen (es selbst eingeschlossen). */
export function fragmentOf(id, bonds) {
  const seen = new Set([id]);
  const stack = [id];
  while (stack.length) {
    for (const { id: next } of neighboursOf(stack.pop(), bonds)) {
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(next);
    }
  }
  return seen;
}

/** Nebeneinanderliegende Atome, die sich verbinden ließen. Mindestens eins ist kein Wasserstoff. */
export function possibleBonds({ atoms, bonds }) {
  const pairs = [];
  atoms.forEach((a, i) => {
    atoms.slice(i + 1).forEach((b) => {
      if (a.type === "hydrogen" && b.type === "hydrogen") return;
      if (distance(a, b) > 126 || bondBetween(a.id, b.id, bonds)) return;
      if (freeSites(a, bonds) < 1 || freeSites(b, bonds) < 1) return;
      pairs.push({ atom1: a.id, atom2: b.id });
    });
  });
  return pairs;
}

/** Steckt alles zusammen und ist jedes Loch besetzt? Sagt nichts darüber, ob es stimmt. */
export function isClosed({ atoms, bonds }) {
  return (
    bonds.length > 0 &&
    fragmentOf(atoms[0].id, bonds).size === atoms.length &&
    atoms.every((atom) => openSites(atom, bonds) === 0)
  );
}

// ---------------------------------------------------------------------------
// Plätze finden
// ---------------------------------------------------------------------------
const clear = (p, others, gap = CLEAR) => others.every((other) => distance(p, other) >= gap);

/** Nächster freier Rasterplatz um einen Punkt. */
function freeSpot(near, others, bounds) {
  let best = null;
  for (const gap of [100, CLEAR, 40]) {
    for (let x = bounds.left; x <= bounds.right; x += GRID) {
      for (let y = bounds.top; y <= bounds.bottom; y += GRID) {
        const p = { x, y };
        if (!clear(p, others, gap)) continue;
        if (!best || distance(p, near) < distance(best, near)) best = p;
      }
    }
    if (best) return best;
  }
  return clampTo({ x: snap(near.x), y: snap(near.y) }, bounds);
}

/** Freie Plätze um ein Atom, der nächste zuerst. */
const slotsAround = (atom, others, bounds) =>
  SLOTS.map(([dx, dy]) => ({ x: atom.x + dx, y: atom.y + dy })).filter(
    (p) => inside(p, bounds) && clear(p, others)
  );

/**
 * Wohin ein angetipptes neues Atom fällt: neben das gewählte schwere Atom, und
 * wenn dort schon genug liegt, neben das letzte, das noch Platz hat.
 */
function spotForNew(state, bounds, anchorId) {
  const { atoms, bonds } = state;
  if (atoms.length === 0) return clampTo(CENTER, bounds);
  const waiting = possibleBonds(state);
  const room = (atom) =>
    openSites(atom, bonds) - waiting.filter((pair) => pair.atom1 === atom.id || pair.atom2 === atom.id).length;
  const heavy = atoms.filter((atom) => atom.type !== "hydrogen").reverse();
  const chosen = heavy.find((atom) => atom.id === anchorId);
  const anchor = [chosen, ...heavy].find((atom) => atom && room(atom) > 0) ?? chosen ?? heavy[0] ?? atoms[atoms.length - 1];
  // Gerade Plätze vor schrägen, und unter ihnen der, der das Molekül in der Mitte hält.
  const slanted = (p) => p.x !== anchor.x && p.y !== anchor.y;
  const [best] = slotsAround(anchor, atoms, bounds).sort(
    (a, b) => slanted(a) - slanted(b) || Math.round(distance(a, CENTER) - distance(b, CENTER))
  );
  return best ?? freeSpot(anchor, atoms, bounds);
}

/** Das Atom, an das ein Punkt einrasten würde. */
export function partnerFor(point, mover, state, moving = new Set()) {
  if (mover.free < 1) return null;
  let best = null;
  for (const atom of state.atoms) {
    if (moving.has(atom.id) || freeSites(atom, state.bonds) < 1) continue;
    if (atom.type === "hydrogen" && mover.type === "hydrogen") continue;
    const d = distance(point, atom);
    if (d <= REACH && (!best || d < best.d)) best = { atom, d };
  }
  return best?.atom ?? null;
}

const nearestSlot = (point, atom, others, bounds) =>
  slotsAround(atom, others, bounds).sort((a, b) => distance(a, point) - distance(b, point))[0] ?? null;

/**
 * Wohin ein neues Atom kommt, das hier losgelassen (point) oder nur angetippt wird.
 * snap: Das angetippte Atom steckt sich gleich an seinen Nachbarn an.
 */
export function planAdd(state, element, point, bounds, anchorId, snap = false) {
  const mover = { type: element.type, free: maxValenceOf(element.type) };
  if (!point) {
    const place = spotForNew(state, bounds, anchorId);
    return { place, partner: snap ? partnerFor(place, mover, state) : null };
  }
  const partner = partnerFor(point, mover, state);
  const slot = partner && nearestSlot(point, partner, state.atoms, bounds);
  return slot
    ? { place: slot, partner }
    : { place: freeSpot(clampTo(point, bounds), state.atoms, bounds), partner: null };
}

// ---------------------------------------------------------------------------
// Ziehen
// ---------------------------------------------------------------------------

/** Was in der Hand liegt, wenn man dieses Atom greift: ein Randatom allein, sonst das Bruchstück. */
export const grabbed = (id, bonds) =>
  neighboursOf(id, bonds).length === 1 ? new Set([id]) : fragmentOf(id, bonds);

/**
 * Was passiert, wenn ein Atom hier losgelassen wird?
 *
 * Ein Randatom (eine einzige Bindung) bewegt sich allein: nah am Partner sucht
 * es sich dort einen neuen Platz, weit weg löst es sich. Alles andere bewegt
 * sein ganzes Bruchstück mit, wie ein echtes Modell in der Hand.
 */
export function planDrop(state, id, point, bounds) {
  const { atoms, bonds } = state;
  const atom = atoms.find((item) => item.id === id);
  if (!atom) return null;
  const links = neighboursOf(id, bonds);
  const terminal = links.length === 1;
  const holder = terminal ? atoms.find((item) => item.id === links[0].id) : null;
  const pulled = terminal && distance(point, holder) > PULL;
  const kept = pulled ? bonds.filter((bond) => bond.atom1 !== id && bond.atom2 !== id) : bonds;

  if (terminal && !pulled) {
    const others = atoms.filter((item) => item.id !== id);
    const slot = nearestSlot(point, holder, others, bounds) ?? { x: atom.x, y: atom.y };
    return { moves: { [id]: slot }, bonds, partner: holder, pulled: false };
  }

  const moving = terminal ? new Set([id]) : fragmentOf(id, bonds);
  const others = atoms.filter((item) => !moving.has(item.id));
  const partner = partnerFor(point, { type: atom.type, free: freeSites(atom, kept) }, { atoms, bonds: kept }, moving);
  const slot = partner && nearestSlot(point, partner, others, bounds);
  const seat = slot ?? clampTo({ x: snap(point.x), y: snap(point.y) }, bounds);

  // Das Bruchstück notfalls in Vierteldrehungen wenden, bis es überall Platz hat.
  const rest = atoms.filter((item) => moving.has(item.id) && item.id !== id);
  const turns = [
    ([x, y]) => [x, y], ([x, y]) => [-y, x], ([x, y]) => [-x, -y], ([x, y]) => [y, -x],
    ([x, y]) => [-x, y], ([x, y]) => [x, -y], ([x, y]) => [y, x], ([x, y]) => [-y, -x],
  ];
  const layout = (origin, turn) =>
    rest.map((item) => {
      const [dx, dy] = turn([item.x - atom.x, item.y - atom.y]);
      return { id: item.id, x: origin.x + dx, y: origin.y + dy };
    });
  const fits = (origin, turn) =>
    clear(origin, others) && layout(origin, turn).every((p) => inside(p, bounds) && clear(p, others));

  let origin = seat;
  let turn = turns.find((candidate) => fits(seat, candidate));
  if (!turn && !slot) {
    // Ohne Partner darf das Ganze ausweichen, statt sich zu überlagern.
    let best = null;
    for (let x = bounds.left; x <= bounds.right; x += GRID) {
      for (let y = bounds.top; y <= bounds.bottom; y += GRID) {
        const p = { x, y };
        if (fits(p, turns[0]) && (!best || distance(p, seat) < distance(best, seat))) best = p;
      }
    }
    origin = best ?? { x: atom.x, y: atom.y };
  }
  turn ??= turns[0];
  const moves = { [id]: origin };
  layout(origin, turn).forEach((p) => {
    moves[p.id] = clampTo(p, bounds);
  });
  return {
    moves,
    bonds: slot ? [...kept, { atom1: partner.id, atom2: id, order: 1 }] : kept,
    partner: slot ? partner : null,
    joined: Boolean(slot),
    pulled,
  };
}

// ---------------------------------------------------------------------------
// Zustand
// ---------------------------------------------------------------------------
/** Erste freie Nummer für atom-…, auch wenn ein Entwurf schon mehrmals geladen wurde. */
const nextNumber = (atoms) =>
  atoms.reduce((next, { id }) => Math.max(next, 1 + Number(/^atom-(\d+)$/.exec(id)?.[1] ?? -1)), atoms.length + 100);

export function initialBoard({ preplaced = [], draft = null }) {
  if (draft) return { atoms: draft.atoms, bonds: draft.bonds, past: [], count: nextNumber(draft.atoms) };
  return {
    atoms: preplaced.map((atom, i) => ({
      id: `pre-${i}`,
      type: atom.type,
      symbol: atom.symbol,
      x: snap(atom.x ?? 200 + i * 120),
      y: snap(atom.y ?? 240),
      locked: true,
    })),
    bonds: [],
    past: [],
    count: 0,
  };
}

const commit = (state, next) => ({
  ...state,
  ...next,
  past: [...state.past, { atoms: state.atoms, bonds: state.bonds }].slice(-HISTORY),
});

const applyMoves = (atoms, moves) => atoms.map((atom) => (moves[atom.id] ? { ...atom, ...moves[atom.id] } : atom));

export function boardReducer(state, action) {
  switch (action.type) {
    case "add": {
      const { element, bounds, anchorId, point, snap } = action;
      const id = `atom-${state.count}`;
      const { place, partner } = planAdd(state, element, point, bounds, anchorId, snap);
      return commit(state, {
        atoms: [...state.atoms, { id, type: element.type, symbol: element.symbol, locked: false, ...place }],
        bonds: partner ? [...state.bonds, { atom1: partner.id, atom2: id, order: 1 }] : state.bonds,
        count: state.count + 1,
      });
    }
    case "drop":
      return commit(state, { atoms: applyMoves(state.atoms, action.plan.moves), bonds: action.plan.bonds });
    case "connect": {
      const { id1, id2, order } = action;
      const existing = bondBetween(id1, id2, state.bonds);
      const bonds = !existing
        ? [...state.bonds, { atom1: id1, atom2: id2, order }]
        : orderOf(existing) === order
          ? state.bonds.filter((bond) => bond !== existing)
          : state.bonds.map((bond) => (bond === existing ? { ...bond, order } : bond));
      return commit(state, { bonds });
    }
    case "remove-atom":
      return commit(state, {
        atoms: state.atoms.filter((atom) => atom.id !== action.id || atom.locked),
        bonds: state.bonds.filter((bond) => bond.atom1 !== action.id && bond.atom2 !== action.id),
      });
    case "remove-bond":
      return commit(state, { bonds: state.bonds.filter((bond) => bondKey(bond) !== action.key) });
    case "reset":
      return commit(state, { atoms: state.atoms.filter((atom) => atom.locked), bonds: [] });
    case "undo": {
      const last = state.past[state.past.length - 1];
      return last ? { ...state, ...last, past: state.past.slice(0, -1) } : state;
    }
    default:
      return state;
  }
}

/** Darf diese Bindung entstehen? Liefert sonst den Grund, warum nicht. */
export function refuseBond(id1, id2, order, { atoms, bonds }) {
  const existing = bondBetween(id1, id2, bonds);
  if (existing && orderOf(existing) === order) return null; // löst die Bindung
  const extra = order - (existing ? orderOf(existing) : 0);
  for (const id of [id1, id2]) {
    const atom = atoms.find((item) => item.id === id);
    if (atom && freeSites(atom, bonds) < extra) {
      const { name } = elementOf(atom.type, atom);
      const sites = maxValenceOf(atom.type);
      const count = ["keine", "nur eine", "nur zwei", "nur drei", "nur vier", "nur fünf", "nur sechs"][sites];
      return { id, message: `${name} hat ${count} Bindungsstelle${sites === 1 ? "" : "n"}.` };
    }
  }
  return null;
}
