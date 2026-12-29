// ---------------------------------------------------------------------------
// Aufgaben aus der Generierung in die Form bringen, die die Übungen brauchen.
// Jede Funktion liefert null, wenn sich die Aufgabe so nicht lösen lässt.
// ---------------------------------------------------------------------------
const text = (value) => (value === null || value === undefined ? "" : String(value).trim());

function hash(value) {
  let h = 2166136261;
  for (const char of value) h = Math.imul(h ^ char.codePointAt(0), 16777619);
  return h >>> 0;
}

/** Feste, aber unauffällige Reihenfolge: Oft steht die Lösung in den Daten vorn. */
export const mixed = (list, key) => [...list].sort((a, b) => hash(key(a)) - hash(key(b)) || key(a).localeCompare(key(b)));

const ROLES = [
  ["reactant", "Edukte"],
  ["reagent", "Reagenzien"],
  ["catalyst", "Katalysator"],
  ["solvent", "Lösungsmittel"],
  ["product", "Produkte"],
];

/** Stoffe auf Gruppen verteilen: Stoffklassen oder die Seiten einer Reaktionsgleichung. */
export function sortingTask(challenge) {
  const reaction = challenge?.type === "reaction_arrow";
  const list = (reaction ? challenge.components : challenge?.compounds) ?? [];
  const items = list.map((item, i) => ({
    id: String(i),
    name: text(item.label) || text(item.name) || text(item.smiles),
    smiles: text(item.smiles),
    bin: text(reaction ? item.role : challenge.matches?.[item.id]),
  }));
  const bins = reaction
    ? ROLES.filter(([role]) => items.some((item) => item.bin === role)).map(([id, name]) => ({ id, name }))
    : (challenge?.groups ?? []).map((group) => ({ id: text(group.id), name: text(group.name) || text(group.id) }));
  const solvable = bins.length > 1 && items.length > 0 && items.every((item) => item.name && bins.some((bin) => bin.id === item.bin));
  return solvable ? { reaction, bins, items: mixed(items, (item) => item.name + item.id) } : null;
}

const number = (value) => (typeof value === "string" ? parseFloat(value.replace(",", ".")) : typeof value === "number" ? value : NaN);
const german = (value) => value.toLocaleString("de-DE", { maximumFractionDigits: 2, useGrouping: false });
const SPLITS = {
  s: ["Singulett", [1]],
  d: ["Dublett", [1, 1]],
  t: ["Triplett", [1, 2, 1]],
  q: ["Quartett", [1, 3, 3, 1]],
  dd: ["Doppeldublett", [1, 1, 1, 1]],
  m: ["Multiplett", [1, 3, 4, 3, 1]],
};
const SPECTRA = {
  hnmr: { name: "¹H-NMR-Spektrum", axis: "Chemische Verschiebung δ in ppm" },
  ir: { name: "IR-Spektrum", axis: "Wellenzahl in cm⁻¹" },
  ms: { name: "Massenspektrum", axis: "Masse zu Ladung, m/z" },
};

/** Runde Schrittweite für höchstens sechs Abschnitte. */
function stepFor(span) {
  const power = 10 ** Math.floor(Math.log10(span / 6));
  return [1, 2, 5, 10].map((k) => k * power).find((step) => span / step <= 6);
}

/** Achse, Signale und Antworten eines Spektrums. at liegt zwischen 0 (links) und 1 (rechts). */
export function spectrumTask(challenge) {
  const type = challenge?.spectrum_type;
  const solution = challenge?.correct_option_id ?? challenge?.correct;
  const raw = (challenge?.peaks ?? []).map((peak) => ({ ...peak, shift: number(peak.shift) })).filter((peak) => Number.isFinite(peak.shift));
  if (!SPECTRA[type] || !raw.length || !challenge.options?.some((option) => option.id === solution)) return null;

  const highest = Math.max(...raw.map((peak) => peak.shift));
  // Links steht bei NMR und IR der große Wert, bei der Masse der kleine.
  const [left, right] = {
    hnmr: [Math.max(10, Math.ceil(highest) + 1), Math.min(0, ...raw.map((peak) => Math.floor(peak.shift)))],
    ir: [Math.max(4000, highest), Math.min(400, ...raw.map((peak) => peak.shift))],
    ms: [0, Math.max(10, Math.ceil((highest * 1.1) / 10) * 10)],
  }[type];
  const place = (value) => (value - left) / (right - left);
  const step = stepFor(Math.abs(right - left));
  const ticks = [];
  for (let value = Math.ceil(Math.min(left, right) / step) * step; value <= Math.max(left, right); value += step) {
    ticks.push({ label: german(value), at: place(value) });
  }

  const size = (peak) => {
    const value = number(type === "hnmr" ? peak.integration : peak.intensity);
    return value > 0 ? value : type === "hnmr" ? 1 : 70;
  };
  const peaks = raw
    .map((peak) => {
      const [split, lines] = SPLITS[text(peak.multiplicity).toLowerCase()] ?? [text(peak.multiplicity), [1]];
      const protons = number(peak.integration);
      const words = {
        hnmr: [`${german(peak.shift)} ppm`, split, protons > 0 && `${german(protons)} H`],
        ir: [`${german(peak.shift)} cm⁻¹`, text(peak.label)],
        ms: [`m/z ${german(peak.shift)}`, text(peak.label), number(peak.intensity) > 0 && `${german(number(peak.intensity))} %`],
      }[type];
      const total = lines.reduce((sum, line) => sum + line, 0);
      return {
        at: place(peak.shift),
        lines: type === "hnmr" ? lines.map((line) => (line / total) * size(peak)) : [size(peak)],
        words: words.filter(Boolean),
      };
    })
    .sort((a, b) => a.at - b.at);
  const tallest = Math.max(...peaks.flatMap((peak) => peak.lines));
  peaks.forEach((peak) => {
    peak.lines = peak.lines.map((line) => line / tallest);
  });
  return { type, ...SPECTRA[type], ticks, peaks };
}

/** Rückwärts vom Zielmolekül. Ohne Musterlösung lässt sich nichts prüfen. */
export function retroTask(challenge) {
  const reactions = [...new Set((challenge?.allowed_reactions ?? []).map(text).filter(Boolean))];
  const steps = (challenge?.steps ?? []).map((step) => ({ reaction: text(step.title), content: text(step.content), smiles: text(step.smiles) }));
  const solvable = reactions.length > 1 && steps.length > 0 && steps.every((step) => reactions.includes(step.reaction));
  if (!challenge?.target_smiles || !solvable) return null;
  return {
    target: challenge.target_smiles,
    steps,
    options: mixed(reactions, (name) => name).map((name) => ({ id: name, text: name })),
    materials: (challenge.starting_materials ?? []).map(text).filter(Boolean),
  };
}
