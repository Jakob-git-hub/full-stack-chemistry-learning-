import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SUBSTANCE_CLASSES } from "../../data/substanceClasses";
import Reference from "./Reference";

/** Hält wie App.jsx, was offen liegt. */
function Page() {
  const [state, setState] = useState({ tab: "elements", element: 6, draft: null, substance: null });
  return <Reference state={state} onChange={(change) => setState((last) => ({ ...last, ...change }))} />;
}

/** Tut so, als wäre der Bildschirm schmal: Keine Medienabfrage passt. */
const narrow = () => {
  window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
};

const cell = (name) => screen.getByRole("button", { name: new RegExp(`^${name},`) });
const search = (value) => fireEvent.change(screen.getByLabelText("Element suchen"), { target: { value } });

describe("Nachschlagen: Periodensystem", () => {
  afterEach(() => {
    delete window.matchMedia;
  });

  it("zeigt alle Elemente und die Angaben zum gewählten", () => {
    render(<Page />);
    expect(screen.getAllByRole("button", { name: /Ordnungszahl/ })).toHaveLength(118);
    fireEvent.click(cell("Chlor"));
    expect(cell("Chlor")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: "Chlor" })).toBeInTheDocument();
    expect(screen.getByText("35,45 g/mol")).toBeInTheDocument();
    expect(screen.getByText("3,16")).toBeInTheDocument();
    expect(screen.getByText("−1, +1, +3, +5, +7")).toBeInTheDocument();
    expect(screen.getByText("Halogen, Gruppe 17, Periode 3")).toBeInTheDocument();
  });

  it("wählt beim Suchen das passende Element und sagt, wenn es keins gibt", () => {
    render(<Page />);
    search("eis");
    expect(cell("Eisen")).toHaveAttribute("aria-pressed", "true");
    expect(cell("Chlor")).toHaveAttribute("data-faded");
    search("quatsch");
    expect(screen.getByRole("status")).toHaveTextContent("Kein Element passt zu „quatsch“.");
  });

  it("wandert mit den Pfeiltasten und überspringt Lücken", () => {
    render(<Page />);
    fireEvent.click(cell("Wasserstoff"));
    fireEvent.keyDown(cell("Wasserstoff"), { key: "ArrowRight" });
    expect(cell("Helium")).toHaveFocus();
    fireEvent.keyDown(cell("Helium"), { key: "ArrowDown" });
    expect(cell("Neon")).toHaveFocus();
    expect(cell("Neon")).toHaveAttribute("tabindex", "0");
    expect(screen.getAllByRole("button", { name: /Ordnungszahl/ }).filter((node) => node.tabIndex === 0)).toHaveLength(1);
  });

  it("zeigt schmal nur die Hauptgruppen, bis jemand ein anderes Element sucht", () => {
    narrow();
    render(<Page />);
    expect(screen.getAllByRole("button", { name: /Ordnungszahl/ })).toHaveLength(50);
    search("Fe");
    expect(cell("Eisen")).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByRole("group", { name: "Zeigen" })).getByRole("button", { name: "Alle Elemente" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Nachschlagen: Molekülbaukasten", () => {
  const openBuilder = () => fireEvent.click(screen.getByRole("tab", { name: "Molekülbaukasten" }));
  const add = (name) => fireEvent.click(screen.getByRole("button", { name: `${name} hinzufügen` }), { detail: 1 });
  const show = () => fireEvent.click(screen.getByRole("button", { name: "In 3D ansehen" }));
  const atoms = () => screen.getAllByRole("button", { name: /Bindungsstellen besetzt/ });

  it("zeigt ein frei gebautes Molekül im Raum und kommt zur Zeichnung zurück", () => {
    render(<Page />);
    openBuilder();
    add("Kohlenstoff");
    add("Sauerstoff");
    show();
    expect(screen.getByRole("heading", { name: "Methanol" })).toBeInTheDocument();
    expect(screen.getByText("CH₄O")).toBeInTheDocument();
    expect(screen.getByText("32,04 g/mol")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Weiterbauen" }));
    expect(atoms()).toHaveLength(2);
    add("Kohlenstoff");
    expect(atoms()).toHaveLength(3);
  });

  it("erklärt, warum es noch nichts zu zeigen gibt", () => {
    render(<Page />);
    openBuilder();
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Die Fläche ist noch leer.");
  });

  it("behält die Zeichnung beim Wechsel des Reiters", () => {
    render(<Page />);
    openBuilder();
    add("Stickstoff");
    fireEvent.click(screen.getByRole("tab", { name: "Periodensystem" }));
    openBuilder();
    expect(atoms()).toHaveLength(1);
  });
});

describe("Nachschlagen: Stoffklassen", () => {
  const openSubstances = () => fireEvent.click(screen.getByRole("tab", { name: "Stoffklassen" }));
  const pick = (name) => fireEvent.click(screen.getByRole("button", { name }));
  const openInBuilder = () => fireEvent.click(screen.getByRole("button", { name: "Im Baukasten öffnen" }));
  const atoms = () => screen.getAllByRole("button", { name: /Bindungsstellen besetzt/ });
  const ester = SUBSTANCE_CLASSES.find((item) => item.id === "ester");

  it("zeigt 14 Stoffklassen zum Auswählen", () => {
    render(<Page />);
    openSubstances();
    expect(within(screen.getByRole("group", { name: "Stoffklasse wählen" })).getAllByRole("button")).toHaveLength(14);
  });

  it("zeigt zur gewählten Klasse Benennung und Reaktionen", () => {
    render(<Page />);
    openSubstances();
    pick("Ester");
    expect(screen.getByRole("button", { name: "Ester" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(ester.naming)).toBeInTheDocument();
    ester.reactions.forEach((reaction) => expect(screen.getByText(reaction)).toBeInTheDocument());
  });

  it("öffnet das Beispiel im Baukasten mit den Atomen darauf", () => {
    render(<Page />);
    openSubstances();
    pick("Alkohole");
    openInBuilder();
    expect(screen.getByRole("tab", { name: "Molekülbaukasten" })).toHaveAttribute("aria-selected", "true");
    expect(atoms()).toHaveLength(3);
  });

  it("fragt vor dem Ersetzen einer Zeichnung, und Abbrechen lässt sie stehen", async () => {
    render(<Page />);
    openSubstances();
    pick("Alkohole");
    openInBuilder();
    openSubstances();
    openInBuilder();
    expect(screen.getByRole("dialog", { name: "Zeichnung ersetzen?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("tab", { name: "Stoffklassen" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Molekülbaukasten" }));
    expect(atoms()).toHaveLength(3);
  });

  it("ersetzt die Zeichnung nach der Rückfrage und gibt dem Reiter den Fokus", () => {
    render(<Page />);
    openSubstances();
    pick("Alkohole");
    openInBuilder();
    openSubstances();
    pick("Ester");
    openInBuilder();
    fireEvent.click(screen.getByRole("button", { name: "Zeichnung ersetzen" }));
    expect(atoms()).toHaveLength(ester.example.sketch.atoms.length);
    expect(screen.getByRole("tab", { name: "Molekülbaukasten" })).toHaveFocus();
  });
});
