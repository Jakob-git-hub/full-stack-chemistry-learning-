import { CURRICULUM_AREAS } from "../data/curriculum";
import { parseEquation, parseNumber } from "./grading";

// ---------------------------------------------------------------------------
// Was Redaktion und Lernseite über Olympiade-Aufgaben sagen.
// ---------------------------------------------------------------------------
export const AREAS = { ...Object.fromEntries(CURRICULUM_AREAS.map(({ key, label }) => [key, label])), gemischt: "Gemischt" };

export const decimal = (value) => String(value).replace(".", ",");
export const pointsOf = (value) => `${decimal(value)} ${value === 1 ? "Punkt" : "Punkte"}`;
/** „9 von 16 Punkten“ */
export const outOf = (value, max) => `${decimal(value)} von ${decimal(max)} ${max === 1 ? "Punkt" : "Punkten"}`;
export const factsOf = (problem) => [AREAS[problem.area] ?? problem.area, pointsOf(problem.points), `${problem.minutes} Minuten`].join(" · ");

/** Steht in der Antwort etwas? Selbst bewertete Teilaufgaben löst man auf Papier, dort fehlt nie etwas. */
export function isAnswered(part, answer) {
  if (part.type === "choice") return Boolean(answer?.selected?.length);
  if (part.type === "structure") return Boolean(answer?.atoms?.length);
  return Boolean(answer?.text?.trim());
}

/** Eine Eingabe, mit der die Bewertung nichts anfangen kann. */
export function isUnreadable(part, answer) {
  if (!isAnswered(part, answer)) return false;
  if (part.type === "number") return parseNumber(answer.text) === null;
  return part.type === "equation" && !parseEquation(answer.text);
}

/** Stand einer Aufgabe aus den eigenen Versuchen (neueste zuerst). */
export function progressOf(problemId, attempts) {
  const mine = attempts.filter(({ kind, problemIds }) => kind === "practice" && problemIds.length === 1 && problemIds[0] === problemId);
  const done = mine.filter(({ submittedAt }) => submittedAt);
  return {
    open: mine.find(({ submittedAt }) => !submittedAt) ?? null,
    last: done[0] ?? null,
    best: done.length ? Math.max(...done.map(({ points }) => points ?? 0)) : null,
  };
}
