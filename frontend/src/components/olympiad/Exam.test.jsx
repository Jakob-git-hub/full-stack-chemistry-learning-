import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import Olympiad from "./Olympiad";
import { Formula } from "./Formulas";
import { FORMULAS } from "../../data/formulas";
import { EXAM_MIX } from "../../utils/exam";

const AREA_LIST = Object.entries(EXAM_MIX).flatMap(([area, count]) => Array(count).fill(area));
const PROBLEMS = AREA_LIST.map((area, i) => ({
  id: `k${i}`, title: `Titel ${i + 1}`, area, minutes: 20, points: 5, topics: ["o-sn"], order: i,
  content: { intro: "Angaben", parts: [
    { id: "a", type: "number", points: 3, topic: "o-sn", prompt: "Wie viel?", unit: "g" },
    { id: "b", type: "self", points: 2, topic: "o-elim", prompt: "Warum?" },
  ] },
}));
const refusal = (status, message = "Nein") => Object.assign(new Error(message), { status });

/** Der Server im Kleinen: eine Klausur, deren Uhr der Test stellt. */
function server({ secondsLeft = 10800, answers = {}, submittedAt = null } = {}) {
  const exam = { id: "e1", kind: "exam", problemIds: PROBLEMS.map(({ id }) => id), startedAt: "2026-12-31T10:00:00Z", submittedAt, answers, secondsLeft, points: null, maxPoints: null };
  const calls = { save: vi.fn(async (id, problemId, parts) => { exam.answers[problemId] = { ...exam.answers[problemId], ...parts }; }) };
  const done = () => ({
    ...exam, secondsLeft: undefined, submittedAt: "2026-12-31T11:30:00Z", points: 3, maxPoints: 40, xpEarned: 50, problems: PROBLEMS,
    result: exam.result ?? Object.fromEntries(PROBLEMS.map(({ id }, i) => [id, { a: { points: i ? 0 : 3, kind: "auto", state: i ? "empty" : "right" }, b: { points: 0, kind: "self", state: "empty" } }])),
    solutions: Object.fromEntries(PROBLEMS.map(({ id }) => [id, { a: { value: 1, explanation: "So" }, b: { explanation: "Darum", checklist: [{ text: "Grund", points: 2 }] } }])),
  });
  return {
    exam_: exam,
    owner: "u1",
    problems: async () => PROBLEMS,
    attempts: async () => (exam.started || submittedAt ? [submittedAt ? done() : exam] : []),
    startExam: vi.fn(async () => ({ ...exam, problems: PROBLEMS })),
    exam: vi.fn(async () => ({ ...exam, problems: PROBLEMS })),
    cancelExam: vi.fn(async () => ({})),
    submit: vi.fn(async () => { exam.submittedAt = "x"; return done(); }),
    rate: vi.fn(async (id, problemId, { points }) => {
      const now = done();
      Object.entries(points).forEach(([part, value]) => Object.assign(now.result[problemId][part], { points: value, kind: "self" }));
      return { ...now, points: 5, problems: undefined, solutions: undefined };
    }),
    ...calls,
  };
}

const handlers = () => ({ onOpen: vi.fn(), onExam: vi.fn(), onExamProblem: vi.fn(), onLesson: vi.fn(), onRunning: vi.fn(), onBack: vi.fn(), onHandedIn: vi.fn() });
const show = (source, props = { examId: "e1" }) => {
  const spies = handlers();
  const view = render(<Olympiad source={source} {...spies} {...props} />);
  return { ...spies, again: (next) => view.rerender(<Olympiad source={source} {...spies} {...props} {...next} />), unmount: view.unmount };
};
const running = () => screen.findByRole("navigation", { name: "Aufgaben" });
const answer = (value) => fireEvent.change(screen.getByLabelText("Deine Zahl"), { target: { value } });

