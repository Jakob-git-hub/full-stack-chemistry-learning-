import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import doc from "../test-fixtures/combinedLesson.json";
import { readLessonData } from "../utils/lessonData";
import LessonActivity from "./LessonActivity";
import LessonInProgress from "./LessonInProgress";
import Preview from "./admin/Preview";

const { loseHeart } = vi.hoisted(() => ({ loseHeart: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../context/UserProfileContext", () => ({ useUserProfile: () => ({ profile: { hearts: 3 }, loseHeart }) }));

const lesson = { ...doc, id: doc.$id, ...readLessonData(doc) };
const press = (name) => fireEvent.click(screen.getByRole("button", { name }));
const pick = (name) => fireEvent.click(screen.getByRole("radio", { name }));
/** Legt, was gerade dran ist, in das Fach aus der Lösung. */
const sortAll = (answers) => {
  for (let i = 0; i < Object.keys(answers).length; i++) {
    const target = screen.getAllByRole("button", { name: / zu .+ legen$/ })[0].getAttribute("aria-label").split(" zu ")[0];
    press(`${target} zu ${answers[target]} legen`);
  }
};
const CLASSES = { Ethanol: "Alkohole", Methanol: "Alkohole", Essigsäure: "Carbonsäuren", Aceton: "Ketone" };
const SIDES = { Essigsäure: "Edukte", Ethanol: "Edukte", Ethylacetat: "Produkte", Wasser: "Produkte" };

describe("Lektion, wie das Backend sie speichert", () => {
  beforeEach(() => localStorage.clear()); // Der Stand einer Aufgabe übersteht das Schließen

  it("lässt sich mit allen vier Übungen bis zum Ende spielen", async () => {
    const onComplete = vi.fn();
    render(<LessonInProgress lesson={lesson} onComplete={onComplete} />);
    press("Weiter: Funktionelle Gruppen");
    press("Zur Zuordnung");

    sortAll({ ...CLASSES, Aceton: "Alkohole" });
    press("Zuordnung prüfen");
    expect(screen.getByRole("status")).toHaveTextContent("3 von 4 stimmen");
    expect(loseHeart).toHaveBeenCalledOnce();
    press("Aceton zu Ketone legen");
    press("Zuordnung prüfen");
    expect(screen.getByRole("status")).toHaveTextContent("Richtig!");
    press("Zur Reaktion");

    sortAll(SIDES);
    press("Zuordnung prüfen");
    press("Zum Spektrum");

    expect(screen.getByText("3,7 ppm · Quartett · 2 H")).toBeInTheDocument();
    pick("Ethanol");
    press("Antwort prüfen");
    press("Zur Retrosynthese");

    pick("Hydrierung");
    press("Antwort prüfen");
    expect(loseHeart).toHaveBeenCalledTimes(2);
    pick("Veresterung");
    press("Antwort prüfen");
    press("Nächster Schritt");
    expect(screen.getByText("Vorstufe nach Schritt 1")).toBeInTheDocument();
    pick("Oxidation");
    press("Antwort prüfen");
    expect(onComplete).not.toHaveBeenCalled();
    press("Synthese abschließen");
    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
  });

  it("fängt zwei gleichartige Aufgaben hintereinander frisch an", () => {
    const quiz = (text) => ({ type: "challenge", id: "gleich", challenge: { type: "quiz", question: text, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correct: "a" } });
    render(<LessonInProgress lesson={{ id: "q", title: "Q", sections: [quiz("Eins?"), quiz("Zwei?")] }} onComplete={vi.fn()} />);
    pick("A");
    press("Antwort prüfen");
    press("Zum Quiz");
    expect(screen.getByText("Zwei?")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "A" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Antwort prüfen" })).toBeDisabled();
  });

  it("steht nach dem Neuladen wieder da, wo man war", () => {
    const quiz = { type: "quiz", question: "Frage?", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C" }], correct: "a" };
    const one = { id: "neu", title: "Neu", sections: [{ type: "challenge", id: "eins", challenge: quiz }] };
    const open = () => render(<LessonInProgress lesson={one} onComplete={vi.fn()} />);
    let page = open();
    pick("B");
    press("Antwort prüfen");
    page.unmount();

    page = open();
    expect(screen.getByRole("radio", { name: /B.*falsch/ })).toBeInTheDocument();
    pick("A");
    press("Antwort prüfen");
    page.unmount();

    open();
    expect(screen.getByRole("status")).toHaveTextContent("Richtig!");
    expect(screen.getByRole("button", { name: "Lektion abschließen" })).toBeEnabled();
  });

  describe("letzte Aufgabe mit Erklärung", () => {
    const only = (challenge) => ({ id: "ende", title: "Ende", sections: [{ type: "challenge", id: "letzte", challenge }] });
    const taskOfType = (type) => lesson.sections.find((section) => section.challenge?.type === type).challenge;
    const answerQuiz = () => {
      pick("A");
      press("Antwort prüfen");
    };
    const quiz = { type: "quiz", question: "Frage?", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correct: "a" };

    it.each([
      ["Quiz", quiz, answerQuiz],
      ["Reaktion", taskOfType("reaction_arrow"), () => {
        sortAll(SIDES);
        press("Zuordnung prüfen");
      }],
    ])("bleibt nach der Lösung stehen, bis man weitergeht: %s", async (_, challenge, solve) => {
      const onComplete = vi.fn();
      render(<LessonInProgress lesson={only({ ...challenge, explanation: "Darum ist das so." })} onComplete={onComplete} />);
      solve();
      expect(screen.getByRole("status")).toHaveTextContent("Darum ist das so.");
      expect(onComplete).not.toHaveBeenCalled();
      press("Lektion abschließen");
      await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
      expect(onComplete.mock.calls[0][0]).toBe(30);
    });

    it("speichert bei doppeltem Tippen nur einmal und lässt nach einem Fehler weitermachen", async () => {
      let finish;
      const onComplete = vi.fn(() => new Promise((resolve) => (finish = resolve)));
      render(<LessonInProgress lesson={only(quiz)} onComplete={onComplete} />);
      answerQuiz();
      press("Lektion abschließen");
      press("Lektion abschließen");
      expect(onComplete).toHaveBeenCalledOnce();
      await act(async () => finish());
      press("Lektion abschließen");
      expect(onComplete).toHaveBeenCalledTimes(2);
      await act(async () => finish());
    });
  });

  it("nimmt einen gelegten Stoff wieder zurück", () => {
    const task = lesson.sections.find((section) => section.challenge?.type === "reaction_arrow").challenge;
    render(<LessonActivity challenge={task} />);
    sortAll({ ...SIDES, Wasser: "Edukte" });
    press("Wasser zurücknehmen");
    expect(screen.getByRole("button", { name: "Zuordnung prüfen" })).toBeDisabled();
    press("Wasser zu Produkte legen");
    press("Zuordnung prüfen");
    expect(screen.getByRole("status")).toHaveTextContent("Richtig!");
  });

  it("zeigt in der Vorschau jeden Abschnitt samt Lösung", () => {
    render(<Preview lesson={lesson} onPublish={vi.fn()} onClose={vi.fn()} />);
    for (const title of ["1. Funktionelle Gruppen", "2. Zuordnen", "3. Reaktion", "4. Spektrum", "5. Retrosynthese"]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    expect(screen.getByText("→ Ketone")).toBeInTheDocument();
    expect(screen.getByText("1. Veresterung")).toBeInTheDocument();
  });
});
