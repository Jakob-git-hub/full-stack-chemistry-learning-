import { describe, expect, it } from "vitest";
import { CENTER } from "../utils/board";
import { nameOf } from "../utils/freeMolecule";
import { modelForChallenge, modelFromBoard } from "../utils/moleculeModel";
import { boardFromSketch } from "../utils/sketch";
import { moleculesAreIsomorphic, parseSmiles } from "../utils/smilesUtils";
import { SUBSTANCE_CLASSES } from "./substanceClasses";

/** Zeichnung mit Bindungen als Platznummern, wie der Baukasten sie zum Ansehen weitergibt. */
function graphOf({ sketch }) {
  const { atoms, bonds } = boardFromSketch(sketch);
  const place = new Map(atoms.map(({ id }, i) => [id, i]));
  return { atoms, bonds: bonds.map(({ atom1, atom2, order }) => ({ a: place.get(atom1), b: place.get(atom2), order })) };
}

describe("Stoffklassen", () => {
  it("hat jede Klasse genau einmal und vollständig", () => {
    expect(new Set(SUBSTANCE_CLASSES.map(({ id }) => id)).size).toBe(SUBSTANCE_CLASSES.length);
    for (const item of SUBSTANCE_CLASSES) {
      for (const key of ["name", "group", "pattern", "naming", "traits"]) expect(item[key], `${item.id}: ${key}`).toBeTruthy();
      expect(item.reactions.length).toBeGreaterThan(0);
    }
  });

  it.each(SUBSTANCE_CLASSES.map((item) => [item.name, item.example]))("%s: Zeichnung, SMILES und Name sind dasselbe Molekül", (_, example) => {
    const drawn = graphOf(example);
    const target = parseSmiles(example.smiles);
    expect(moleculesAreIsomorphic(drawn.atoms, drawn.bonds, target.atoms, target.bonds)).toBe(true);
    expect(nameOf(modelFromBoard(drawn))?.name).toBe(example.name);
    // Ohne Modell zeigte die Seite still eine beliebige Ersatzform.
    expect(modelForChallenge({ target_smiles: example.smiles })).toBeTruthy();
  });

  it.each(SUBSTANCE_CLASSES.map((item) => [item.name, item.example]))("%s: passt auf die Fläche eines Telefons", (_, example) => {
    const { atoms } = boardFromSketch(example.sketch);
    for (const atom of atoms) {
      expect(Math.abs(atom.x - CENTER.x)).toBeLessThanOrEqual(120);
      expect(Math.abs(atom.y - CENTER.y)).toBeLessThanOrEqual(160);
    }
    atoms.forEach((a, i) => atoms.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(72)));
  });
});
