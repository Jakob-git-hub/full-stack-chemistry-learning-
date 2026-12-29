import { describe, expect, it } from "vitest";
import { modelForChallenge } from "./moleculeModel";
import { blend, combine, fromMatrix, ringsOf, toMatrix, turn, unfold } from "./unfold";

const close = (a, b) => a.forEach((value, i) => expect(value).toBeCloseTo(b[i], 5));
const METHANE = {
  atoms: [
    { type: "hydrogen", x: 400, y: 180 }, { type: "carbon", x: 400, y: 300 }, { type: "hydrogen", x: 520, y: 300 },
    { type: "hydrogen", x: 400, y: 420 }, { type: "hydrogen", x: 280, y: 300 },
  ],
  bonds: [{ a: 1, b: 0, order: 1 }, { a: 1, b: 2, order: 1 }, { a: 1, b: 3, order: 1 }, { a: 1, b: 4, order: 1 }],
};

describe("unfold", () => {
  it("rechnet Drehungen ohne Verlust um, auch halbe", () => {
    [turn([0, 1, 0], 1.1), turn([1, 0, 0], Math.PI), turn([0, 1, 0], Math.PI), turn([1, 2, 3], Math.PI - 1e-4)].forEach((q) =>
      close(toMatrix(fromMatrix(toMatrix(q))), toMatrix(q))
    );
  });

  it("überblendet zwischen zwei Lagen", () => {
    const [from, to] = [turn([0, 1, 0], 0.2), turn([0, 1, 0], 1.2)];
    close(toMatrix(blend(from, to, 0.5)), toMatrix(turn([0, 1, 0], 0.7)));
    close(toMatrix(blend(from, to, 1)), toMatrix(to));
    close(toMatrix(combine(turn([0, 1, 0], 1), from)), toMatrix(to));
  });

  it("ordnet jedem Atom des Modells genau ein gebautes desselben Elements zu", () => {
    const model = modelForChallenge({ target_smiles: "C" });
    const { index, scale } = unfold(model, METHANE);
    expect([...index].sort()).toEqual([0, 1, 2, 3, 4]);
    index.forEach((j, i) => expect(METHANE.atoms[j].type).toBe(model.atoms[i].type));
    // Flach stehen die Bindungen 120 px auseinander, im Raum 1,08 Å.
    expect(scale).toBeGreaterThan(90);
    expect(scale).toBeLessThan(170);
  });

  it("achtet auf Bindungen und nennt nicht gebaute Wasserstoffe", () => {
    const model = modelForChallenge({ target_smiles: "C=O" });
    const built = { atoms: [{ type: "oxygen", x: 0, y: 0 }, { type: "carbon", x: 120, y: 0 }], bonds: [{ a: 0, b: 1, order: 2 }] };
    const { index } = unfold(model, built);
    model.atoms.forEach(({ type }, i) => expect(index[i]).toBe({ oxygen: 0, carbon: 1, hydrogen: -1 }[type]));
    expect(unfold(model, { ...built, bonds: [{ a: 0, b: 1, order: 1 }] })).toBeNull();
    expect(unfold(model, null)).toBeNull();
  });

  it("öffnet sich von der Mitte nach außen", () => {
    const model = modelForChallenge({ target_smiles: "CC(C)(C)C" });
    const rings = ringsOf(model);
    expect(Math.max(...rings)).toBe(2);
    expect(rings.filter((ring) => ring === 0)).toHaveLength(1);
  });
});
