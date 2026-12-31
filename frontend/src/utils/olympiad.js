import { CURRICULUM_AREAS } from "../data/curriculum";
import { TOPIC_MODELS } from "../data/topicModels";
import { parseEquation, parseNumber } from "./grading";

// ---------------------------------------------------------------------------
// Was Redaktion und Lernseite über Olympiade-Aufgaben sagen.
// ---------------------------------------------------------------------------
export const AREAS = { ...Object.fromEntries(CURRICULUM_AREAS.map(({ key, label }) => [key, label])), gemischt: "Gemischt" };

export const decimal = (value) => String(value).replace(".", ",");
export const pointsOf = (value) => `${decimal(value)}\u00a0${value === 1 ? "Punkt" : "Punkte"}`;
/** „9 von 16 Punkten“ */
export const outOf = (value, max) => `${decimal(value)} von ${decimal(max)} ${max === 1 ? "Punkt" : "Punkten"}`;
export const factsOf = (problem) => [AREAS[problem.area] ?? problem.area, pointsOf(problem.points), `${problem.minutes}\u00a0Minuten`].join(" · ");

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

/** Das Fach einer Aufgabe: das Molekül eines ihrer Themen, sonst der Kolben. Für CutOut. */
export function slotOf({ topics = [], order = 0 }) {
  const known = topics.filter((topic) => TOPIC_MODELS[topic]);
  return known.length ? { challenge: { target_smiles: TOPIC_MODELS[known[Math.abs(order) % known.length]] } } : { shape: "flask" };
}

/** Was als Nächstes dran ist: Angefangenes, dann Neues, dann das mit dem kleinsten Anteil an Punkten. */
export function nextProblem(problems, attempts) {
  const rows = problems.map((problem) => ({ problem, ...progressOf(problem.id, attempts) }));
  const share = ({ best, problem }) => best / problem.points;
  return rows.find(({ open }) => open) ?? rows.find(({ best }) => best === null) ?? rows.sort((a, b) => share(a) - share(b))[0] ?? null;
}

/** Wie eine bewertete Teilaufgabe ausging: right, half, wrong oder empty. */
export function outcomeOf(part, points, answered) {
  if (points >= part.points) return "right";
  if (points > 0) return "half";
  return answered && part.type !== "self" ? "wrong" : "empty";
}
