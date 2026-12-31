import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createViewHistory } from "./viewHistory";

const views = () => window.history.state.chemvibe.map((entry) => entry.view);
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const lesson = (lessonId, view = "lesson-in-progress") => ({ view, lessonId });

describe("createViewHistory", () => {
  let nav;
  let onMove;
  let stop;
  beforeEach(() => {
    nav = createViewHistory();
    nav.restore();
    onMove = vi.fn();
    stop = nav.listen(onMove);
  });
  afterEach(() => stop());

  it("macht aus Lektion, Ergebnis und nächster Lektion einen einzigen Schritt", async () => {
    nav.visit(lesson("a"));
    nav.visit(lesson("a", "lesson-result"));
    nav.visit(lesson("b"));
    expect(views()).toEqual(["skilltree", "lesson-in-progress"]);
    window.history.back();
    await settle();
    expect(onMove).toHaveBeenCalledWith({ view: "skilltree" });
  });

  it("räumt auf dem Weg zum Lernpfad auf, ohne die Ansicht noch einmal zu wechseln", async () => {
    nav.visit(lesson("a"));
    nav.visit({ view: "reference" });
    nav.visit({ view: "skilltree" });
    await settle();
    expect(views()).toEqual(["skilltree"]);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("geht von einer Olympiade-Aufgabe einen Schritt zurück zur Übersicht", async () => {
    nav.visit({ view: "olympiad" });
    nav.visit({ view: "olympiad-problem", problemId: "g1" });
    nav.visit({ view: "olympiad" });
    await settle();
    expect(views()).toEqual(["skilltree", "olympiad"]);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("geht aus einer Klausuraufgabe zur Auswertung und von dort zur Übersicht", async () => {
    nav.visit({ view: "olympiad" });
    nav.visit({ view: "olympiad-exam", examId: "e1" });
    nav.visit({ view: "olympiad-exam-problem", examId: "e1", problemId: "g1" });
    nav.visit({ view: "olympiad-exam", examId: "e1" });
    await settle();
    expect(views()).toEqual(["skilltree", "olympiad", "olympiad-exam"]);
    nav.visit({ view: "olympiad" });
    await settle();
    expect(views()).toEqual(["skilltree", "olympiad"]);
  });

  it("geht vom Nachschlagen einen Schritt zurück in dieselbe Lektion", async () => {
    nav.visit(lesson("a"));
    nav.visit({ view: "reference" });
    nav.visit(lesson("a"));
    await settle();
    expect(views()).toEqual(["skilltree", "lesson-in-progress"]);
    expect(onMove).not.toHaveBeenCalled();
  });
});
