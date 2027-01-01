import { describe, expect, it } from "vitest";
import { MAX_PRACTICE, PRACTICE_SIZE, practiceCounts, practiceRound, recordAnswers } from "./practice";

const NOW = Date.parse("2027-01-01T12:00:00Z");
const quiz = (question) => ({ type: "quiz", question, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correct_option_id: "b" });
const lesson = (id, ...questions) => ({
  id,
  sections: [{ type: "theory", content: "x" }, ...questions.map((question) => ({ type: "challenge", challenge: quiz(question) }))],
});
const lessons = [lesson("l1", "q1", "q2", "q3"), lesson("l2", "r1")];
const completed = [{ lessonId: "l1", completedAt: "2026-12-20T10:00:00Z" }, { lessonId: "l2", completedAt: "2026-12-21T10:00:00Z" }];
const questionOf = (entry) => entry.challenge.question;

describe("practiceRound", () => {
  it("fragt zuerst falsche Antworten, der Reihe nach die älteste zuerst, dann nie geübte", () => {
    const practice = {
      "l1:2": { at: "2026-12-30", wrong: true },
      "l1:3": { at: "2026-12-29", wrong: true },
      "l1:1": { at: "2026-12-31", wrong: false },
    };
    expect(practiceRound({ lessons, completed, practice }).map(questionOf)).toEqual(["q3", "q2", "r1", "q1"]);
  });

  it("sortiert richtig Beantwortete nach dem Datum, das älteste zuerst", () => {
    const practice = {
      "l1:1": { at: "2026-12-31", wrong: false },
      "l2:1": { at: "2026-12-28", wrong: false },
    };
    expect(practiceRound({ lessons, completed, practice }).map(questionOf)).toEqual(["q2", "q3", "r1", "q1"]);
  });

  it("hat höchstens acht Fragen", () => {
    const many = [lesson("big", ...Array.from({ length: 12 }, (_, i) => `f${i}`))];
    const round = practiceRound({ lessons: many, completed: [{ lessonId: "big" }], practice: null });
    expect(PRACTICE_SIZE).toBe(8);
    expect(round).toHaveLength(8);
    expect(practiceRound({ lessons: many, completed: [{ lessonId: "big" }], practice: null }, 3)).toHaveLength(3);
  });

  it("nimmt nur Fragen aus geschafften Lektionen, auch wenn completed nur Texte enthält", () => {
    const round = practiceRound({ lessons, completed: ["l2"], practice: {} });
    expect(round.map(questionOf)).toEqual(["r1"]);
  });

  it("nimmt nur Ankreuzfragen", () => {
    const mixed = [{ id: "m", sections: [{ type: "challenge", challenge: { type: "molecule_builder", target_smiles: "C" } }, { type: "challenge", challenge: quiz("ja") }] }];
    expect(practiceRound({ lessons: mixed, completed: ["m"], practice: null }).map(questionOf)).toEqual(["ja"]);
  });

  it("ignoriert gespeicherte Stellen von gelöschten Lektionen", () => {
    const practice = { "weg:1": { at: "2026-01-01", wrong: true } };
    expect(practiceRound({ lessons, completed, practice }).map(questionOf)).toEqual(["q1", "q2", "q3", "r1"]);
    expect(practiceCounts({ lessons, completed, practice })).toEqual({ total: 4, wrong: 0 });
  });

  it("funktioniert ohne gespeicherte Antworten", () => {
    expect(practiceRound({ lessons, completed, practice: null })).toHaveLength(4);
  });
});

describe("practiceCounts", () => {
  it("zählt alle Fragen und die falschen", () => {
    const practice = { "l1:1": { at: "2026-12-31", wrong: true }, "l2:1": { at: "2026-12-31", wrong: false } };
    expect(practiceCounts({ lessons, completed, practice })).toEqual({ total: 4, wrong: 1 });
  });
});

describe("recordAnswers", () => {
  it("ändert das bisherige Objekt nicht und setzt Datum und Stand", () => {
    const before = { "l1:1": { at: "2026-12-01", wrong: true } };
    const snapshot = JSON.stringify(before);
    const after = recordAnswers(before, [{ lessonId: "l2", section: null, correct: false }], NOW);
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(after).toEqual({ "l1:1": { at: "2026-12-01", wrong: true }, "l2:-": { at: "2027-01-01", wrong: true } });
  });

  it("nimmt die späteste Antwort zur selben Stelle", () => {
    const answers = [
      { lessonId: "l1", section: 2, correct: false },
      { lessonId: "l1", section: 2, correct: true },
    ];
    expect(recordAnswers(null, answers, NOW)).toEqual({ "l1:2": { at: "2027-01-01", wrong: false } });
    expect(recordAnswers({ "l1:2": { at: "2026-12-01", wrong: true } }, [{ lessonId: "l1", section: 2, correct: false }], NOW)).toEqual({
      "l1:2": { at: "2027-01-01", wrong: true },
    });
  });

  it("wirft beim Überlauf zuerst richtige und älteste Einträge weg, falsche bleiben", () => {
    const full = {};
    for (let i = 0; i < MAX_PRACTICE; i++) full[`r:${i}`] = { at: "2026-12-30", wrong: i >= 10 };
    full["r:0"] = { at: "2026-01-01", wrong: true };
    const after = recordAnswers(full, [{ lessonId: "neu", section: null, correct: false }], NOW);
    expect(Object.keys(after)).toHaveLength(MAX_PRACTICE);
    expect(after["r:0"]).toEqual({ at: "2026-01-01", wrong: true });
    expect(after["r:1"]).toBeUndefined();
    expect(after["r:5"]).toEqual({ at: "2026-12-30", wrong: false });
    expect(after["r:10"]).toEqual({ at: "2026-12-30", wrong: true });
    expect(after["neu:-"]).toEqual({ at: "2027-01-01", wrong: true });
  });
});
