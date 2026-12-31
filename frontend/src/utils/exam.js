import { TOPIC_MODELS } from "../data/topicModels";
import { CURRICULUM } from "../data/curriculum";
import { AREAS } from "./olympiad";

// ---------------------------------------------------------------------------
// Probeklausur: Mischung, Uhr und Auswertung. Gewählt werden die Aufgaben auf
// dem Server (EXAM_MIX in backend/olympiad.py), dort läuft auch die Uhr.
// ---------------------------------------------------------------------------
export const EXAM_MIX = { gemischt: 1, anorganisch: 2, physikalisch: 2, organik: 2, analytik: 1 };
export const EXAM_SIZE = Object.values(EXAM_MIX).reduce((sum, count) => sum + count, 0);
export const EXAM_MINUTES = 180;

/** Wie viele der acht Plätze die Sammlung schon füllt. */
export const placesFilled = (problems) =>
  Object.entries(EXAM_MIX).reduce((sum, [area, count]) => sum + Math.min(count, problems.filter((problem) => problem.area === area).length), 0);

/** „2 h 59 min“, in den letzten zehn Minuten „9:32“ */
export function timeLeft(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (seconds <= 600) return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const minutes = Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}\u00a0h ${String(minutes % 60).padStart(2, "0")}\u00a0min` : `${minutes}\u00a0min`;
}

/** So lange wurde geschrieben, höchstens die volle Zeit. */
export const minutesTaken = ({ startedAt, submittedAt }) =>
  Math.min(EXAM_MINUTES, Math.max(1, Math.round((Date.parse(submittedAt) - Date.parse(startedAt)) / 60000)));

const pointsIn = (result) => Object.values(result ?? {}).reduce((sum, { points }) => sum + points, 0);
export const problemPoints = (attempt, id) => pointsIn(attempt.result?.[id]);

/** Punkte je Bereich, in der Reihenfolge der Klausur: [{ area, label, points, max }] */
export const areasOf = (attempt) =>
  Object.keys(EXAM_MIX)
    .map((area) => {
      const problems = attempt.problems.filter((problem) => problem.area === area);
      return {
        area,
        label: AREAS[area],
        points: problems.reduce((sum, { id }) => sum + problemPoints(attempt, id), 0),
        max: problems.reduce((sum, { points }) => sum + points, 0),
      };
    })
    .filter(({ max }) => max > 0);

/** Automatisch und selbst bewertete Punkte getrennt. */
export function pointsByKind(attempt) {
  const parts = Object.values(attempt.result ?? {}).flatMap((result) => Object.values(result));
  const of = (kind) => parts.filter((part) => part.kind === kind).reduce((sum, { points }) => sum + points, 0);
  return { auto: of("auto"), self: of("self") };
}

/** Die Themen mit dem kleinsten Anteil an Punkten, zu denen es eine Lektion gibt: [{ topic, title, points, max, lesson }] */
export function weakestTopics(attempt, lessons, count = 2) {
  const topics = new Map();
  attempt.problems.forEach(({ id, content }) =>
    content.parts.forEach((part) => {
      const { points, max } = topics.get(part.topic) ?? { points: 0, max: 0 };
      topics.set(part.topic, { points: points + (attempt.result?.[id]?.[part.id]?.points ?? 0), max: max + part.points });
    })
  );
  return [...topics]
    .map(([topic, sums]) => ({ topic, ...sums, title: CURRICULUM.find(({ id }) => id === topic)?.title, lesson: lessons.find((lesson) => lesson.topic === topic) }))
    .filter(({ points, max, title, lesson }) => title && lesson && points < max)
    .sort((a, b) => a.points / a.max - b.points / b.max || b.max - a.max)
    .slice(0, count);
}

/** Das Fach eines Themas, für CutOut. */
export const topicSlot = (topic) => (TOPIC_MODELS[topic] ? { challenge: { target_smiles: TOPIC_MODELS[topic] } } : { shape: "flask" });
