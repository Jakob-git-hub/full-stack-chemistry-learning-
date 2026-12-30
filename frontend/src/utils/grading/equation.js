// ---------------------------------------------------------------------------
// Reaktionsgleichungen als Text: „N2 + 3 H2 -> 2 NH3“. Verglichen werden die
// Stoffe als normierter Text und das Verhältnis der Koeffizienten.
// ---------------------------------------------------------------------------
const ARROW = /<=+>|<-+>|<--+|-+>|=+>|[⇌⇄⇋↔⟷⟶→]|=/;
const STATE = /\((?:s|l|g|aq|f|fl)\)/g;
const SPECIES = /^[A-Z[(][A-Za-z0-9()[\]·+-]*$/;

/** Eine Formel in einer Schreibweise: ohne Tiefstellung, ^ und Leerzeichen. */
export function plainFormula(text) {
  return text
    .normalize("NFKC")
    .replace(/[−–]/g, "-")
    .replace(/[\^{}_\s]/g, "")
    .replace(/[*•⋅.]/g, "·");
}

/** Trennt an jedem Plus, das keine Ladung ist: Nach einer Ladung folgt ein weiteres Plus oder das Ende. */
function splitTerms(side) {
  const terms = [""];
  for (let i = 0; i < side.length; i++) {
    const rest = side.slice(i + 1).trimStart();
    const attached = i > 0 && !/\s/.test(side[i - 1]);
    const charge = side[i] === "+" && attached && terms.at(-1).trim() !== "" && /^([+)\]}]|$)/.test(rest);
    if (side[i] === "+" && !charge) terms.push("");
    else terms[terms.length - 1] += side[i];
  }
  return terms;
}

function parseSide(side) {
  const found = new Map();
  for (const term of splitTerms(side)) {
    const [, amount, name] = /^\s*(\d+\/\d+|\d+(?:[.,]\d+)?)?\s*(.*)$/s.exec(term);
    const species = plainFormula(name);
    if (species !== "e-" && !SPECIES.test(species)) return null;
    const [top, bottom = 1] = (amount ?? "1").replace(",", ".").split("/").map(Number);
    const count = top / bottom;
    if (!(count > 0) || !Number.isFinite(count)) return null;
    found.set(species, (found.get(species) ?? 0) + count);
  }
  return found;
}

/** @returns {{ left: Map<string, number>, right: Map<string, number> } | null} */
export function parseEquation(input) {
  const text = String(input ?? "").replace(/\u2044/g, "/").replace(/½/g, "1/2").replace(STATE, "").replace(/[↑↓]/g, "");
  const sides = text.split(ARROW);
  if (sides.length !== 2) return null;
  const [left, right] = sides.map(parseSide);
  return left && right ? { left, right } : null;
}

const sameSpecies = (a, b) => a.size === b.size && [...a.keys()].every((key) => b.has(key));

/** "right", "unbalanced" (Stoffe stimmen, Koeffizienten nicht) oder "wrong" */
export function compareEquations(mine, target) {
  if (!sameSpecies(mine.left, target.left) || !sameSpecies(mine.right, target.right)) return "wrong";
  const ratios = ["left", "right"].flatMap((side) => [...target[side]].map(([key, count]) => mine[side].get(key) / count));
  return ratios.every((ratio) => Math.abs(ratio / ratios[0] - 1) < 1e-6) ? "right" : "unbalanced";
}
