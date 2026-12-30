// ---------------------------------------------------------------------------
// Bewertet Olympiade-Aufgaben in der Vorschau der Redaktion und in der Demo.
// Für Lernende mit Account zählt allein der Server: backend/grading.py hat
// dieselben Regeln, backend/grading_cases.json prüft beide.
// Datenform: docs/superpowers/plans/2026-12-30-olympiade-grundlage.md
// ---------------------------------------------------------------------------
import { checkMolecule } from "../checkMolecule";
import { parseSmiles } from "../smilesUtils";
import { compareEquations, parseEquation, plainFormula } from "./equation";
import { closeTo, parseNumber } from "./number";

export { parseEquation, parseNumber };

export const PART_TYPES = {
  choice: "Ankreuzen",
  number: "Zahl",
  equation: "Reaktionsgleichung",
  short: "Kurzantwort",
  structure: "Struktur",
  self: "Selbst bewertet",
};

const SHARE = { right: 1, half: 0.5, wrong: 0, empty: 0, unreadable: 0 };

function choice(part, { correct }, answer) {
  const chosen = new Set(answer?.selected ?? []);
  if (!chosen.size) return "empty";
  const slips = correct.filter((id) => !chosen.has(id)).length + [...chosen].filter((id) => !correct.includes(id)).length;
  if (slips === 0) return "right";
  return part.multiple && slips === 1 ? "half" : "wrong";
}

function number(part, { value, carried, tolerance }, answer) {
  if (!answer?.text?.trim()) return "empty";
  const mine = parseNumber(answer.text);
  if (mine === null) return "unreadable";
  return [value, carried].some((target) => typeof target === "number" && closeTo(mine, target, tolerance)) ? "right" : "wrong";
}

function equation(part, solution, answer) {
  if (!answer?.text?.trim()) return "empty";
  const mine = parseEquation(answer.text);
  if (!mine) return "unreadable";
  const verdicts = [solution.equation, ...(solution.alternatives ?? [])]
    .map(parseEquation)
    .filter(Boolean)
    .map((target) => compareEquations(mine, target));
  if (verdicts.includes("right")) return "right";
  return verdicts.includes("unbalanced") ? "half" : "wrong";
}

/** Namen erkennt man an drei Kleinbuchstaben am Stück; bei Formeln zählt groß und klein (Co, CO). */
const isName = (text) => /\p{Ll}{3}/u.test(text);
const plainName = (text) => text.normalize("NFKC").toLowerCase().replace(/[−–\-\s]/g, "");

function short(part, { accepted }, answer) {
  const mine = answer?.text?.trim();
  if (!mine) return "empty";
  return accepted.some((text) => (isName(text) ? plainName(text) === plainName(mine) : plainFormula(text) === plainFormula(mine))) ? "right" : "wrong";
}

function structure(part, solution, answer) {
  if (!answer?.atoms?.length) return "empty";
  // Wasserstoffe dürfen fehlen, auch einzelne: Verglichen wird das Gerüst.
  const atoms = answer.atoms.filter(({ type }) => type !== "hydrogen");
  const ids = new Set(atoms.map(({ id }) => id));
  const bonds = (answer.bonds ?? []).filter(({ atom1, atom2 }) => ids.has(atom1) && ids.has(atom2));
  const targets = [solution.target_smiles, ...(solution.alternatives ?? [])];
  return targets.some((target_smiles) => checkMolecule({ atoms, bonds }, { target_smiles }).correct) ? "right" : "wrong";
}

const JUDGES = { choice, number, equation, short, structure };

/** @returns {{ points: number, max: number, kind: "auto" | "self", state: "right" | "half" | "wrong" | "empty" | "unreadable" }} */
export function gradePart(part, solution, answer) {
  const max = part.points;
  if (part.type === "self") {
    const checked = new Set(answer?.checked ?? []);
    const sum = solution.checklist.reduce((total, item, i) => total + (checked.has(i) ? item.points : 0), 0);
    const points = Math.min(max, sum);
    return { points, max, kind: "self", state: points >= max ? "right" : points > 0 ? "half" : "empty" };
  }
  const state = JUDGES[part.type](part, solution, answer);
  return { points: max * SHARE[state], max, kind: "auto", state };
}

/** Alle Teilaufgaben; automatisch und selbst bewertete Punkte bleiben getrennt. */
export function gradeProblem(content, solution, answers = {}) {
  const parts = Object.fromEntries(content.parts.map((part) => [part.id, gradePart(part, solution[part.id], answers[part.id])]));
  const sum = (kind, field) => Object.values(parts).reduce((total, part) => total + (part.kind === kind ? part[field] : 0), 0);
  return { parts, auto: sum("auto", "points"), autoMax: sum("auto", "max"), self: sum("self", "points"), max: sum("auto", "max") + sum("self", "max") };
}

/** Die Musterlösung als Antwort, wie Lernende sie eingeben würden. */
function modelAnswer(part, solution) {
  switch (part.type) {
    case "choice":
      return { selected: solution.correct };
    case "number":
      return { text: String(solution.value).replace(".", ",") };
    case "equation":
      return { text: solution.equation };
    case "short":
      return { text: solution.accepted[0] };
    case "structure": {
      const { atoms, bonds } = parseSmiles(solution.target_smiles);
      return { atoms, bonds: bonds.map(({ a, b, order }) => ({ atom1: a, atom2: b, order })) };
    }
    default:
      return { checked: solution.checklist.map((_, i) => i) };
  }
}

/** Was an einer Aufgabe nicht stimmt: Jede Musterlösung muss die volle Punktzahl erreichen. */
export function selfCheck(content, solution, topics = null) {
  return (content?.parts ?? []).flatMap((part) => {
    const problems = [];
    if (topics && !topics.has(part.topic)) problems.push(`${part.id}) Das Thema „${part.topic}“ gibt es im Lehrplan nicht.`);
    try {
      const { points, max } = gradePart(part, solution[part.id], modelAnswer(part, solution[part.id]));
      if (points !== max) problems.push(`${part.id}) Die eigene Lösung erreicht nur ${String(points).replace(".", ",")} von ${String(max).replace(".", ",")} Punkten.`);
      if (part.type === "self" && solution[part.id].checklist.reduce((sum, item) => sum + item.points, 0) !== max) {
        problems.push(`${part.id}) Die Punkteliste ergibt nicht ${String(max).replace(".", ",")} Punkte.`);
      }
    } catch (err) {
      problems.push(`${part.id}) Die Lösung ist nicht lesbar: ${err.message}`);
    }
    return problems;
  });
}
