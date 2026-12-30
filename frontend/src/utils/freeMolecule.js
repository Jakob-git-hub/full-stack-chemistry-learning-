// ---------------------------------------------------------------------------
// Der freie Baukasten: macht aus dem, was auf der Fläche liegt, ein Modell mit
// Name, Formel und molarer Masse, oder sagt, was noch fehlt.
// ---------------------------------------------------------------------------
import { KNOWN_MOLECULES } from "../data/knownMolecules";
import { PERIODIC_TABLE } from "../data/periodicTable";
import { ELEMENTS } from "./elements";
import { fillHydrogens, modelFromBoard } from "./moleculeModel";
import { moleculesAreIsomorphic, parseSmiles } from "./smilesUtils";

/** Alle Atomsorten, für die es Kugeln gibt. */
export const FREE_PALETTE = Object.entries(ELEMENTS)
  .filter(([type]) => type !== "halogen")
  .map(([type, { symbol }]) => ({ type, symbol }));

// Mehr Atome würden das Rechnen auf Telefonen spürbar verzögern.
const MOST = 60;

const MASSES = new Map(PERIODIC_TABLE.map(({ symbol, mass }) => [symbol, Number(mass)]));

/** Molare Masse in g/mol, Wasserstoffe eingeschlossen. */
export const molarMass = (atoms) => atoms.reduce((sum, { type }) => sum + MASSES.get(ELEMENTS[type].symbol), 0);

/** Das Gerüst ohne Wasserstoffe, wie eine SMILES es beschreibt. */
function skeleton({ atoms, bonds }) {
  const kept = atoms.map((_, i) => i).filter((i) => atoms[i].type !== "hydrogen");
  const index = new Map(kept.map((i, k) => [i, k]));
  return {
    atoms: kept.map((i) => ({ type: atoms[i].type })),
    bonds: bonds.filter(({ a, b }) => index.has(a) && index.has(b)).map(({ a, b, order }) => ({ a: index.get(a), b: index.get(b), order })),
  };
}

/** Name und übliche Formel eines bekannten Moleküls, sonst null. */
export function nameOf(molecule) {
  const mine = skeleton(molecule);
  const hydrogens = (graph) => graph.atoms.filter(({ type }) => type === "hydrogen").length;
  const known = KNOWN_MOLECULES.find(([smiles]) => {
    const target = parseSmiles(smiles);
    return (
      moleculesAreIsomorphic(mine.atoms, mine.bonds, target.atoms, target.bonds) &&
      hydrogens(molecule) === hydrogens(fillHydrogens(target.atoms, target.bonds))
    );
  });
  return known ? { name: known[1], formula: known[2] ?? null } : null;
}

function connected({ atoms, bonds }) {
  const seen = new Set([0]);
  let grown = true;
  while (grown) {
    grown = false;
    bonds.forEach(({ a, b }) => {
      if (seen.has(a) === seen.has(b)) return;
      seen.add(a).add(b);
      grown = true;
    });
  }
  return seen.size === atoms.length;
}

/**
 * @param built  { atoms: [{ type, x, y }], bonds: [{ a, b, order }] }
 * @returns {{ problem: string } | { model, name, formula, mass }}
 */
export function readMolecule(built) {
  const { atoms } = built;
  if (!atoms.length) return { problem: "Die Fläche ist noch leer. Tippe unten auf ein Atom." };
  if (atoms.every(({ type }) => type === "hydrogen")) return { problem: "Nimm noch ein anderes Atom als Wasserstoff dazu." };
  if (!connected(built)) return { problem: "Es liegen noch Teile lose daneben. Verbinde oder entferne sie." };
  if (fillHydrogens(atoms, built.bonds).atoms.length > MOST) {
    return { problem: `Das Molekül ist zu groß für das Modell. Mit Wasserstoffen gehen höchstens ${MOST} Atome.` };
  }
  const model = modelFromBoard(built);
  const known = nameOf(model);
  return { model, name: known?.name ?? null, formula: known?.formula ?? model.formula, mass: molarMass(model.atoms) };
}
