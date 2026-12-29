import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE_LESSONS } from "../data/baseLessons";
import MoleculeBuilder from "./MoleculeBuilder";

const [methane, methanol, ethene] = BASE_LESSONS.map((lesson) => lesson.challenge);
const nativePointerEvent = window.PointerEvent;

beforeEach(() => {
  window.PointerEvent ??= window.MouseEvent;
});
afterEach(() => {
  window.PointerEvent = nativePointerEvent;
});

/** Baukasten mit einer Fläche von 700 × 500 px: Bildschirm- und Zeichenkoordinaten sind gleich. */
function setup(props) {
  const view = render(<MoleculeBuilder {...props} />);
  const canvas = view.container.querySelector("svg");
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 700, height: 500 });
  return { ...view, canvas, atoms: () => canvas.querySelectorAll("g[transform]"), sticks: () => canvas.querySelectorAll("line") };
}

function dragFromTray(name, to) {
  const well = screen.getByRole("button", { name: `${name} hinzufügen` });
  fireEvent.pointerDown(well, { clientX: 100, clientY: 600, pointerId: 1 });
  fireEvent.pointerMove(well, { clientX: to[0] - 5, clientY: to[1] - 5, pointerId: 1 });
  fireEvent.pointerMove(well, { clientX: to[0], clientY: to[1], pointerId: 1 });
  fireEvent.pointerUp(well, { clientX: to[0], clientY: to[1], pointerId: 1 });
  fireEvent.click(well, { detail: 1 }); // der Klick, den der Browser hinterherschickt
}

