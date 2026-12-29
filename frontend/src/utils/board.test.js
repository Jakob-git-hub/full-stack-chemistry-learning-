import { describe, expect, it } from "vitest";
import {
  boardReducer, boundsOfView, holeAngles, initialBoard, isClosed, openSites, planDrop, possibleBonds, refuseBond, viewOf, WORLD,
} from "./board";

const bounds = boundsOfView(viewOf(WORLD));
const C = { type: "carbon", symbol: "C" };
const H = { type: "hydrogen", symbol: "H" };
const O = { type: "oxygen", symbol: "O" };
const add = (state, element, extra = {}) => boardReducer(state, { type: "add", element, bounds, ...extra });
const connect = (state, id1, id2, order = 1) => boardReducer(state, { type: "connect", id1, id2, order });
const at = (state, id) => state.atoms.find((atom) => atom.id === id);
const drop = (state, id, x, y) => boardReducer(state, { type: "drop", plan: planDrop(state, id, { x, y }, bounds) });

function methane() {
  let state = add(initialBoard({}), C);
  for (let i = 1; i <= 4; i++) state = connect(add(state, H), "atom-0", `atom-${i}`);
  return state;
}

describe("Arbeitsfläche", () => {
  it("setzt neue Atome um das letzte schwere Atom und nie außerhalb der Fläche", () => {
    let state = add(initialBoard({}), C);
    for (let i = 0; i < 16; i++) state = add(state, i % 3 ? H : C);
    state.atoms.forEach((atom) => {
      expect(atom.x).toBeGreaterThanOrEqual(bounds.left);
      expect(atom.x).toBeLessThanOrEqual(bounds.right);
      expect(atom.y).toBeGreaterThanOrEqual(bounds.top);
      expect(atom.y).toBeLessThanOrEqual(bounds.bottom);
    });
    const places = new Set(state.atoms.map((atom) => `${atom.x},${atom.y}`));
    expect(places.size).toBe(state.atoms.length);
    expect(state.bonds).toHaveLength(0);
  });

  it("steckt ein losgelassenes Atom an das nächste freie", () => {
    let state = add(add(initialBoard({}), C), O, { point: { x: 80, y: 80 } });
    expect(state.bonds).toHaveLength(0);
    const carbon = at(state, "atom-0");
    state = drop(state, "atom-1", carbon.x + 130, carbon.y + 10);
    expect(state.bonds).toEqual([{ atom1: "atom-0", atom2: "atom-1", order: 1 }]);
    expect(at(state, "atom-1")).toMatchObject({ x: carbon.x + 120, y: carbon.y });
  });

  it("nimmt ein Atom direkt aus der Ablage an", () => {
    const state = add(initialBoard({}), C);
    const { x, y } = state.atoms[0];
    const next = add(state, H, { point: { x: x - 100, y: y + 8 } });
    expect(next.bonds).toHaveLength(1);
    expect(next.atoms[1]).toMatchObject({ x: x - 120, y });
  });

  it("bewegt ein ganzes Bruchstück, zieht aber Randatome einzeln ab", () => {
    const state = methane();
    const before = at(state, "atom-0");
    const moved = drop(state, "atom-0", before.x + 80, before.y);
    state.atoms.forEach((atom) => {
      expect(at(moved, atom.id).x - atom.x).toBe(at(moved, "atom-0").x - before.x);
    });
    const pulled = drop(state, "atom-1", 60, 60);
    expect(pulled.bonds).toHaveLength(3);
    const nudged = drop(state, "atom-1", at(state, "atom-1").x + 30, at(state, "atom-1").y);
    expect(nudged.bonds).toHaveLength(4);
  });

  it("zeigt so viele Löcher, wie Bindungen fehlen", () => {
    const state = connect(add(add(initialBoard({}), C), O), "atom-0", "atom-1", 2);
    expect(openSites(at(state, "atom-0"), state.bonds)).toBe(2);
    expect(openSites(at(state, "atom-1"), state.bonds)).toBe(0);
    expect(holeAngles(at(state, "atom-0"), state.atoms, state.bonds)).toHaveLength(2);
    expect(isClosed(state)).toBe(false);
    expect(isClosed(methane())).toBe(true);
  });

  it("verweigert Bindungen, für die keine Stelle frei ist", () => {
    const state = add(methane(), H);
    expect(refuseBond("atom-0", "atom-5", 1, state)?.message).toBe("Kohlenstoff hat nur vier Bindungsstellen.");
    expect(refuseBond("atom-0", "atom-1", 1, state)).toBeNull();
    expect(refuseBond("atom-0", "atom-1", 2, state)?.message).toMatch(/Bindungsstelle/);
  });

  it("schlägt nur Nachbarn vor, nie zwei Wasserstoffe", () => {
    const state = add(add(add(initialBoard({}), C), H), H);
    expect(possibleBonds(state)).toEqual([
      { atom1: "atom-0", atom2: "atom-1" },
      { atom1: "atom-0", atom2: "atom-2" },
    ]);
  });

  it("macht jeden Schritt rückgängig, auch das Zurücksetzen", () => {
    const state = methane();
    const cleared = boardReducer(state, { type: "reset" });
    expect(cleared.atoms).toHaveLength(0);
    const back = boardReducer(cleared, { type: "undo" });
    expect(back.atoms).toHaveLength(5);
    expect(back.bonds).toHaveLength(4);
  });

  it("behält vorgegebene Atome beim Zurücksetzen", () => {
    const state = add(initialBoard({ preplaced: [{ type: "carbon", x: 350, y: 250 }] }), H);
    expect(boardReducer(state, { type: "reset" }).atoms).toHaveLength(1);
    expect(boardReducer(state, { type: "remove-atom", id: "pre-0" }).atoms).toHaveLength(2);
  });
});
