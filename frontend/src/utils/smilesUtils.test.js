import { describe, expect, it } from "vitest";
import { moleculesAreIsomorphic, parseSmiles } from "./smilesUtils";

const bondOrders = (graph) => graph.bonds.map((bond) => [bond.a, bond.b, bond.order]);

describe("parseSmiles", () => {
  it("parst eine Dreifachbindung (C#C)", () => {
    const graph = parseSmiles("C#C");

    expect(graph.atoms.map((atom) => atom.type)).toEqual(["carbon", "carbon"]);
    expect(bondOrders(graph)).toEqual([[0, 1, 3]]);
  });

  it("parst Chlor als eigenes Halogen-Atom (CCl)", () => {
    const graph = parseSmiles("CCl");

    expect(graph.atoms.map((atom) => [atom.symbol, atom.type])).toEqual([
      ["C", "carbon"],
      ["Cl", "halogen"],
    ]);
    expect(bondOrders(graph)).toEqual([[0, 1, 1]]);
  });

  it("parst Brom als eigenes Halogen-Atom (CBr)", () => {
    const graph = parseSmiles("CBr");

    expect(graph.atoms.map((atom) => [atom.symbol, atom.type])).toEqual([
      ["C", "carbon"],
      ["Br", "halogen"],
    ]);
    expect(bondOrders(graph)).toEqual([[0, 1, 1]]);
  });

  it("parst F und I als Halogene", () => {
    const graph = parseSmiles("FCI");

    expect(graph.atoms.map((atom) => atom.type)).toEqual(["halogen", "carbon", "halogen"]);
    expect(graph.atoms.map((atom) => atom.symbol)).toEqual(["F", "C", "I"]);
  });

  it("liest das Bindungssymbol vor einer Ringziffer (C=1CCCCC=1)", () => {
    const graph = parseSmiles("C=1CCCCC=1");

    expect(graph.atoms).toHaveLength(6);
    expect(graph.bonds).toHaveLength(6);
    expect(bondOrders(graph)).toContainEqual([0, 5, 2]);
    expect(graph.bonds.filter((bond) => bond.order === 2)).toHaveLength(1);
  });

  it("nimmt die Bindungsart am schließenden Ringsymbol, wenn die Öffnung keine hat (C1CCCCC=1)", () => {
    const graph = parseSmiles("C1CCCCC=1");

    expect(graph.atoms).toHaveLength(6);
    expect(bondOrders(graph)).toContainEqual([0, 5, 2]);
  });

  it("parst Cyclohexan (C1CCCCC1) mit sechs Einfachbindungen", () => {
    const graph = parseSmiles("C1CCCCC1");

    expect(graph.atoms).toHaveLength(6);
    expect(graph.bonds).toHaveLength(6);
    expect(graph.bonds.every((bond) => bond.order === 1)).toBe(true);
  });

  it("parst Ethanol (CCO) unverändert", () => {
    const graph = parseSmiles("CCO");

    expect(graph.atoms.map((atom) => atom.type)).toEqual(["carbon", "carbon", "oxygen"]);
    expect(bondOrders(graph)).toEqual([
      [0, 1, 1],
      [1, 2, 1],
    ]);
  });

  it("wirft bei unbekannten Elementen einen Fehler", () => {
    expect(() => parseSmiles("CCo")).toThrow();
    expect(() => parseSmiles("CX")).toThrow();
  });
});

describe("moleculesAreIsomorphic mit Halogenen", () => {
  it("unterscheidet Chlor und Brom am gleichen Gerüst", () => {
    const target = parseSmiles("CCl");
    const userAtoms = [
      { id: "a", type: "carbon", symbol: "C" },
      { id: "b", type: "halogen", symbol: "Br" },
    ];
    const userBonds = [{ a: 0, b: 1, order: 1 }];

    expect(
      moleculesAreIsomorphic(userAtoms, userBonds, target.atoms, target.bonds)
    ).toBe(false);
  });

  it("akzeptiert das passende Halogen", () => {
    const target = parseSmiles("CCl");
    const userAtoms = [
      { id: "a", type: "carbon", symbol: "C" },
      { id: "b", type: "halogen", symbol: "Cl" },
    ];
    const userBonds = [{ a: 0, b: 1, order: 1 }];

    expect(
      moleculesAreIsomorphic(userAtoms, userBonds, target.atoms, target.bonds)
    ).toBe(true);
  });
});