describe("Baukasten: Gesten", () => {
  it("steckt ein Atom an, das neben einem anderen losgelassen wird", () => {
    const { atoms, sticks } = setup({ challenge: methane });
    expect(atoms()).toHaveLength(1);
    dragFromTray("Wasserstoff", [460, 250]);
    expect(atoms()).toHaveLength(2);
    expect(sticks()).toHaveLength(1);
  });

  /** Antippen wie mit Maus oder Finger; ein Klick von der Tastatur trägt detail 0. */
  const tap = (name) => fireEvent.click(screen.getByRole("button", { name: `${name} hinzufügen` }), { detail: 1 });

  it("baut Methan mit vier Antippern und sagt, was noch fehlt", () => {
    const { sticks } = setup({ challenge: methane });
    expect(screen.getByText("Tippe unten auf ein Atom. Es fehlen 4 H.")).toBeInTheDocument();
    tap("Wasserstoff");
    expect(sticks()).toHaveLength(1);
    expect(screen.getByText("Es fehlen noch 3 H.")).toBeInTheDocument();
    for (let i = 0; i < 3; i++) tap("Wasserstoff");
    expect(sticks()).toHaveLength(4);
    expect(screen.getByText("Fertig? Dann lass es prüfen.")).toBeInTheDocument();
  });

  it("baut Methanol, ohne dass man ein Atom auswählen muss", () => {
    const { sticks } = setup({ challenge: methanol });
    tap("Sauerstoff");
    for (let i = 0; i < 4; i++) tap("Wasserstoff");
    expect(sticks()).toHaveLength(5);
    expect(screen.getByText("Fertig? Dann lass es prüfen.")).toBeInTheDocument();
  });

  it("weist auf die Doppelbindung hin, bevor die Wasserstoffe dran sind", () => {
    setup({ challenge: ethene });
    tap("Kohlenstoff");
    tap("Kohlenstoff");
    expect(screen.getByText("Tippe auf den Stab und mach daraus eine Doppelbindung.")).toBeInTheDocument();
  });

  it("legt nichts ab, wenn das Atom neben der Fläche losgelassen wird", () => {
    const { atoms } = setup({ challenge: methane });
    dragFromTray("Wasserstoff", [460, 620]);
    expect(atoms()).toHaveLength(1);
  });

  it("zeigt zwischen Nachbarn eine Rille, die sie beim Antippen verbindet", () => {
    const { sticks } = setup({ challenge: methanol });
    fireEvent.click(screen.getByRole("button", { name: "Sauerstoff hinzufügen" }));
    expect(sticks()).toHaveLength(0);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Kohlenstoff und Sauerstoff verbinden" }));
    expect(sticks()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Kohlenstoff und Sauerstoff verbinden" })).toBeNull();
  });

  it("nimmt den letzten Schritt mit Strg+Z zurück", () => {
    const { atoms, container } = setup({ challenge: methane });
    fireEvent.click(screen.getByRole("button", { name: "Wasserstoff hinzufügen" }));
    expect(atoms()).toHaveLength(2);
    fireEvent.keyDown(container.querySelector(".builder"), { key: "z", ctrlKey: true });
    expect(atoms()).toHaveLength(1);
  });

  it("lässt sich mit der Tastatur bedienen", () => {
    const { atoms, sticks } = setup({ challenge: methanol });
    fireEvent.click(screen.getByRole("button", { name: "Sauerstoff hinzufügen" }));
    fireEvent.click(screen.getByRole("button", { name: "Atome verbinden" }));
    fireEvent.keyDown(screen.getByRole("button", { name: /^Kohlenstoff, 0 von 4/ }), { key: "Enter" });
    fireEvent.keyDown(screen.getByRole("button", { name: /^Sauerstoff, 0 von 2/ }), { key: "Enter" });
    expect(sticks()).toHaveLength(1);

    const carbon = screen.getByRole("button", { name: /^Kohlenstoff, 1 von 4/ });
    const before = carbon.getAttribute("transform");
    fireEvent.keyDown(screen.getByRole("button", { name: /^Sauerstoff, 1 von 2/ }), { key: "Delete" });
    expect(atoms()).toHaveLength(1);
    fireEvent.keyDown(screen.getByRole("button", { name: /^Kohlenstoff, 0 von 4/ }), { key: "ArrowLeft" });
    expect(screen.getByRole("button", { name: /^Kohlenstoff, / }).getAttribute("transform")).not.toBe(before);
  });

  it("sagt, warum eine Bindung nicht geht", () => {
    setup({ challenge: methanol });
    fireEvent.click(screen.getByRole("button", { name: "Wasserstoff hinzufügen" }));
    fireEvent.click(screen.getByRole("button", { name: "Atome verbinden" }));
    fireEvent.click(screen.getByRole("button", { name: "Doppelbindung" }));
    fireEvent.pointerDown(screen.getByRole("button", { name: /^Kohlenstoff, / }));
    fireEvent.pointerDown(screen.getByRole("button", { name: /^Wasserstoff, / }));
    expect(screen.getByText("Wasserstoff hat nur eine Bindungsstelle.")).toBeInTheDocument();
  });
});

describe("Baukasten: Lektion", () => {
  it("legt in die Ablage, was das Ziel braucht, auch wenn die Lektion es vergessen hat", () => {
    setup({ challenge: { target_smiles: "CCl", target_atoms: [{ type: "carbon" }, { type: "halogen", symbol: "Cl" }], palette_atoms: [] } });
    expect(screen.getByRole("button", { name: "Chlor hinzufügen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" })).toBeInTheDocument();
  });

  it("macht mit einem Entwurf weiter und meldet Änderungen und Fortschritt", () => {
    const onChange = vi.fn();
    const onProgress = vi.fn();
    const draft = {
      atoms: [{ id: "a", type: "carbon", symbol: "C", x: 320, y: 240 }, { id: "b", type: "oxygen", symbol: "O", x: 440, y: 240 }],
      bonds: [{ atom1: "a", atom2: "b", order: 1 }],
    };
    const { atoms, sticks } = setup({ challenge: methanol, draft, onChange, onProgress });
    expect(atoms()).toHaveLength(2);
    expect(sticks()).toHaveLength(1);
    expect(onChange).not.toHaveBeenCalled();
    const start = onProgress.mock.lastCall[0];
    fireEvent.click(screen.getByRole("button", { name: "Wasserstoff hinzufügen" }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onProgress.mock.lastCall[0]).toBeGreaterThan(start);
  });
});
