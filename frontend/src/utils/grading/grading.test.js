import { describe, expect, it } from "vitest";
// Dieselben Beispiele prüfen die Bewertung im Backend (backend/test_grading.py).
import shared from "../../../../backend/grading_cases.json";
import { parseSmiles } from "../smilesUtils";
import { gradePart, gradeProblem, parseEquation, parseNumber, selfCheck } from "./index";
import { prettyEquation } from "./equation";

const state = (part, solution, answer) => gradePart({ id: "a", points: 2, ...part }, solution, answer).state;
const built = (smiles) => {
  const { atoms, bonds } = parseSmiles(smiles);
  return { atoms, bonds: bonds.map(({ a, b, order }) => ({ atom1: a, atom2: b, order })) };
};

describe("gemeinsame Beispiele mit dem Backend", () => {
  it.each(shared.numbers)("Zahl %j", (text, value) => (value === null ? expect(parseNumber(text)).toBeNull() : expect(parseNumber(text) / (value || 1)).toBeCloseTo(value ? 1 : 0, 9)));
  it.each(shared.unreadableEquations)("unlesbare Gleichung %j", (text) => expect(parseEquation(text)).toBeNull());
  it.each(shared.smiles.readable)("SMILES %s", (smiles) => expect(() => parseSmiles(smiles)).not.toThrow());
  it.each(shared.smiles.unreadable)("unlesbare SMILES %j", (smiles) => expect(() => parseSmiles(smiles)).toThrow());
  it.each(shared.parts.flatMap(({ part, solution, answers }) => answers.map(([answer, expected]) => [part.type, answer, expected, part, solution])))(
    "%s %j: %s",
    (_, answer, expected, part, solution) => expect(state(part, solution, answer?.smiles ? built(answer.smiles) : answer)).toBe(expected)
  );
});

describe("ganze Aufgabe", () => {
  const content = {
    parts: [
      { id: "a", type: "number", points: 2, topic: "p-gleichgewicht" },
      { id: "b", type: "self", points: 3, topic: "p-gleichgewicht" },
    ],
  };
  const solution = { a: { value: 0.25, tolerance: 0.02 }, b: { checklist: [{ text: "x", points: 1 }, { text: "y", points: 2 }] } };
  const topics = new Set(["p-gleichgewicht"]);

  it("hält automatische und eigene Punkte getrennt", () => {
    expect(gradeProblem(content, solution, { a: { text: "0,25" }, b: { checked: [1] } })).toMatchObject({ auto: 2, autoMax: 2, self: 2, max: 5 });
  });
  it("prüft die eigene Lösung", () => {
    expect(selfCheck(content, solution, topics)).toEqual([]);
    expect(selfCheck(content, { ...solution, b: { checklist: [{ text: "x", points: 1 }] } }, topics)).not.toEqual([]);
    expect(selfCheck(content, { a: solution.a }, topics)[0]).toMatch(/^b\)/);
    expect(selfCheck(content, solution, new Set())).toHaveLength(2);
    const other = (part, answer) => selfCheck({ parts: [{ id: "a", points: 1, topic: "x", ...part }] }, { a: answer });
    expect(other({ type: "equation" }, { equation: "N2 + H2" })).toHaveLength(1);
    expect(other({ type: "structure" }, { target_smiles: "C[Mg]Br" })).toHaveLength(1);
    expect(other({ type: "structure" }, { target_smiles: "C(C)(C)(C)(C)C" })).toHaveLength(1);
    expect(other({ type: "number" }, { value: 1.8e-5, tolerance: 0.02 })).toEqual([]);
  });
});

it("Gleichungen lassen sich gut lesen", () => {
  expect(prettyEquation("Fe^3+ + 3 OH^- -> Fe(OH)3")).toBe("Fe³⁺ + 3 OH⁻ → Fe(OH)₃");
  expect(prettyEquation("[Cu(H2O)6]^2+ + 4 NH3 <=> [Cu(NH3)4]^2+ + 6 H2O")).toBe("[Cu(H₂O)₆]²⁺ + 4 NH₃ ⇌ [Cu(NH₃)₄]²⁺ + 6 H₂O");
  expect(prettyEquation("CuSO4·5H2O -> CuSO4 + 5 H2O")).toBe("CuSO₄·5H₂O → CuSO₄ + 5 H₂O");
});

it("halbe Punkte", () => {
  expect(gradePart({ type: "equation", points: 3 }, { equation: "N2 + 3 H2 -> 2 NH3" }, { text: "N2 + H2 -> NH3" })).toMatchObject({ points: 1.5, max: 3, kind: "auto" });
});
