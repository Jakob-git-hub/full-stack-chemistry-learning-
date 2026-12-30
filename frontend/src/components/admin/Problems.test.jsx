import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import Problems from "./Problems";
import { deleteProblem, fetchAllProblems, importProblem, publishProblem } from "../../services/olympiadApi";

vi.mock("../../services/olympiadApi", () => ({
  fetchAllProblems: vi.fn(),
  importProblem: vi.fn(),
  publishProblem: vi.fn(),
  deleteProblem: vi.fn(),
}));

const topic = "o-gruppen";
const problem = {
  id: "g1", title: "Ammoniaksynthese", area: "physikalisch", minutes: 20, points: 10.5, status: "draft",
  content: {
    intro: "Stickstoff und Wasserstoff reagieren.",
    parts: [
      { id: "a", type: "equation", points: 2, topic, prompt: "Stelle die Gleichung auf." },
      { id: "b", type: "number", points: 3, topic, prompt: "Wie viel Ammoniak?", unit: "mol", carry: "Weiter mit: 0,25 mol" },
      { id: "c", type: "choice", points: 1.5, topic, prompt: "Was stimmt?", multiple: true, options: [{ id: "1", text: "exotherm" }, { id: "2", text: "endotherm" }] },
      { id: "d", type: "self", points: 3, topic, prompt: "Begründe." },
      { id: "e", type: "structure", points: 1, topic, prompt: "Baue Ethanol." },
    ],
  },
  solution: {
    a: { equation: "N2 + 3 H2 -> 2 NH3", explanation: "Atome zählen." },
    b: { value: 0.25, tolerance: 0.02, carried: 0.3, explanation: "n = m / M" },
    c: { correct: ["1"], explanation: "Es wird Wärme frei." },
    d: { checklist: [{ text: "Druck genannt", points: 1 }, { text: "Teilchenzahl genannt", points: 2 }], explanation: "Le Chatelier" },
    e: { target_smiles: "CCO", explanation: "Zwei Kohlenstoffe." },
  },
};
const broken = { ...problem, id: "g2", title: "Kaputt", solution: { ...problem.solution, a: { equation: "N2 + 3 H2", explanation: "x" } } };

const openPreview = async (title) => {
  const card = (await screen.findByRole("heading", { name: title })).closest("article");
  fireEvent.click(within(card).getByRole("button", { name: "Vorschau" }));
  return screen.findByRole("dialog");
};

describe("Olympiade-Aufgaben in der Redaktion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project");
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchAllProblems.mockResolvedValue([problem, broken]);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("zeigt je Teilaufgabe Text, Punkte, Lösung und Lösungsweg", async () => {
    render(<Problems />);
    const dialog = within(await openPreview("Ammoniaksynthese"));
    for (const text of ["Stelle die Gleichung auf.", "N₂ + 3 H₂ → 2 NH₃", "Atome zählen.", "0,25 mol", "Weiter mit: 0,25 mol", "Druck genannt", "Le Chatelier", "CCO"]) {
      expect(dialog.getByText(text)).toBeInTheDocument();
    }
    expect(dialog.getByText("± 2 % · mit dem Ersatzwert: 0,3 mol")).toBeInTheDocument();
    expect(dialog.getByText("exotherm").closest("li")).toHaveTextContent("richtig");
    expect(dialog.getByText("endotherm").closest("li")).not.toHaveTextContent("richtig");
    expect(dialog.getByText(/1,5 Punkte · Ankreuzen/)).toBeInTheDocument();
  });

  it("veröffentlicht nach der Vorschau", async () => {
    publishProblem.mockResolvedValue({});
    render(<Problems />);
    const dialog = await openPreview("Ammoniaksynthese");
    fetchAllProblems.mockResolvedValue([{ ...problem, status: "published" }]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Aufgabe veröffentlichen" }));
    await waitFor(() => expect(within(screen.getByRole("region", { name: "Veröffentlicht" })).getByText("Ammoniaksynthese")).toBeInTheDocument());
    expect(publishProblem).toHaveBeenCalledWith("g1");
  });

  it("sperrt das Veröffentlichen und nennt den Grund, wenn die Lösung nicht aufgeht", async () => {
    render(<Problems />);
    const dialog = within(await openPreview("Kaputt"));
    expect(dialog.getByText(/^a\) Die eigene Lösung erreicht nur 0 von 2 Punkten/)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Aufgabe veröffentlichen" })).toBeDisabled();
  });

  it("übersteht eine unlesbare Aufgabe", async () => {
    fetchAllProblems.mockResolvedValue([{ ...problem, content: null, solution: null }]);
    render(<Problems />);
    const dialog = within(await openPreview("Ammoniaksynthese"));
    expect(dialog.getByText("Der gespeicherte Text ist nicht lesbar.")).toBeInTheDocument();
  });

  it("zeigt beim Import jede Fehlerzeile und behält das JSON", async () => {
    importProblem.mockRejectedValue(new Error("Teilaufgabe b, Lösung: fehlt"));
    render(<Problems />);
    fireEvent.change(await screen.findByLabelText("JSON einfügen"), { target: { value: "{}" } });
    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf speichern" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Teilaufgabe b, Lösung: fehlt");
    expect(screen.getByLabelText("JSON einfügen")).toHaveValue("{}");
  });

  it("fragt vor dem Löschen nach", async () => {
    deleteProblem.mockResolvedValue({});
    render(<Problems />);
    fireEvent.click(await screen.findByRole("button", { name: "Aufgabe Kaputt löschen" }));
    expect(deleteProblem).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Aufgabe löschen" }));
    await waitFor(() => expect(deleteProblem).toHaveBeenCalledWith("g2"));
  });

  it("bietet nach einem Fehler neues Laden an", async () => {
    fetchAllProblems.mockRejectedValueOnce(new Error("weg"));
    render(<Problems />);
    fireEvent.click(await screen.findByRole("button", { name: "Neu laden" }));
    expect(await screen.findByText("Ammoniaksynthese")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("braucht Appwrite", () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "");
    render(<Problems />);
    expect(screen.getByText(/Im Demo-Modus nicht verfügbar/)).toBeInTheDocument();
    expect(fetchAllProblems).not.toHaveBeenCalled();
  });
});
