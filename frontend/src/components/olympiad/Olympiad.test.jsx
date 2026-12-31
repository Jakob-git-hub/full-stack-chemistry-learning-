import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import Olympiad from "./Olympiad";
import { CURRICULUM } from "../../data/curriculum";
import { DEMO_PROBLEM } from "../../data/olympiadDemo";
import { olympiadDemo } from "../../services/olympiadDemo";
import { selfCheck } from "../../utils/grading";

const ID = DEMO_PROBLEM.id;
const part = (id) => screen.getByRole("region", { name: `${id})` });
const type = (id, label, value) => fireEvent.change(within(part(id)).getByLabelText(label), { target: { value } });
const show = (props) => {
  const handlers = { onOpen: vi.fn(), onBack: vi.fn(), onHandedIn: vi.fn(), onRegister: vi.fn(), onLogin: vi.fn() };
  return { ...handlers, ...render(<Olympiad source={olympiadDemo} problemId={null} {...handlers} {...props} />) };
};
const solve = async () => {
  await screen.findByRole("button", { name: "Abgeben" });
  type("b", "Deine Gleichung", "CH3COOH + NaOH -> CH3COONa + H2O");
  type("c", "Deine Zahl", "0,84");
  type("d", "Deine Zahl", "4,99");
  type("f", "Deine Antwort", "Essigsäure-Ester");
  fireEvent.click(within(part("e")).getByRole("checkbox", { name: /Phenolphthalein/ }));
};
const handIn = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Abgeben" }));
  fireEvent.click(await screen.findByRole("button", { name: "Trotzdem abgeben" }));
  return screen.findByRole("heading", { name: /von 16 Punkte/ });
};