describe("Probeklausur", () => {
  beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("nennt fehlende Aufgaben und lässt sich dann nicht starten", async () => {
    show({ ...server(), problems: async () => PROBLEMS.slice(0, 6) }, {});
    const entry = await screen.findByRole("region", { name: "Probeklausur" });
    expect(entry).toHaveTextContent("2 Aufgaben fehlen noch.");
    expect(within(entry).queryByRole("button")).not.toBeInTheDocument();
  });

  it("startet nach einer Rückfrage", async () => {
    const source = server();
    const { onExam } = show(source, {});
    fireEvent.click(await screen.findByRole("button", { name: "Probeklausur starten" }));
    expect(source.startExam).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Klausur starten" }));
    await waitFor(() => expect(onExam).toHaveBeenCalledWith("e1"));
  });

  it("stellt eine laufende Klausur nach vorn", async () => {
    const source = server();
    source.exam_.started = true;
    const { onExam } = show(source, {});
    fireEvent.click(await screen.findByRole("button", { name: "Weiter zur Klausur" }));
    expect(onExam).toHaveBeenCalledWith("e1");
    expect(screen.queryByRole("button", { name: "Probeklausur starten" })).not.toBeInTheDocument();
  });

  it("speichert Antworten je Aufgabe, fragt vor der Abgabe nach und zeigt die Auswertung", async () => {
    const source = server();
    const { onHandedIn, onRunning, onExamProblem, onLesson, again } = show(source, { examId: "e1", lessons: [{ id: "l", title: "Substitution", topic: "o-sn" }] });
    await running();
    expect(onRunning).toHaveBeenLastCalledWith(true);
    answer("1");
    fireEvent.click(screen.getByRole("button", { name: "Weiter zu b)" }));
    fireEvent.click(screen.getByRole("button", { name: "Zu Aufgabe 2" }));
    expect(screen.getByRole("heading", { name: "Titel 2" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Aufgabe 1, beantwortet" })).toBeInTheDocument();
    answer("viel");

    fireEvent.click(screen.getByRole("button", { name: "Klausur abgeben" }));
    const dialog = await screen.findByRole("dialog", { name: "Klausur abgeben?" });
    expect(dialog).toHaveTextContent("Aufgabe 2: nicht lesbar a)");
    expect(dialog).toHaveTextContent("Aufgabe 3: offen a)");
    fireEvent.click(within(dialog).getByRole("button", { name: "Trotzdem abgeben" }));

    expect(await screen.findByRole("heading", { name: "3 von 40 Punkten" })).toHaveFocus();
    expect(source.save.mock.calls).toEqual([["e1", "k0", { a: { text: "1" } }], ["e1", "k1", { a: { text: "viel" } }]]);
    expect(onHandedIn).toHaveBeenCalledTimes(1);
    expect(onRunning).toHaveBeenLastCalledWith(false);
    expect(screen.getByText("90 von 180 Minuten · 3 automatisch bewertet · 0 selbst bewertet · +50 XP")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Substitution/ }));
    expect(onLesson).toHaveBeenCalled();

    // Eine Aufgabe selbst bewerten zählt sofort in der Auswertung.
    fireEvent.click(screen.getByRole("button", { name: /2\. Titel 2/ }));
    expect(onExamProblem).toHaveBeenCalledWith("e1", "k1");
    again({ problemId: "k1" });
    fireEvent.click(screen.getByRole("button", { name: /^Teilaufgabe b/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Grund/ }));
    await waitFor(() => expect(source.rate).toHaveBeenCalledWith("e1", "k1", { points: { b: 2 }, checked: { b: [0] } }));
    expect(screen.queryByRole("button", { name: "Noch mal lösen" })).not.toBeInTheDocument();
    again({ problemId: null });
    expect(await screen.findByRole("heading", { name: "5 von 40 Punkten" })).toBeInTheDocument();
  });

  it("gibt von allein ab, wenn die Zeit um ist, auch wenn Letztes zu spät kommt", async () => {
    const source = server({ secondsLeft: 0 });
    source.save.mockRejectedValue(refusal(409));
    localStorage.setItem("chemvibe_olympiad_unsent", JSON.stringify({ u1: { "exam/k0": { attemptId: "e1", parts: { a: { text: "1" } } } } }));
    show(source);
    expect(await screen.findByRole("heading", { name: "3 von 40 Punkten" })).toBeInTheDocument();
    expect(source.submit).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("chemvibe_olympiad_unsent")).toBeNull();
  });

  it("wartet ohne Netz mit der Abgabe, statt Antworten zu verlieren", async () => {
    const source = server({ secondsLeft: 0 });
    source.save.mockRejectedValueOnce(new Error("offline"));
    localStorage.setItem("chemvibe_olympiad_unsent", JSON.stringify({ u1: { "exam/k0": { attemptId: "e1", parts: { a: { text: "1" } } } } }));
    show(source);
    const retry = await screen.findByRole("button", { name: "Jetzt abgeben" });
    expect(source.submit).not.toHaveBeenCalled();
    fireEvent.click(retry);
    expect(await screen.findByRole("heading", { name: "3 von 40 Punkten" })).toBeInTheDocument();
    expect(source.save).toHaveBeenLastCalledWith("e1", "k0", { a: { text: "1" } });
  });

  it("glaubt der Uhr des Servers, nicht der des Geräts", async () => {
    const source = server({ secondsLeft: 3600 });
    show(source);
    await running();
    const later = Date.now() + 2 * 3600000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    await waitFor(() => expect(source.exam).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(await running()).toBeInTheDocument();
    expect(source.submit).not.toHaveBeenCalled();
  });

  it("lässt Antworten aus der Übung derselben Aufgabe in Ruhe", async () => {
    const practice = { k0: { attemptId: "p1", parts: { a: { text: "7" } } } };
    localStorage.setItem("chemvibe_olympiad_unsent", JSON.stringify({ u1: practice }));
    const source = server();
    source.save.mockRejectedValue(new Error("offline"));
    show(source);
    await running();
    expect(screen.getByLabelText("Deine Zahl")).toHaveValue("");
    answer("1");
    expect(JSON.parse(localStorage.getItem("chemvibe_olympiad_unsent")).u1).toEqual({ ...practice, "exam/k0": { attemptId: "e1", parts: { a: { text: "1" } } } });
  });

  it("bricht erst nach einer zweiten Rückfrage ab", async () => {
    const source = server();
    const { onBack } = show(source);
    await running();
    fireEvent.click(screen.getByRole("button", { name: "Verlassen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Klausur abbrechen" }));
    expect(source.cancelExam).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Antworten löschen" })));
    expect(source.cancelExam).toHaveBeenCalledWith("e1");
    expect(onBack).toHaveBeenCalled();
  });

  it("bietet Formeln und Periodensystem, aber keinen freien Baukasten", async () => {
    show(server());
    await running();
    fireEvent.click(screen.getByRole("button", { name: "Formeln und Periodensystem" }));
    const dialog = await screen.findByRole("dialog", { name: "Formeln und Periodensystem" });
    expect(within(dialog).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Formeln", "PSEPeriodensystem"]);
    expect(within(dialog).getByRole("heading", { name: "Elektrochemie" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("tab", { name: /Periodensystem/ }));
    expect(within(dialog).getByLabelText("Element suchen")).toBeInTheDocument();
  });

  it("setzt jede Formel vollständig", () => {
    const { container } = render(<Formula text="K = [[[A^{−}]|[HA]_{0}]] · e^{−E_{A}/R}" />);
    expect(container.textContent).toBe("K = [A−] geteilt durch [HA]0 · e−EA/R");
    const lines = FORMULAS.flatMap(({ rows }) => rows.flat());
    lines.forEach((line) => expect(render(<Formula text={line} />).container.textContent).not.toMatch(/[_^{}|]|\[\[/));
  });
});
