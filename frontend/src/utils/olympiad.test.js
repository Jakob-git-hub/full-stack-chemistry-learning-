import { describe, expect, it } from "vitest";
import { CURRICULUM } from "../data/curriculum";
import { TOPIC_MODELS } from "../data/topicModels";
import { modelForChallenge } from "./moleculeModel";
import { nextProblem, outcomeOf, slotOf } from "./olympiad";

const tried = (id, points, submittedAt = "2026-12-31") => ({ kind: "practice", problemIds: [id], points, submittedAt });

describe("Olympiade-Aufgaben", () => {
  it("hat für jedes Thema des Lehrplans ein Molekül, das sich zeichnen lässt", () => {
    expect(Object.keys(TOPIC_MODELS).sort()).toEqual(CURRICULUM.map(({ id }) => id).sort());
    Object.values(TOPIC_MODELS).forEach((target_smiles) => expect(modelForChallenge({ target_smiles }), target_smiles).toBeTruthy());
  });

  it("nimmt ohne bekanntes Thema den Kolben", () => {
    expect(slotOf({ topics: ["gibt-es-nicht"] })).toEqual({ shape: "flask" });
    expect(slotOf({ topics: ["o-redox"], order: null })).toEqual({ challenge: { target_smiles: "CO" } });
  });

  it("schlägt erst Angefangenes vor, dann Neues, dann das mit dem kleinsten Anteil an Punkten", () => {
    const problems = [{ id: "a", points: 10 }, { id: "b", points: 20 }, { id: "c", points: 10 }];
    const next = (...attempts) => nextProblem(problems, attempts)?.problem.id;
    expect(next()).toBe("a");
    expect(next(tried("a", 2), tried("c", null, null))).toBe("c");
    expect(next(tried("a", 2))).toBe("b");
    expect(next(tried("a", 6), tried("b", 10), tried("c", 9))).toBe("b");
    expect(nextProblem([], [])).toBeNull();
  });

  it("nennt nicht beantwortet nicht falsch", () => {
    const part = { type: "number", points: 2 };
    expect([2, 1, 0].map((points) => outcomeOf(part, points, true))).toEqual(["right", "half", "wrong"]);
    expect(outcomeOf(part, 0, false)).toBe("empty");
    expect(outcomeOf({ type: "self", points: 2 }, 0, true)).toBe("empty");
  });
});
