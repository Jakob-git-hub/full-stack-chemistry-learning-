import { describe, expect, it } from "vitest";
import { BASE_LESSONS } from "../data/baseLessons";
import { findLessons } from "./lessonSearch";

const quiz = (id, title, topic) => ({ id, title, topic, category: "Organische Chemie", challenge: { type: "quiz", question: "?", options: [] } });
const lessons = [
  ...BASE_LESSONS,
  quiz("gruppen", "Wer bin ich?", "o-gruppen"),
  quiz("sn", "Angriff von hinten", "o-sn"),
  quiz("ester", "Ester aus Säure und Alkohol", "o-saeurederivate"),
  quiz("aldol", "C-C-Bindungen knüpfen", "o-enolat"),
];
const ids = (query) => findLessons(query, lessons)?.map(({ lesson }) => lesson.id);

describe("findLessons", () => {
  it("sucht ohne Eingabe nichts", () => {
    expect(findLessons("", lessons)).toBeNull();
    expect(findLessons(" – ", lessons)).toBeNull();
  });

  it("findet den Titel vor dem Lernziel", () => {
    const found = ids("ester");
    expect(found[0]).toBe("ester");
    expect(found).toContain("gruppen");
  });

  it("findet das Lehrplanthema, auch kurz und klein geschrieben", () => {
    expect(ids("sn2")).toContain("sn");
    expect(ids("SN")).toContain("sn");
    expect(ids("aldol")).toEqual(["aldol"]);
  });

  it("findet Formeln mit normalen Ziffern", () => {
    expect(ids("CH4")[0]).toBe("demo-1");
  });

  it("nimmt Umlaute, ß und Bindestriche nicht genau", () => {
    expect(ids("saure alkohol")).toContain("ester");
    expect(ids("c c bindungen")).toContain("aldol");
    expect(ids("cc-bindungen")).toContain("aldol");
    expect(ids("SN-2")).toContain("sn");
  });

  it("übergeht Satzzeichen", () => {
    expect(ids("(SN2)")).toContain("sn");
    expect(ids("Ester.")[0]).toBe("ester");
    expect(findLessons("?!", lessons)).toBeNull();
  });

  it("findet alle Lektionen eines Kapitels über dessen Namen", () => {
    const [{ chapter }] = findLessons("methan", BASE_LESSONS);
    expect(findLessons(chapter, BASE_LESSONS).filter((hit) => hit.chapter === chapter).length).toBeGreaterThan(1);
  });

  it("verlangt alle Wörter und nennt das Kapitel", () => {
    expect(ids("ester quatsch")).toEqual([]);
    expect(findLessons("methan", BASE_LESSONS)[0]).toMatchObject({ lesson: { id: "demo-1" }, chapter: expect.any(String) });
  });
});
