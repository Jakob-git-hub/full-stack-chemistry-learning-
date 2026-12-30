import { describe, expect, it } from "vitest";
import { KNOWN_MOLECULES } from "../data/knownMolecules";
import { FREE_PALETTE, nameOf, readMolecule } from "./freeMolecule";
import { fillHydrogens, sumFormula } from "./moleculeModel";
import { parseSmiles } from "./smilesUtils";

const graph = (smiles) => {
  const { atoms, bonds } = parseSmiles(smiles);
  return { atoms: atoms.map(({ type }, i) => ({ type, x: i * 120, y: (i % 2) * 80 })), bonds };
};
const digits = (formula) => formula.replace(/[₀-₉]/g, (d) => "₀₁₂₃₄₅₆₇₈₉".indexOf(d));
/** "H₂SO₄" → { H: 2, S: 1, O: 4 } */
const counts = (formula) =>
  [...digits(formula).matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce((all, [, symbol, n]) => ({ ...all, [symbol]: (all[symbol] ?? 0) + Number(n || 1) }), {});

describe("freier Baukasten", () => {
  it("bietet zehn Atomsorten an", () => {
    expect(FREE_PALETTE.map(({ symbol }) => symbol)).toEqual(["C", "H", "O", "N", "S", "P", "F", "Cl", "Br", "I"]);
  });

  it("ergänzt Wasserstoffe und nennt Name, Formel und molare Masse", () => {
    const found = readMolecule(graph("CCO"));
    expect(found).toMatchObject({ name: "Ethanol", formula: "C₂H₆O" });
    expect(found.mass).toBeCloseTo(46.069, 2);
    expect(found.model.atoms).toHaveLength(9);
    expect(readMolecule(graph("N"))).toMatchObject({ name: "Ammoniak", formula: "NH₃" });
    expect(readMolecule(graph("OS(=O)(=O)O")).mass).toBeCloseTo(98.07, 1);
  });

  it("nennt keinen Namen, wenn es keinen kennt", () => {
    expect(readMolecule(graph("ClC(Br)(I)F"))).toMatchObject({ name: null, formula: "CBrClFI" });
  });

  it("erkennt ein Molekül auch mit gezeichneten Wasserstoffen", () => {
    const { atoms, bonds } = graph("O");
    expect(readMolecule({ atoms: [...atoms, { type: "hydrogen", x: 0, y: 120 }], bonds: [...bonds, { a: 0, b: 1, order: 1 }] }).name).toBe("Wasser");
  });

  it("sagt, was noch fehlt", () => {
    expect(readMolecule({ atoms: [], bonds: [] }).problem).toMatch("leer");
    expect(readMolecule({ atoms: [{ type: "hydrogen", x: 0, y: 0 }], bonds: [] }).problem).toMatch("Wasserstoff");
    expect(readMolecule({ atoms: [...graph("C").atoms, ...graph("O").atoms], bonds: [] }).problem).toMatch("lose");
    expect(readMolecule(graph("C".repeat(25))).problem).toMatch("zu groß");
  });

  it("hat eine Namensliste ohne Dopplungen, deren Formeln stimmen", () => {
    expect(new Set(KNOWN_MOLECULES.map(([, name]) => name)).size).toBe(KNOWN_MOLECULES.length);
    KNOWN_MOLECULES.forEach(([smiles, name, formula]) => {
      const { atoms, bonds } = parseSmiles(smiles);
      const molecule = fillHydrogens(atoms, bonds);
      expect(nameOf(molecule)?.name).toBe(name);
      if (formula) expect([name, counts(formula)]).toEqual([name, counts(sumFormula(molecule.atoms))]);
    });
  });
});
