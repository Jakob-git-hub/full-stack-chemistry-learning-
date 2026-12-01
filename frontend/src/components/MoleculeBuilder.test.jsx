import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MoleculeBuilder from "./MoleculeBuilder";

const nativePointerEvent = window.PointerEvent;

beforeEach(() => {
  window.PointerEvent ??= window.MouseEvent;
});

afterEach(() => {
  window.PointerEvent = nativePointerEvent;
});

const challenge = {
  question: "Baue ein Kohlenstoffatom.",
  palette_atoms: [{ type: "carbon", symbol: "C", name: "Kohlenstoff" }],
};

describe("MoleculeBuilder mobile interactions", () => {
  it("uses a responsive canvas and touch-friendly atom controls", () => {
    const { container } = render(<MoleculeBuilder challenge={challenge} />);
    const canvas = container.querySelector("svg");

    expect(canvas).toHaveAttribute("viewBox", "0 0 700 500");
    expect(canvas).toHaveClass("w-full", "touch-none");
    expect(
      screen.getByRole("button", { name: "Kohlenstoff hinzufügen" })
    ).toBeInTheDocument();
  });

  it("drags atoms using scaled pointer coordinates", () => {
    const { container } = render(<MoleculeBuilder challenge={challenge} />);
    const canvas = container.querySelector("svg");
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 350,
      bottom: 250,
      width: 350,
      height: 250,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
    const atom = canvas.querySelector("g[transform]");
    expect(atom).not.toBeNull();
    fireEvent.pointerDown(atom, { pointerId: 1, clientX: 175, clientY: 125 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 200, clientY: 150 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });

    expect(atom).toHaveAttribute("transform", "translate(400,320)");
  });

  it("guides the user through selecting two atoms to create a bond", () => {
    const { container } = render(<MoleculeBuilder challenge={challenge} />);
    const canvas = container.querySelector("svg");
    const paletteButton = screen.getByRole("button", {
      name: "Kohlenstoff hinzufügen",
    });

    fireEvent.click(paletteButton);
    fireEvent.click(paletteButton);
    const [firstAtom, secondAtom] = canvas.querySelectorAll("g[transform]");
    const bondModeButton = screen.getByRole("button", { name: /Atome verbinden/ });

    fireEvent.click(bondModeButton);
    expect(bondModeButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Wähle zuerst ein Atom aus.")).toBeInTheDocument();

    fireEvent.pointerDown(firstAtom, { pointerId: 1 });
    expect(screen.getByText("Wähle jetzt das zweite Atom.")).toBeInTheDocument();

    fireEvent.pointerDown(secondAtom, { pointerId: 2 });
    expect(canvas.querySelectorAll("line")).toHaveLength(1);
    expect(bondModeButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Wähle zuerst ein Atom aus.")).toBeInTheDocument();
  });
});
