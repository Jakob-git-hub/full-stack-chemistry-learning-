// ---------------------------------------------------------------------------
// Legt ein vorgezeichnetes Molekül auf die Fläche des freien Baukastens.
// ---------------------------------------------------------------------------
import { CENTER, GRID } from "./board";
import { ELEMENTS } from "./elements";

/** Zeichnung im Format, das MoleculeBuilder als draft erwartet. Wasserstoffe ergänzt der Baukasten selbst. */
export function boardFromSketch({ atoms, bonds }) {
  const idOf = (i) => `atom-${i}`;
  return {
    atoms: atoms.map(([type, x, y], i) => ({ id: idOf(i), type, symbol: ELEMENTS[type].symbol, x: CENTER.x + x * GRID, y: CENTER.y + y * GRID })),
    bonds: bonds.map(([a, b, order]) => ({ atom1: idOf(a), atom2: idOf(b), order })),
  };
}
