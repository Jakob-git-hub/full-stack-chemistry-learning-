import { describe, expect, it } from "vitest";
import { parseSmiles } from "../smilesUtils";
import { gradePart, gradeProblem, parseNumber, selfCheck } from "./index";
import { compareEquations, parseEquation, prettyEquation } from "./equation";

const state = (part, solution, answer) => gradePart({ id: "a", points: 2, ...part }, solution, answer).state;
const built = (smiles) => {
  const { atoms, bonds } = parseSmiles(smiles);
  return { atoms, bonds: bonds.map(({ a, b, order }) => ({ atom1: a, atom2: b, order })) };
};

describe("parseNumber", () => {
  it.each([
    ["0,25", 0.25], ["0.25", 0.25], [",25", 0.25], ["2,5e-1", 0.25], ["2,5·10^-1", 0.25], ["2,5 x 10-1", 0.25], ["2,5 · 10⁻¹", 0.25],
    ["10^-3", 0.001], ["−3,2", -3.2], ["-1.234,5", -1234.5], ["1,234.5", 1234.5], ["1.234.567", 1234567], ["12 500", 12500],
    ["105", 105], ["1012", 1012], ["6,022e23", 6.022e23], ["1.234", 1.234], ["0", 0], ["-10^2", -100],
  ])("liest %s", (text, value) => expect(parseNumber(text)).toBeCloseTo(value, 9));

  it.each(["", "abc", "3 mol", "1,2,3", "1.23.456", "--3", "3/4", "e5", "12,34.567,8"])("erkennt %s nicht als Zahl", (text) => expect(parseNumber(text)).toBeNull());
});

describe("Zahl", () => {
  const solution = { value: 50, tolerance: 0.02, carried: 80 };
  it("gilt bis zur Toleranz und mit dem Zwischenwert", () => {
    expect(state({ type: "number" }, solution, { text: "51" })).toBe("right");
    expect(state({ type: "number" }, solution, { text: "51,1" })).toBe("wrong");
    expect(state({ type: "number" }, solution, { text: "80" })).toBe("right");
    expect(state({ type: "number" }, solution, { text: "-50" })).toBe("wrong");
  });
  it("trennt leer, unlesbar und falsch", () => {
    expect(state({ type: "number" }, solution, undefined)).toBe("empty");
    expect(state({ type: "number" }, solution, { text: "viel" })).toBe("unreadable");
  });
  it("vergleicht bei 0 den Abstand", () => {
    expect(state({ type: "number" }, { value: 0, tolerance: 0.02 }, { text: "0,01" })).toBe("right");
    expect(state({ type: "number" }, { value: 0, tolerance: 0.02 }, { text: "0,1" })).toBe("wrong");
  });
});

describe("Ankreuzen", () => {
  const many = { type: "choice", multiple: true };
  it("gibt bei genau einem Fehler die Hälfte", () => {
    const solution = { correct: ["a", "b"] };
    expect(gradePart({ ...many, points: 1 }, solution, { selected: ["b", "a"] }).points).toBe(1);
    expect(gradePart({ ...many, points: 1 }, solution, { selected: ["a"] }).points).toBe(0.5);
    expect(state(many, solution, { selected: ["a", "b", "c"] })).toBe("half");
    expect(state(many, solution, { selected: ["a", "c"] })).toBe("wrong");
    expect(state(many, solution, { selected: [] })).toBe("empty");
  });
  it("kennt bei einer Antwort nur ganz oder gar nicht", () => {
    expect(state({ type: "choice", multiple: false }, { correct: ["a"] }, { selected: ["b"] })).toBe("wrong");
  });
});

describe("Kurzantwort", () => {
  const short = (accepted, text) => state({ type: "short" }, { accepted }, { text });
  it("nimmt Schreibweisen derselben Formel", () => {
    expect(short(["[Cu(NH3)4]^2+"], "[Cu(NH₃)₄]²⁺")).toBe("right");
    expect(short(["CuSO4·5H2O"], "CuSO4 * 5 H2O")).toBe("right");
    expect(short(["CO"], "Co")).toBe("wrong");
  });
  it("nimmt Namen ohne Rücksicht auf Groß- und Kleinschreibung", () => {
    expect(short(["2-Brombutan"], "2 brombutan")).toBe("right");
    expect(short(["Kupfer", "Cu"], "kupfer")).toBe("right");
    expect(short(["1-Brombutan"], "2-Brombutan")).toBe("wrong");
  });
});

