import { describe, expect, it } from "vitest";
import { areasOf, EXAM_SIZE, minutesTaken, placesFilled, pointsByKind, timeLeft, weakestTopics } from "./exam";

const problem = (id, area, parts) => ({ id, area, points: parts.reduce((sum, [, points]) => sum + points, 0), content: { parts: parts.map(([topic, points], i) => ({ id: "abc"[i], topic, points })) } });
const attempt = {
  problems: [problem("x", "organik", [["o-sn", 4], ["o-elim", 6]]), problem("y", "organik", [["o-sn", 6]]), problem("z", "analytik", [["a-ir", 10]])],
  result: {
    x: { a: { points: 1, kind: "auto" }, b: { points: 6, kind: "auto" } },
    y: { a: { points: 2, kind: "self" } },
    z: { a: { points: 0, kind: "auto" } },
  },
};

describe("Probeklausur", () => {
  it("zählt Plätze nach der Mischung, nicht nach der Zahl der Aufgaben", () => {
    const areas = ["organik", "organik", "organik", "analytik", "gemischt", "physikalisch"].map((area) => ({ area }));
    expect(placesFilled(areas)).toBe(5);
    expect(EXAM_SIZE).toBe(8);
  });

  it("nennt die Restzeit, am Ende auf die Sekunde", () => {
    expect(timeLeft(180 * 60000)).toBe("3\u00a0h 00\u00a0min");
    expect(timeLeft(61 * 60000)).toBe("1\u00a0h 01\u00a0min");
    expect(timeLeft(42.5 * 60000)).toBe("43\u00a0min");
    expect(timeLeft(9 * 60000 + 5000)).toBe("9:05");
    expect(timeLeft(-5)).toBe("0:00");
  });

  it("rechnet nie mehr als die volle Zeit an", () => {
    expect(minutesTaken({ startedAt: "2026-12-31T10:00:00Z", submittedAt: "2026-12-31T11:30:00Z" })).toBe(90);
    expect(minutesTaken({ startedAt: "2026-12-30T10:00:00Z", submittedAt: "2026-12-31T11:30:00Z" })).toBe(180);
  });

  it("trennt nach Bereich und nach Art der Bewertung", () => {
    expect(areasOf(attempt).map(({ area, points, max }) => [area, points, max])).toEqual([["organik", 9, 16], ["analytik", 0, 10]]);
    expect(pointsByKind(attempt)).toEqual({ auto: 7, self: 2 });
  });

  it("empfiehlt nur schwache Themen, zu denen es eine Lektion gibt", () => {
    const lessons = ["o-sn", "o-elim"].map((topic) => ({ id: topic, topic }));
    expect(weakestTopics(attempt, lessons).map(({ topic, points, max }) => [topic, points, max])).toEqual([["o-sn", 3, 10]]);
    expect(weakestTopics(attempt, [...lessons, { id: "ir", topic: "a-ir" }]).map(({ topic }) => topic)).toEqual(["a-ir", "o-sn"]);
  });
});
