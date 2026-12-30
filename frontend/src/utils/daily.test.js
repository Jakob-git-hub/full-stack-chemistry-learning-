import { describe, expect, it } from "vitest";
import { dailyTask } from "./daily";

const NOW = Date.parse("2026-12-30T12:00:00Z");
const quiz = (question) => ({ type: "quiz", question, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correct_option_id: "b" });
const lesson = (id, ...questions) => ({
  id,
  sections: [{ type: "theory", content: "x" }, ...questions.map((question) => ({ type: "challenge", challenge: quiz(question) }))],
});
const lessons = [lesson("neu", "n1"), lesson("alt", "a1", "a2"), lesson("offen", "o1")];
const completed = [
  { lessonId: "neu", completedAt: "2026-12-28T10:00:00Z" },
  { lessonId: "alt", completedAt: "2026-12-20T10:00:00Z" },
];
const pick = (daily, change) => dailyTask({ lessons, completed, daily, ...change }, NOW);

describe("dailyTask", () => {
  it("fragt zuerst aus der Lektion, die am längsten zurückliegt", () => {
    expect(pick(null)).toMatchObject({ lesson: { id: "alt" }, section: 1, challenge: { question: "a1" }, answer: null });
  });

  it("wechselt danach Lektion und Frage", () => {
    const seen = { "alt:1": "2026-12-29" };
    expect(pick({ date: "2026-12-29", seen }).challenge.question).toBe("n1");
    expect(pick({ date: "2026-12-29", seen: { "alt:1": "2026-12-28", "neu:1": "2026-12-29" } }).challenge.question).toBe("a2");
  });

  it("zeigt die heutige Antwort und morgen eine neue Frage", () => {
    const daily = { date: "2026-12-30", lessonId: "neu", section: 1, optionId: "a", correct: false, seen: { "neu:1": "2026-12-30" } };
    expect(pick(daily)).toMatchObject({ challenge: { question: "n1" }, answer: { optionId: "a" } });
    expect(dailyTask({ lessons, completed, daily }, NOW + 86400000).answer).toBeNull();
  });

  it("nimmt auch Lektionen mit nur einer Aufgabe", () => {
    expect(pick(null, { lessons: [{ id: "alt", sections: [], challenge: quiz("eine") }] })).toMatchObject({ section: null });
  });

  it("bleibt leer ohne geschaffte Lektion, ohne Frage oder wenn die beantwortete Lektion weg ist", () => {
    expect(pick(null, { completed: [] })).toBeNull();
    expect(pick(null, { lessons: [{ id: "alt", challenge: { type: "molecule_builder", target_smiles: "C" } }] })).toBeNull();
    expect(pick({ date: "2026-12-30", lessonId: "weg", section: 1 })).toBeNull();
  });
});