describe("Reaktionsgleichung", () => {
  const compare = (mine, target) => compareEquations(parseEquation(mine), parseEquation(target));
  it.each([
    ["6H2+2N2→4NH3", "N2 + 3 H2 -> 2 NH3"],
    ["N₂ (g) + 3 H₂ (g) ⇌ 2 NH₃ (g)", "N2 + 3 H2 -> 2 NH3"],
    ["Fe3+(aq) + 3OH-(aq) -> Fe(OH)3(s)↓", "Fe^3+ + 3 OH^- -> Fe(OH)3"],
    ["Na++Cl- = NaCl", "Na^+ + Cl^- -> NaCl"],
    ["H2 + 1/2 O2 -> H2O", "2 H2 + O2 -> 2 H2O"],
    ["H2 + ½ O2 -> H2O", "2 H2 + O2 -> 2 H2O"],
    ["H2 + 0,5 O2 -> H2O", "2 H2 + O2 -> 2 H2O"],
    ["Cu2+ + 2 e- -> Cu", "Cu^2+ + 2 e^- -> Cu"],
    ["CuSO4*5H2O -> CuSO4 + 5 H2O", "CuSO4·5H2O -> CuSO4 + 5 H2O"],
    ["CH4 + O2 + O2 -> CO2 + H2O + H2O", "CH4 + 2 O2 -> CO2 + 2 H2O"],
  ])("%s", (mine, target) => expect(compare(mine, target)).toBe("right"));

  it("unterscheidet falsch ausgeglichen von falsch", () => {
    expect(compare("N2 + H2 -> NH3", "N2 + 3 H2 -> 2 NH3")).toBe("unbalanced");
    expect(compare("2 NH3 -> N2 + 3 H2", "N2 + 3 H2 -> 2 NH3")).toBe("wrong");
    expect(compare("Fe2+ + 2 OH- -> Fe(OH)2", "Fe^3+ + 3 OH^- -> Fe(OH)3")).toBe("wrong");
    expect(gradePart({ type: "equation", points: 3 }, { equation: "N2 + 3 H2 -> 2 NH3" }, { text: "N2 + H2 -> NH3" }).points).toBe(1.5);
  });
  it.each(["", "N2 + 3 H2", "N2 + -> NH3", "-> NH3", "n2 + h2 -> nh3", "A -> B -> C", "0 H2 -> H2"])("liest %s nicht", (text) => expect(parseEquation(text)).toBeNull());
  it("lässt sich gut lesen", () => {
    expect(prettyEquation("Fe^3+ + 3 OH^- -> Fe(OH)3")).toBe("Fe³⁺ + 3 OH⁻ → Fe(OH)₃");
    expect(prettyEquation("[Cu(H2O)6]^2+ + 4 NH3 <=> [Cu(NH3)4]^2+ + 6 H2O")).toBe("[Cu(H₂O)₆]²⁺ + 4 NH₃ ⇌ [Cu(NH₃)₄]²⁺ + 6 H₂O");
    expect(prettyEquation("CuSO4·5H2O -> CuSO4 + 5 H2O")).toBe("CuSO₄·5H₂O → CuSO₄ + 5 H₂O");
  });
  it("nimmt eine andere richtige Schreibweise", () => {
    const solution = { equation: "CH3COOH + NaOH -> CH3COONa + H2O", alternatives: ["C2H4O2 + NaOH -> C2H3NaO2 + H2O"] };
    expect(state({ type: "equation" }, solution, { text: "C2H4O2 + NaOH -> C2H3NaO2 + H2O" })).toBe("right");
  });
});

describe("Struktur", () => {
  const check = (smiles, target, more) => state({ type: "structure" }, { target_smiles: target, ...more }, built(smiles));
  it("braucht keine Wasserstoffe, aber das richtige Gerüst", () => {
    expect(check("CC(O)C", "CC(C)O")).toBe("right");
    expect(check("CCCO", "CC(C)O")).toBe("wrong");
    expect(check("CC=O", "CCO")).toBe("wrong");
    expect(state({ type: "structure" }, { target_smiles: "C" }, { atoms: [], bonds: [] })).toBe("empty");
  });
  it("stört sich nicht an einzelnen Wasserstoffen", () => {
    const answer = built("CO");
    answer.atoms.push({ id: 9, type: "hydrogen" });
    answer.bonds.push({ atom1: 1, atom2: 9, order: 1 });
    expect(state({ type: "structure" }, { target_smiles: "CO" }, answer)).toBe("right");
  });
  it("nimmt die andere Grenzformel, wenn sie angegeben ist", () => {
    expect(check("CC1=CC=CC=C1C", "CC1=C(C)C=CC=C1")).toBe("wrong");
    expect(check("CC1=CC=CC=C1C", "CC1=C(C)C=CC=C1", { alternatives: ["CC1=CC=CC=C1C"] })).toBe("right");
  });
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
