import { describe, expect, it } from "vitest";
import doc from "../test-fixtures/combinedLesson.json";
import { formulaOf, kindOf, lessonKind, startLabel } from "./labels";
import { readLessonData } from "./lessonData";
import { buildSections } from "./sections";
import { mixed, retroTask, sortingTask, spectrumTask } from "./tasks";

const saved = JSON.parse(doc.challenge);
const kinds = (lesson) => buildSections(lesson).map((section) => (section.challenge ? kindOf(section.challenge) : section.type));
const ALL = ["theory", "theory", "sort", "reaction", "spectrum", "retro"];

describe("kombinierte Lektionen", () => {
  it.each([
    ["im Feld challenge", doc],
    ["als Liste", { ...doc, challenge: null, sections: saved.sections }],
    ["als Liste von JSON-Texten", { ...doc, challenge: null, sections: saved.sections.map((item) => JSON.stringify(item)) }],
    ["als ein JSON-Text", { ...doc, challenge: null, sections: JSON.stringify(saved.sections) }],
  ])("behalten alle Abschnitte: %s", (_, stored) => {
    const lesson = { ...stored, ...readLessonData(stored) };
    expect(kinds(lesson)).toEqual(ALL);
    expect(lesson.difficulty).toBe("medium");
    expect(lessonKind(lesson)).toBe("sort");
    expect(startLabel(lesson)).toBe("Lektion starten");
    expect(formulaOf(lesson)).toBe("4 Aufgaben");
  });

  it("überspringen unlösbare Aufgaben, solange eine andere bleibt", () => {
    const broken = { type: "challenge", title: "Kaputt", challenge: { type: "retrosynthesis", target_smiles: "CCO" } };
    const quiz = { type: "challenge", title: "Quiz", challenge: { type: "quiz", options: [{ id: "a", text: "A" }] } };
    const lesson = { title: "T", challenge: null, sections: [broken, quiz] };
    expect(kinds(lesson)).toEqual(["quiz"]);
    expect(lessonKind(lesson)).toBe("quiz");
    expect(kinds({ ...lesson, sections: [broken] })).toEqual(["later"]);
  });
});

describe("Aufgaben ohne Lösung sind nicht spielbar", () => {
  const task = (type) => saved.sections.find((section) => section.challenge?.type === type).challenge;
  it.each([
    ["drag_drop_groups", { matches: { c1: "g1" } }],
    ["reaction_arrow", { components: [{ role: "reactant", label: "A" }] }],
    ["spectroscopy_match", { correct: "z" }],
    ["spectroscopy_match", { peaks: [{ shift: "?" }] }],
    ["retrosynthesis", { steps: undefined }],
    ["retrosynthesis", { allowed_reactions: ["Oxidation", "Hydrierung"] }],
  ])("%s", (type, change) => {
    expect(kindOf(task(type))).not.toBe("later");
    expect(kindOf({ ...task(type), ...change })).toBe("later");
  });

  it("liest NMR und IR von rechts, die Masse von links", () => {
    const at = (spectrum_type, ...shifts) =>
      spectrumTask({ ...task("spectroscopy_match"), spectrum_type, peaks: shifts.map((shift) => ({ shift })) }).peaks.map((peak) => peak.words[0]);
    expect(at("hnmr", 1.2, "3,7")).toEqual(["3,7 ppm", "1,2 ppm"]);
    expect(at("ir", 1715, 2950)).toEqual(["2950 cm⁻¹", "1715 cm⁻¹"]);
    expect(at("ms", 43, 15)).toEqual(["m/z 15", "m/z 43"]);
  });

  it("mischt fest und behält jeden Eintrag", () => {
    const names = ["Veresterung", "Oxidation", "Hydrierung", "Substitution"];
    expect(mixed(names, String)).toEqual(mixed([...names].reverse(), String));
    expect(sortingTask(task("reaction_arrow")).items).toHaveLength(4);
    expect(retroTask(task("retrosynthesis")).options).toHaveLength(3);
  });
});
