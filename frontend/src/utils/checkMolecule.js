// ---------------------------------------------------------------------------
// Prüft ein gebautes Molekül gegen das Ziel der Lektion und sagt, was fehlt.
// Regeln wie bisher: gleiche Struktur bis auf Isomorphie, keine überzähligen
// Bindungen, alles zusammenhängend, Atom- und Bindungszahl wie vorgegeben.
// ---------------------------------------------------------------------------
import { fragmentOf, openSites, usedSites } from "./board";
import { elementOf, maxValenceOf } from "./elements";
import { countAtomsByType } from "./formatUtils";
import { moleculesAreIsomorphic, parseSmiles } from "./smilesUtils";

const HALOGENS = new Set(["fluorine", "chlorine", "bromine", "iodine", "halogen"]);
const NUMBERS = ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn"];

const PLURALS = {
  carbon: "Kohlenstoffe", hydrogen: "Wasserstoffe", oxygen: "Sauerstoffe", nitrogen: "Stickstoffe",
  sulfur: "Schwefelatome", phosphorus: "Phosphoratome", fluorine: "Fluoratome", chlorine: "Chloratome",
  bromine: "Bromatome", iodine: "Iodatome", halogen: "Halogene",
};

/** "ein Kohlenstoff", "vier Wasserstoffe" */
export function countOf(type, n) {
  const number = NUMBERS[n] ?? String(n);
  if (n === 1) return `${number} ${elementOf(type).name}`;
  return `${number} ${PLURALS[type] ?? "Atome"}`;
}
const capital = (text) => text[0].toUpperCase() + text.slice(1);

const wrong = (reason, atoms = []) => ({ correct: false, reason, atoms });

function toGraph(atoms, bonds, keep = () => true) {
  const kept = atoms.filter(keep);
  const index = new Map(kept.map((atom, i) => [atom.id, i]));
  return {
    atoms: kept.map((atom, id) => ({ id, type: atom.type })),
    bonds: bonds
      .map((bond) => ({ a: index.get(bond.atom1), b: index.get(bond.atom2), order: bond.order ?? 1 }))
      .filter((bond) => bond.a !== undefined && bond.b !== undefined),
  };
}

/** Der Lektionsgenerator schreibt manchmal nur "Halogen", die SMILES aber "Cl". */
function alignHalogens(mine, target) {
  if (![...mine, ...target].some((atom) => atom.type === "halogen")) return [mine, target];
  const plain = (list) => list.map((atom) => (HALOGENS.has(atom.type) ? { ...atom, type: "halogen" } : atom));
  return [plain(mine), plain(target)];
}

function countProblem(atoms, targetAtoms) {
  const [mine, wanted] = alignHalogens(atoms, targetAtoms);
  const have = countAtomsByType(mine);
  const need = countAtomsByType(wanted);
  const types = Object.keys({ ...need, ...have });
  const missing = types.filter((type) => (have[type] || 0) < (need[type] || 0));
  const extra = types.filter((type) => (have[type] || 0) > (need[type] || 0));
  if (missing.length) {
    const [type] = missing;
    const n = need[type] - (have[type] || 0);
    return `${n === 1 ? "Es fehlt" : "Es fehlen"} noch ${countOf(type, n)}.`;
  }
  if (extra.length) {
    const [type] = extra;
    const n = have[type] - (need[type] || 0);
    return `${capital(countOf(type, n))} ${n === 1 ? "ist" : "sind"} zu viel.`;
  }
  return null;
}

/**
 * @returns {{ correct: boolean, reason: string, atoms: string[] }}
 *   reason  Was noch nicht stimmt, in einem Satz
 *   atoms   ids der Atome, um die es geht (zum Markieren)
 */
export function checkMolecule({ atoms, bonds }, { target_smiles, target_atoms = [], target_bonds = null } = {}) {
  if (!target_smiles && !target_atoms?.length) return wrong("Für diese Lektion ist kein Zielmolekül hinterlegt.");

  let target = null;
  if (target_smiles) {
    try {
      target = parseSmiles(target_smiles);
    } catch {
      return wrong("Das Zielmolekül dieser Lektion ist nicht lesbar. Melde sie bitte.");
    }
  }
  if (atoms.length === 0) return wrong("Die Fläche ist noch leer. Zieh ein Atom aus der Ablage hierher.");

  const crowded = atoms.find((atom) => usedSites(atom.id, bonds) > maxValenceOf(atom.type));
  if (crowded) return wrong(`${elementOf(crowded.type, crowded).name} hat zu viele Bindungen.`, [crowded.id]);

  const counts = target_atoms?.length ? countProblem(atoms, target_atoms) : null;

  if (atoms.length > 1) {
    // Das größte Bruchstück gilt als Molekül, der Rest liegt noch lose daneben.
    const fragments = [];
    const seen = new Set();
    atoms.forEach((atom) => {
      if (seen.has(atom.id)) return;
      const fragment = fragmentOf(atom.id, bonds);
      fragment.forEach((id) => seen.add(id));
      fragments.push(fragment);
    });
    if (fragments.length > 1) {
      const main = fragments.reduce((a, b) => (b.size > a.size ? b : a));
      const loose = atoms.filter((atom) => !main.has(atom.id));
      const ids = loose.map((atom) => atom.id);
      if (bonds.length === 0) return wrong("Die Atome liegen noch lose nebeneinander. Verbinde sie.", ids);
      if (loose.length === 1) {
        const { name } = elementOf(loose[0].type, loose[0]);
        return wrong(`Ein ${name} ist noch nicht verbunden.`, ids);
      }
      return wrong(`${capital(NUMBERS[loose.length] ?? String(loose.length))} Atome sind noch nicht verbunden.`, ids);
    }
  }

  if (counts) return wrong(counts);

  const strokes = bonds.reduce((sum, bond) => sum + (bond.order ?? 1), 0);
  const strokesOk = !target_atoms?.length || target_bonds === null || strokes === target_bonds;

  if (target) {
    // Eine SMILES lässt Wasserstoffe weg, außer sie nennt sie ausdrücklich.
    const spelledOut = target.atoms.some((atom) => atom.type === "hydrogen");
    const mine = toGraph(atoms, bonds, spelledOut ? undefined : (atom) => atom.type !== "hydrogen");
    const [a, b] = alignHalogens(mine.atoms, target.atoms);
    if (!moleculesAreIsomorphic(a, mine.bonds, b, target.bonds)) {
      const flat = (list) => list.map((bond) => ({ ...bond, order: 1 }));
      return moleculesAreIsomorphic(a, flat(mine.bonds), b, flat(target.bonds))
        ? wrong("Die Atome sitzen richtig, aber eine Bindung hat die falsche Stärke.")
        : wrong("Die Atome stimmen, sind aber in der falschen Reihenfolge verbunden.");
    }
  }
  if (!strokesOk) {
    return wrong(strokes < target_bonds ? "Es fehlt noch eine Bindung." : "Es gibt eine Bindung zu viel.");
  }
  // Nennt die Lektion nur eine SMILES, gilt das Gerüst allein, aber kein halb gefülltes.
  if (!target_atoms?.length && atoms.some((atom) => atom.type === "hydrogen")) {
    const open = atoms.filter((atom) => openSites(atom, bonds) > 0);
    if (open.length) return wrong("Es sind noch Bindungsstellen frei. Dort fehlen Wasserstoffe.", open.map((atom) => atom.id));
  }
  return { correct: true, reason: "", atoms: [] };
}
