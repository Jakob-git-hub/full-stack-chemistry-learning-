import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import Practice from "./Practice";
import PracticeCard from "./PracticeCard";

const task = (n, lesson = { id: `l${n}`, title: `Lektion ${n}` }) => ({
  lesson,
  section: null,
  marked: false,
  challenge: {
    type: "quiz",
    question: `Frage ${n}?`,
    explanation: `Erklärung ${n}.`,
    options: [{ id: "a", text: "Ja" }, { id: "b", text: "Nein" }],
    correct_option_id: "a",
  },
});

const round = (questions, props = {}) => {
  const calls = { onRecord: vi.fn().mockResolvedValue(undefined), onLesson: vi.fn(), onAgain: vi.fn(), onBack: vi.fn(), ...props };
  render(<Practice questions={questions} {...calls} />);
  return calls;
};
const button = (name) => screen.getByRole("button", { name });
const press = (name) => act(async () => { fireEvent.click(button(name)); });
const answer = async (name) => {
  fireEvent.click(screen.getByRole("radio", { name }));
  await press("Antwort prüfen");
};

describe("Practice", () => {
  afterEach(() => vi.restoreAllMocks());

  it("zeigt nach einer falschen Antwort Lösung und Erklärung", async () => {
    const { onRecord } = round([task(1)]);
    await answer("Nein");
    expect(screen.getByText("Leider nicht. Richtig ist: Ja")).toBeInTheDocument();
    expect(screen.getByText("Erklärung 1.")).toBeInTheDocument();
    expect(onRecord).toHaveBeenCalledWith([{ lessonId: "l1", section: null, correct: false }]);
  });

  it("zählt einen Doppelklick nur einmal und überspringt keine Rückmeldung", async () => {
    const { onRecord } = round([task(1), task(2)]);
    fireEvent.click(screen.getByRole("radio", { name: "Ja" }));
    const check = button("Antwort prüfen");
    await act(async () => {
      fireEvent.click(check, { detail: 1 });
      fireEvent.click(check, { detail: 2 });
    });
    expect(onRecord).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Frage 1?" })).toBeInTheDocument();
  });

  it("überspringt mit gehaltener Eingabetaste nichts", () => {
    round([task(1)]);
    fireEvent.click(screen.getByRole("radio", { name: "Ja" }));
    // fireEvent liefert false, wenn der Tastendruck verhindert wurde.
    expect(fireEvent.keyDown(button("Antwort prüfen"), { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(button("Antwort prüfen"), { key: "Enter" })).toBe(true);
  });

  it("gibt der nächsten Frage den Fokus", async () => {
    round([task(1), task(2)]);
    await answer("Ja");
    await press("Nächste Frage");
    expect(screen.getByRole("heading", { name: "Frage 2?" })).toHaveFocus();
  });

  it("zählt am Ende und nennt jede Lektion mit Fehlern einmal", async () => {
    const same = { id: "x", title: "Ester" };
    const { onLesson } = round([task(1, same), task(2, same), task(3)]);
    await answer("Nein");
    await press("Nächste Frage");
    await answer("Nein");
    await press("Nächste Frage");
    await answer("Ja");
    await press("Zum Ergebnis");
    expect(screen.getByRole("heading", { name: "1 von 3 richtig" })).toHaveFocus();
    expect(screen.getByText("Falsch beantwortet: 2 Fragen.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ester" })).toHaveLength(1);
    fireEvent.click(button("Ester"));
    expect(onLesson).toHaveBeenCalledWith(same);
  });

  it("schickt eine nicht gespeicherte Antwort mit der nächsten noch einmal mit", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const onRecord = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    round([task(1), task(2)], { onRecord });
    await answer("Nein");
    await press("Nächste Frage");
    await answer("Ja");
    expect(onRecord).toHaveBeenLastCalledWith([
      { lessonId: "l1", section: null, correct: false },
      { lessonId: "l2", section: null, correct: true },
    ]);
    await press("Zum Ergebnis");
    expect(screen.queryByRole("button", { name: "Erneut speichern" })).not.toBeInTheDocument();
  });

  it("schickt nie zwei Anfragen zugleich und holt danach nach, was dazukam", async () => {
    const done = [];
    const onRecord = vi.fn(() => new Promise((resolve) => { done.push(resolve); }));
    round([task(1), task(2)], { onRecord });
    await answer("Ja");
    await press("Nächste Frage");
    await answer("Nein");
    expect(onRecord).toHaveBeenCalledOnce();
    await act(async () => done[0]());
    expect(onRecord).toHaveBeenCalledTimes(2);
    expect(onRecord).toHaveBeenLastCalledWith([{ lessonId: "l2", section: null, correct: false }]);
    await act(async () => done[1]());
    await press("Zum Ergebnis");
    expect(button("Noch eine Runde")).toBeInTheDocument();
  });

  it("bietet am Ende an, offene Antworten noch einmal zu speichern", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const onRecord = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    round([task(1)], { onRecord });
    await answer("Ja");
    await press("Zum Ergebnis");
    expect(screen.getByRole("alert")).toHaveTextContent("Eine Antwort ist noch nicht gespeichert.");
    expect(button("Erneut speichern")).toHaveFocus();
    await press("Erneut speichern");
    expect(onRecord).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1 von 1 richtig" })).toHaveFocus();
    expect(button("Noch eine Runde")).toBeInTheDocument();
  });
});

describe("PracticeCard", () => {
  it.each([
    [1, 0, "1 Frage aus deinen Lektionen."],
    [5, 1, "Falsch beantwortet: 1 Frage. Sie kommt zuerst."],
    [5, 3, "Falsch beantwortet: 3 Fragen. Sie kommen zuerst."],
  ])("bei %i Fragen und %i falschen: %s", (total, wrong, text) => {
    render(<PracticeCard total={total} wrong={wrong} onStart={vi.fn()} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
