import { describe, expect, it } from "vitest";
import { modelForChallenge, modelFromBoard } from "./moleculeModel";

const model = (smiles) => modelForChallenge({ target_smiles: smiles });

/** Alle Winkel um das erste Atom dieses Elements, aufsteigend, in Grad. */
function angles({ atoms, bonds }, type) {
  const centre = atoms.findIndex((atom) => atom.type === type);
  const arms = bonds
    .filter(({ a, b }) => a === centre || b === centre)
    .map(({ a, b }) => atoms[a === centre ? b : a].p.map((v, k) => v - atoms[centre].p[k]));
  return arms
    .flatMap((p, i) =>
      arms.slice(i + 1).map((q) => {
        const cos = p.reduce((sum, v, k) => sum + v * q[k], 0) / (Math.hypot(...p) * Math.hypot(...q));
        return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
      })
    )
    .sort((a, b) => a - b);
}

/** Jeder Winkel liegt nah an seinem Soll. */
function expectAngles(found, wanted, slack = 5) {
  expect(found).toHaveLength(wanted.length);
  found.forEach((angle, i) => expect(Math.abs(angle - wanted[i]), `${found.map(Math.round)}`).toBeLessThan(slack));
}

/** Diederwinkel p-a-b-q in Grad: 0 ist cis, 180 trans. */
function twist({ atoms }, p, a, b, q) {
  const at = (i) => atoms[i].p;
  const minus = (u, v) => u.map((x, k) => x - v[k]);
  const axis = minus(at(b), at(a));
  const l2 = axis.reduce((sum, x) => sum + x * x, 0);
  const across = (v) => {
    const t = v.reduce((sum, x, k) => sum + x * axis[k], 0) / l2;
    return v.map((x, k) => x - axis[k] * t);
  };
  const [u, v] = [across(minus(at(p), at(a))), across(minus(at(q), at(b)))];
  return (Math.acos(Math.max(-1, Math.min(1, u.reduce((s, x, k) => s + x * v[k], 0) / (Math.hypot(...u) * Math.hypot(...v))))) * 180) / Math.PI;
}

describe("Molekülgestalt", () => {
  it.each([
    ["Methan", "C", "carbon", Array(6).fill(109.5)],
    ["Wasser", "O", "oxygen", [104.5]],
    ["Ammoniak", "N", "nitrogen", [107, 107, 107]],
    ["Ethen", "C=C", "carbon", [120, 120, 120]],
    ["Benzol", "C1=CC=CC=C1", "carbon", [120, 120, 120]],
    ["Naphthalin", "C1=CC=C2C=CC=CC2=C1", "carbon", [120, 120, 120]],
    ["Kohlenstoffdioxid", "O=C=O", "carbon", [180]],
    ["Schwefelwasserstoff", "S", "sulfur", [92]],
    ["Phosphan", "P", "phosphorus", [93.5, 93.5, 93.5]],
    ["Phosphortrichlorid", "P(Cl)(Cl)Cl", "phosphorus", [100, 100, 100]],
    ["Schwefeldioxid", "O=S=O", "sulfur", [119]],
    ["Schwefeltrioxid", "O=S(=O)=O", "sulfur", [120, 120, 120]],
    ["Phosphorpentachlorid", "P(Cl)(Cl)(Cl)(Cl)Cl", "phosphorus", [90, 90, 90, 90, 90, 90, 120, 120, 120, 180]],
    ["Schwefelhexafluorid", "S(F)(F)(F)(F)(F)F", "sulfur", [...Array(12).fill(90), 180, 180, 180]],
    ["Schwefelsäure", "OS(=O)(=O)O", "sulfur", Array(6).fill(109.5)],
  ])("%s hat die richtigen Winkel", (_, smiles, type, wanted) => {
    expectAngles(angles(model(smiles), type), wanted, 6);
  });

  it("stellt Doppelbindungen ohne Zeichnung trans und im Ring cis", () => {
    expect(twist(model("CC=CC"), 0, 1, 2, 3)).toBeGreaterThan(160);
    expect(twist(model("C1CCCC=C1"), 3, 4, 5, 0)).toBeLessThan(40); // im Ring leicht verdrillt
  });

  it("übernimmt cis und trans aus der Zeichnung", () => {
    const carbon = (x, y) => ({ type: "carbon", x, y });
    const bonds = [{ a: 0, b: 1, order: 1 }, { a: 1, b: 2, order: 2 }, { a: 2, b: 3, order: 1 }];
    const drawn = (y) => modelFromBoard({ atoms: [carbon(0, 0), carbon(0, 120), carbon(120, 120), carbon(120, y)], bonds });
    expect(twist(drawn(0), 0, 1, 2, 3)).toBeLessThan(20);
    expect(twist(drawn(240), 0, 1, 2, 3)).toBeGreaterThan(160);
  });

  it("übernimmt cis auch, wenn alle Wasserstoffe gezeichnet sind", () => {
    const at = (type, x, y) => ({ type, x, y });
    const built = {
      atoms: [at("hydrogen", 0, 120), at("carbon", 80, 200), at("carbon", 200, 200), at("hydrogen", 280, 120), at("chlorine", 0, 280), at("chlorine", 280, 280)],
      bonds: [[0, 1, 1], [1, 2, 2], [3, 2, 1], [5, 2, 1], [4, 1, 1]].map(([a, b, order]) => ({ a, b, order })),
    };
    expect(twist(modelFromBoard(built), 4, 1, 2, 5)).toBeLessThan(20);
  });
});
