import { describe, it, expect } from "vitest";
import { CURRICULUM, CURRICULUM_AREAS } from "../data/curriculum";
import { ACTIVITIES } from "../components/admin/GenerateForm";
import { levelDifficulty, topicStatus, curriculumProgress } from "./curriculum";

describe("Lehrplan-Daten", () => {
  it("enthält 35 Themen", () => {
    expect(CURRICULUM.length).toBe(35);
  });

  it("hat eindeutige IDs", () => {
    const ids = CURRICULUM.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("ordnet jedes Thema bekannten Bereichen zu", () => {
    const keys = CURRICULUM_AREAS.map((a) => a.key);
    CURRICULUM.forEach((t) => expect(keys).toContain(t.area));
  });

  it("verwendet nur bekannte Aufgabentypen", () => {
    CURRICULUM.forEach((t) =>
      t.types.forEach((type) => expect(Object.keys(ACTIVITIES)).toContain(type))
    );
  });

  it("hat 2 bis 3 Lernziele, die mit einem Punkt enden", () => {
    CURRICULUM.forEach((t) => {
      expect(t.goals.length).toBeGreaterThanOrEqual(2);
      expect(t.goals.length).toBeLessThanOrEqual(3);
      t.goals.forEach((g) => expect(g.endsWith(".")).toBe(true));
    });
  });
});

describe("levelDifficulty", () => {
  it("bildet Niveau auf Schwierigkeit ab", () => {
    expect(levelDifficulty(1)).toBe("easy");
    expect(levelDifficulty(2)).toBe("medium");
    expect(levelDifficulty(3)).toBe("hard");
  });
});

describe("topicStatus", () => {
  const topic = CURRICULUM[0].id;

  it("ist 'none' ohne Lektionen", () => {
    expect(topicStatus(topic, [])).toBe("none");
  });

  it("behandelt fehlende Lektionsliste wie eine leere Liste", () => {
    expect(topicStatus(topic, null)).toBe("none");
    expect(topicStatus(topic, undefined)).toBe("none");
  });

  it("ist 'draft' bei einem Entwurf", () => {
    expect(topicStatus(topic, [{ topic, status: "draft" }])).toBe("draft");
  });

  it("ist 'published', wenn Entwurf und veröffentlicht vorliegen", () => {
    const lessons = [
      { topic, status: "draft" },
      { topic, status: "published" },
    ];
    expect(topicStatus(topic, lessons)).toBe("published");
  });

  it("zählt freie Themen wie 'Aceton' zu keinem Thema", () => {
    expect(topicStatus(topic, [{ topic: "Aceton", status: "draft" }])).toBe("none");
  });
});

describe("curriculumProgress", () => {
  it("zählt bei leerer Lektionsliste alle Themen als offen und schlägt das erste vor", () => {
    const progress = curriculumProgress([]);
    expect(progress.total).toBe(CURRICULUM.length);
    expect(progress.none).toBe(CURRICULUM.length);
    expect(progress.published).toBe(0);
    expect(progress.draft).toBe(0);
    expect(progress.next.id).toBe(CURRICULUM[0].id);
  });

  it("liefert next = null, wenn jedes Thema eine Lektion hat", () => {
    const lessons = CURRICULUM.map((t) => ({ topic: t.id, status: "draft" }));
    const progress = curriculumProgress(lessons);
    expect(progress.draft).toBe(CURRICULUM.length);
    expect(progress.next).toBeNull();
  });
});
