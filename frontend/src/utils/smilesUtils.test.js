import { describe, expect, it } from "vitest";
import { parseSmiles } from "./smilesUtils";

describe("parseSmiles", () => {
  it("übernimmt das Bindungssymbol vor einem Ringschluss (C=1CCCCC=1)", () => {
    let result;
    expect(() => {
      result = parseSmiles("C=1CCCCC=1");
    }).not.toThrow();

    expect(result.atoms).toHaveLength(6);
    expect(result.bonds).toContainEqual(
      expect.objectContaining({ a: 0, b: 5, order: 2 })
    );
  });

  it.each(["C1CCCCC=1", "C=1CCCCC1", "C-1CCCCC-1"])("liest das Bindungssymbol an nur einer oder beiden Ringziffern (%s)", (smiles) => {
    const { bonds } = parseSmiles(smiles);

    expect(bonds).toContainEqual({ a: 0, b: 5, order: smiles.includes("=") ? 2 : 1 });
  });

  it("parst einen einfachen Ring ohne Bindungssymbole (C1CCCCC1)", () => {
    const { atoms, bonds } = parseSmiles("C1CCCCC1");

    expect(atoms).toHaveLength(6);
    expect(bonds).toHaveLength(6);
    expect(bonds.every((bond) => bond.order === 1)).toBe(true);
  });

  it("parst eine Doppelbindung ohne Ring (C=CC)", () => {
    const { atoms, bonds } = parseSmiles("C=CC");

    expect(atoms).toHaveLength(3);
    expect(bonds).toEqual([
      { a: 0, b: 1, order: 2 },
      { a: 1, b: 2, order: 1 },
    ]);
  });

  it("parst Benzol in Kekulé-Schreibweise (C1=CC=CC=C1)", () => {
    const { atoms, bonds } = parseSmiles("C1=CC=CC=C1");

    expect(atoms).toHaveLength(6);
    expect(bonds).toHaveLength(6);
    expect(bonds.filter((bond) => bond.order === 2)).toHaveLength(3);
  });

  it("wirft bei einer offenen Bindung am Ende (C=)", () => {
    expect(() => parseSmiles("C=")).toThrow();
  });
});
