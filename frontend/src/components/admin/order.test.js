import { describe, expect, it } from "vitest";
import { moveLesson } from "./order";

describe("moveLesson", () => {
  it("tauscht nur die beiden Nachbarn", () => {
    const lessons = [{ id: "a", order: 3 }, { id: "b", order: 5 }, { id: "c", order: 9 }];
    expect(moveLesson(lessons, "c", -1)).toEqual([{ id: "c", order: 5 }, { id: "b", order: 9 }]);
  });

  it("zählt neu durch, wenn Plätze fehlen oder doppelt sind", () => {
    const lessons = [{ id: "a", order: 0, createdAt: "2026-03-01" }, { id: "b", order: 0, createdAt: "2026-03-02" }, { id: "c", createdAt: "2026-03-03" }];
    expect(moveLesson(lessons, "b", -1)).toEqual([{ id: "a", order: 1 }, { id: "c", order: 2 }]);
  });

  it("tut am Rand nichts", () => {
    expect(moveLesson([{ id: "a", order: 0 }], "a", -1)).toEqual([]);
  });
});
