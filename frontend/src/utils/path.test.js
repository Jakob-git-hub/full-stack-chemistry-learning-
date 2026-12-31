import { describe, expect, it } from "vitest";
import { BASE_LESSONS } from "../data/baseLessons";
import { CURRICULUM, CURRICULUM_CHAPTERS } from "../data/curriculum";
import { buildChapters, goalsOf, inPathOrder } from "./path";

const lesson = (id, topic, category = "Organische Chemie") => ({ id, topic, category, title: id });
const shape = (lessons) => buildChapters(lessons).map(({ title, lessons: items }) => [title, items.map(({ id }) => id)]);

describe("Kapitel des Lernpfads", () => {
  it("enthalten jedes Lehrplanthema genau einmal, in der Reihenfolge des Lehrplans", () => {
    expect(CURRICULUM_CHAPTERS.flatMap((chapter) => chapter.topics)).toEqual(CURRICULUM.map((topic) => topic.id));
  });

  it("folgen dem Lehrplan, auch wenn die Lektionen anders ankommen", () => {
    expect(
      shape([
        lesson("vsepr", "i-bindung", "Anorganische Chemie"),
        lesson("ir", "a-ir", "Analytik und Spektroskopie"),
        lesson("sn", "o-sn"),
        lesson("namen", "o-nomenklatur"),
        ...BASE_LESSONS,
      ])
    ).toEqual([
      ["Erste Moleküle", ["demo-1", "demo-2", "demo-3"]],
      ["Grundlagen der Organik", ["namen"]],
      ["Reaktionsmechanismen", ["sn"]],
      ["Analytik und Spektroskopie", ["ir"]],
      ["Anorganische Chemie", ["vsepr"]],
    ]);
  });

  it("behalten innerhalb eines Kapitels die Reihenfolge der Redaktion", () => {
    expect(inPathOrder([lesson("b", "o-elim"), lesson("a", "o-sn")]).map(({ id }) => id)).toEqual(["b", "a"]);
  });

  it("nehmen Lektionen ohne Thema nach Fach auf, eigene Kategorien ans Ende", () => {
    expect(
      shape([
        lesson("eigene", "Sonstiges", "Farbstoffe"),
        lesson("aceton", "Aceton"),
        lesson("salz", undefined, "Inorganic Chemistry"),
        lesson("spektrum", null, "Analytik und Spektroskopie"),
      ])
    ).toEqual([
      ["Erste Moleküle", ["aceton"]],
      ["Analytik und Spektroskopie", ["spektrum"]],
      ["Anorganische Chemie", ["salz"]],
      ["Farbstoffe", ["eigene"]],
    ]);
  });
});

describe("goalsOf", () => {
  it("macht aus den Lernzielen einzelne Stichpunkte", () => {
    expect(goalsOf({ topic: "o-nomenklatur" })).toEqual([
      "Alkane, Alkene, Alkine und einfache funktionelle Verbindungen benennen",
      "Aus einem Namen die Struktur zeichnen",
    ]);
    expect(goalsOf({ topic: "o-bindung" })[0]).toMatch(/^sp³/);
    expect(goalsOf({ topic: "Aceton" })).toEqual([]);
  });
});
