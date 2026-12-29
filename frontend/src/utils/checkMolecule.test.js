import { describe, expect, it } from "vitest";
import { BASE_LESSONS } from "../data/baseLessons";
import { checkMolecule } from "./checkMolecule";
import { modelForChallenge, moleculeFromChallenge } from "./moleculeModel";
import { countAtomsByType } from "./formatUtils";
import { teaser, displaySize, parseTheory } from "./labels";

/** "C H H" plus "0-1 0=2" → { atoms, bonds } */
const TYPES = { C: "carbon", H: "hydrogen", O: "oxygen", N: "nitrogen", X: "halogen" };
function build(atoms, bonds = "") {
  return {
    atoms: atoms.split(" ").map((symbol, id) => ({ id: String(id), type: TYPES[symbol], x: 0, y: 0 })),
    bonds: bonds.split(" ").filter(Boolean).map((text) => {
      const [, atom1, sign, atom2] = /^(\d+)([-=#])(\d+)$/.exec(text);
      return { atom1, atom2, order: { "-": 1, "=": 2, "#": 3 }[sign] };
    }),
  };
}
const [methane, methanol, ethene] = BASE_LESSONS.map((lesson) => lesson.challenge);

describe("Prüfung mit Begründung", () => {
  it("nimmt die drei Grundlektionen an", () => {
    expect(checkMolecule(build("C H H H H", "0-1 0-2 0-3 0-4"), methane).correct).toBe(true);
    expect(checkMolecule(build("C O H H H H", "0-1 0-2 0-3 0-4 1-5"), methanol).correct).toBe(true);
    expect(checkMolecule(build("C C H H H H", "0=1 0-2 0-3 1-4 1-5"), ethene).correct).toBe(true);
  });

  it("sagt, was fehlt", () => {
    expect(checkMolecule(build("C H H", "0-1 0-2"), methane).reason).toBe("Es fehlen noch zwei Wasserstoffe.");
    expect(checkMolecule(build("C H H H H"), methane).reason).toMatch(/lose nebeneinander/);
    expect(checkMolecule(build("C H H H H", "0-1 0-2 0-3"), methane)).toMatchObject({
      reason: "Ein Wasserstoff ist noch nicht verbunden.",
      atoms: ["4"],
    });
    expect(checkMolecule(build("C O H H H H", "0-1 0-2 0-3 0-4"), methanol).reason).toMatch(/noch nicht verbunden/);
    expect(checkMolecule(build("C C H H H H", "0-1 0-2 0-3 1-4 1-5"), ethene).reason).toMatch(/falsche Stärke/);
    expect(checkMolecule({ atoms: [], bonds: [] }, methane).reason).toMatch(/noch leer/);
  });

  it("erkennt Isomere", () => {
    const ethanol = { target_smiles: "CCO", target_atoms: build("C C O").atoms, target_bonds: 2 };
    expect(checkMolecule(build("C O C", "0-1 1-2"), ethanol).reason).toMatch(/falschen Reihenfolge/);
  });

  it("nimmt bei Lektionen mit reiner SMILES das volle Molekül und das Gerüst an, nichts dazwischen", () => {
    const water = { target_smiles: "O" };
    expect(checkMolecule(build("O H H", "0-1 0-2"), water).correct).toBe(true);
    expect(checkMolecule(build("O"), water).correct).toBe(true);
    expect(checkMolecule(build("O H", "0-1"), water)).toMatchObject({ correct: false, atoms: ["0"] });
    expect(checkMolecule(build("C H H H H", "0-1 0-2 0-3 0-4"), water).correct).toBe(false);
  });

  it("behandelt das allgemeine Halogen des Generators wie das Element der SMILES", () => {
    const target = { target_smiles: "CCl", target_atoms: build("C X H H H").atoms, target_bonds: 4 };
    expect(checkMolecule(build("C X H H H", "0-1 0-2 0-3 0-4"), target).correct).toBe(true);
  });
});

describe("Räumliches Modell", () => {
  it("stimmt mit Atomen und Bindungen der Grundlektionen überein", () => {
    for (const { challenge } of BASE_LESSONS) {
      const graph = moleculeFromChallenge(challenge);
      expect(countAtomsByType(graph.atoms)).toEqual(countAtomsByType(challenge.target_atoms));
      expect(graph.bonds.reduce((sum, bond) => sum + bond.order, 0)).toBe(challenge.target_bonds);
      expect(modelForChallenge(challenge).outline.d).toMatch(/^M/);
    }
  });

  it("öffnet Methan zum Tetraeder", () => {
    const { atoms } = modelForChallenge(methane);
    const [c, ...h] = atoms.map((atom) => atom.p);
    const arm = (p) => p.map((v, i) => v - c[i]);
    const [a, b] = [arm(h[0]), arm(h[1])];
    const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
    expect((Math.acos(dot / (Math.hypot(...a) * Math.hypot(...b))) * 180) / Math.PI).toBeCloseTo(109.5, 0);
  });

  it("liefert null, wenn die SMILES nicht lesbar ist", () => {
    expect(modelForChallenge({ target_smiles: "((" })).toBeNull();
  });
});

describe("Texte", () => {
  it("kürzt den ersten Satz um Name und Formel", () => {
    expect(teaser(BASE_LESSONS[0].theory, "Methan")).toBe("Das einfachste Alkan.");
    expect(teaser("Alkane reagieren träge. Mehr dazu.", "Methan")).toBe("Alkane reagieren träge.");
  });
  it("trennt den Wissenshinweis sauber ab", () => {
    const [text, fact] = parseTheory(BASE_LESSONS[0].theory);
    expect(text.type).toBe("text");
    expect(fact).toEqual({ type: "fact", text: "Methan ist der Hauptbestandteil von Erdgas und ein starkes Treibhausgas." });
  });
  it("macht lange Titel kleiner als kurze", () => {
    expect(displaySize("Methan")).toContain("7.00rem");
    expect(displaySize("Nukleophile Substitution am gesättigten Kohlenstoffatom")).toContain("2.94rem");
  });
});
