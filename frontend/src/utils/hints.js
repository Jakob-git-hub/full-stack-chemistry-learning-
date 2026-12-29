import { countOf } from "./checkMolecule";
import { countAtomsByType } from "./formatUtils";
import { modelForChallenge } from "./moleculeModel";

/** "ein Kohlenstoff, ein Sauerstoff und vier Wasserstoffe" */
function listOf(parts) {
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} und ${parts[parts.length - 1]}`;
}

/** Hinweise vom Kleinen zum Großen; der letzte zeigt das fertige Modell. */
export function buildHints(challenge) {
  if (!challenge || ["quiz", "tutorial"].includes(challenge.type)) return [];
  const model = modelForChallenge(challenge);
  const atoms = challenge.target_atoms?.length ? challenge.target_atoms : model?.atoms ?? [];
  const hints = [];
  if (atoms.length) {
    const counts = Object.entries(countAtomsByType(atoms)).sort(([a], [b]) => (a === "hydrogen") - (b === "hydrogen"));
    hints.push({ text: `Du brauchst ${listOf(counts.map(([type, n]) => countOf(type, n)))}.` });
  }
  hints.push({ text: "Jedes Loch in einer Kugel ist eine freie Bindungsstelle. Fertig bist du, wenn alle besetzt sind." });
  const strongest = Math.max(1, ...(model?.bonds ?? []).map((bond) => bond.order));
  if (strongest > 1) {
    hints.push({
      text: `Irgendwo sitzt eine ${strongest === 3 ? "Dreifachbindung" : "Doppelbindung"}. Tippe einen Verbinder an, um seine Stärke zu ändern.`,
    });
  }
  if (model) hints.push({ text: "So sieht das fertige Molekül aus.", picture: true });
  return hints;
}