describe("Olympiade", () => {
  beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("die Demo-Aufgabe erreicht mit ihrer eigenen Lösung die volle Punktzahl", () => {
    const { content, solution, points, topics } = DEMO_PROBLEM;
    expect(selfCheck(content, solution, new Set(CURRICULUM.map(({ id }) => id)))).toEqual([]);
    expect(content.parts.reduce((sum, item) => sum + item.points, 0)).toBe(points);
    expect(new Set(content.parts.map(({ topic }) => topic))).toEqual(new Set(topics));
  });

  it("lädt Gäste ein, statt Aufgaben zu zeigen", () => {
    const { onRegister } = show({ source: null });
    fireEvent.click(screen.getByRole("button", { name: "Account erstellen" }));
    expect(onRegister).toHaveBeenCalled();
    expect(screen.queryByText("Einzeln üben")).not.toBeInTheDocument();
  });

  it("zeigt in der Liste, wie weit man ist", async () => {
    const { onOpen, unmount } = show();
    const row = await screen.findByRole("button", { name: /Wie sauer ist Essig/ });
    expect(row).toHaveTextContent("Analytik und Spektroskopie · 16 Punkte · 20 Minuten");
    expect(row).toHaveTextContent("noch offen");
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledWith(ID);
    unmount();

    const { id } = await olympiadDemo.start(ID);
    const second = show();
    expect(await screen.findByText("angefangen")).toBeInTheDocument();
    second.unmount();
    await olympiadDemo.submit(id);
    show();
    expect(await screen.findByText("0 von 16 Punkten")).toBeInTheDocument();
  });

  it("bietet nach einem Ladefehler einen neuen Versuch an", async () => {
    const problems = vi.fn().mockRejectedValueOnce(new Error("weg")).mockResolvedValue([]);
    show({ source: { ...olympiadDemo, problems } });
    fireEvent.click(await screen.findByRole("button", { name: "Erneut laden" }));
    expect(await screen.findByText(/in Arbeit/)).toBeInTheDocument();
  });

  it("verrät vor der Abgabe nichts und nennt offene Teilaufgaben", async () => {
    show({ problemId: ID });
    await solve();
    expect(screen.queryByText(/Lösungsweg/)).not.toBeInTheDocument();
    expect(within(part("b")).getByText("CH₃COOH + NaOH → CH₃COONa + H₂O")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Abgeben" }));
    expect(await screen.findByText("Noch offen: a)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Weiter lösen" }));
    expect(screen.queryByText(/Lösungsweg/)).not.toBeInTheDocument();
  });

  it("weist auf unlesbare Zahlen hin", async () => {
    show({ problemId: ID });
    await screen.findByRole("button", { name: "Abgeben" });
    type("c", "Deine Zahl", "viel");
    fireEvent.blur(within(part("c")).getByLabelText("Deine Zahl"));
    expect(within(part("c")).getByText(/nicht lesbar/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Abgeben" }));
    expect(await screen.findByText(/Nicht lesbar: c\)/)).toBeInTheDocument();
  });

  it("bewertet, zeigt Lösungen und nimmt eigene Punkte an", async () => {
    const { onHandedIn, unmount } = show({ problemId: ID });
    await solve();
    // b 2, c 3, d 3, e mit einem fehlenden Kreuz 1
    expect(await handIn()).toHaveTextContent("9 von 16 Punkten");
    expect(onHandedIn).toHaveBeenCalledWith(expect.objectContaining({ xpEarned: 50 }));
    expect(screen.getByText(/\+50 XP/)).toBeInTheDocument();
    expect(within(part("f")).getByText("Nicht richtig")).toBeInTheDocument();
    expect(within(part("a")).queryByRole("button", { name: "Meine Antwort stimmt" })).not.toBeInTheDocument();

    fireEvent.click(within(part("f")).getByRole("button", { name: "Meine Antwort stimmt" }));
    fireEvent.click(within(part("g")).getByRole("checkbox", { name: /Acetat ist eine Base/ }));
    expect(screen.getByRole("heading", { name: "11 von 16 Punkten" })).toBeInTheDocument();
    expect(screen.getByText(/davon 2 selbst bewertet/)).toBeInTheDocument();
    await waitFor(async () => expect((await olympiadDemo.attempts())[0].points).toBe(11));
    unmount();

    // Beim nächsten Öffnen steht das Ergebnis wieder da, samt Häkchen.
    show({ problemId: ID });
    expect(await screen.findByRole("heading", { name: "11 von 16 Punkten" })).toBeInTheDocument();
    expect(within(part("g")).getByRole("checkbox", { name: /Acetat ist eine Base/ })).toBeChecked();
    fireEvent.click(within(part("f")).getByRole("button", { name: "Doch nicht richtig" }));
    expect(screen.getByRole("heading", { name: "10 von 16 Punkten" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Noch mal lösen" }));
    expect(within(part("c")).getByLabelText("Deine Zahl")).toHaveValue("");
  });

  it("macht dort weiter, wo man aufgehört hat, auch mit nicht gesendeten Antworten", async () => {
    const save = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const first = show({ problemId: ID, source: { ...olympiadDemo, save } });
    await screen.findByRole("button", { name: "Abgeben" });
    type("c", "Deine Zahl", "0,5");
    first.unmount();
    await waitFor(() => expect(save).toHaveBeenCalled());

    show({ problemId: ID });
    await waitFor(() => expect(within(part("c")).getByLabelText("Deine Zahl")).toHaveValue("0,5"));
    await waitFor(() => expect(localStorage.getItem("chemvibe_olympiad_unsent")).toBeNull());
    expect((await olympiadDemo.start(ID)).answers[ID]).toEqual({ c: { text: "0,5" } });
  });

  it("behält die Antworten, wenn das Abgeben scheitert", async () => {
    const submit = vi.fn().mockRejectedValue(new Error("weg"));
    show({ problemId: ID, source: { ...olympiadDemo, submit } });
    await solve();
    fireEvent.click(screen.getByRole("button", { name: "Abgeben" }));
    fireEvent.click(await screen.findByRole("button", { name: "Trotzdem abgeben" }));
    expect(await screen.findByText(/Deine Antworten sind noch da/)).toBeInTheDocument();
    expect(within(part("c")).getByLabelText("Deine Zahl")).toHaveValue("0,84");
  });

  it("baut Strukturen im Molekülbaukasten, ohne sie zu benennen", async () => {
    show({ problemId: ID });
    await screen.findByRole("button", { name: "Abgeben" });
    fireEvent.click(within(part("a")).getByRole("button", { name: "Struktur bauen" }));
    expect(within(part("a")).queryByRole("button", { name: "In 3D ansehen" })).not.toBeInTheDocument();
    fireEvent.click(within(part("a")).getByRole("button", { name: /Kohlenstoff/ }));
    fireEvent.click(within(part("a")).getByRole("button", { name: "Fertig gebaut" }));
    expect(within(part("a")).getByRole("img", { name: "Deine Struktur: 1 Kohlenstoff" })).toBeInTheDocument();
  });
});
