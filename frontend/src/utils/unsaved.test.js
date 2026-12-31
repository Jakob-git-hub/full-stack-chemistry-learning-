import { beforeEach, describe, expect, it } from "vitest";
import { dropUnsaved, heartsNow, keepUnsaved, readUnsaved } from "./unsaved";

const lesson = (lessonId, heartsRemaining = 1) => ({ lessonId, heartsRemaining });

describe("Nicht gespeicherte Lektionen", () => {
  beforeEach(() => localStorage.clear());

  it("gehören zu einem Account und stehen dort nur einmal", () => {
    keepUnsaved("kim", lesson("a"));
    keepUnsaved("kim", lesson("a", 2));
    keepUnsaved("lou", lesson("a"));
    expect(readUnsaved("kim").map((item) => item.lesson)).toEqual([lesson("a", 2)]);
    dropUnsaved("kim", "a");
    expect(readUnsaved("kim")).toEqual([]);
    expect(readUnsaved("lou")).toHaveLength(1);
  });

  it("übersteht beschädigte Daten", () => {
    for (const broken of ["{", "null", '[null,{"userId":"kim"}]']) {
      localStorage.setItem("chemvibe_unsaved_lessons", broken);
      expect(readUnsaved("kim")).toEqual([]);
    }
  });

  it("nimmt keine Herzen weg, die seitdem nachgewachsen sind", () => {
    const item = { lesson: lesson("a", 1), finishedAt: "2026-01-01T10:00:00.000Z" };
    const at = (time) => heartsNow(item, Date.parse(`2026-01-01T${time}:00.000Z`));
    expect([at("10:05"), at("10:31"), at("23:00")]).toEqual([1, 2, 3]);
  });
});
