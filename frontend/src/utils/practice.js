// ---------------------------------------------------------------------------
// Üben: welche Ankreuzfragen aus geschafften Lektionen dran sind. Gemerkt wird
// im Profil (Feld practice, Backend POST /practice), hier nur ausgewählt.
// Stellen-Schlüssel und Fragen kommen aus utils/daily.js.
// ---------------------------------------------------------------------------
import { placeOf, questionsIn } from "./daily";
import { dayKey } from "./streak";

export const PRACTICE_SIZE = 8;
export const MAX_PRACTICE = 180; // dasselbe Limit wie im Backend

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Alle Ankreuzfragen aus geschafften Lektionen, jede mit ihrem gespeicherten Eintrag (oder undefined). */
function poolOf({ lessons = [], completed = [], practice }) {
  const done = new Set((completed ?? []).map((entry) => (typeof entry === "string" ? entry : entry?.lessonId)));
  const stored = isObject(practice) ? practice : {};
  return lessons
    .filter(({ id }) => done.has(id))
    .flatMap((lesson) => questionsIn(lesson))
    .map((task) => ({ ...task, entry: stored[placeOf(task)] }));
}

const wrongOf = (task) => task.entry?.wrong === true;
const byLastPractice = (a, b) => (a.entry?.at ?? "").localeCompare(b.entry?.at ?? "");

/**
 * Die Fragen für eine Runde: zuerst falsch Beantwortete, das am längsten her ist,
 * dann nie geübte, dann die richtig Beantworteten, das am längsten her ist.
 * @returns {{ lesson, section, challenge }[]}
 */
export function practiceRound(state, size = PRACTICE_SIZE) {
  const pool = poolOf(state);
  const wrong = pool.filter(wrongOf).sort(byLastPractice);
  const fresh = pool.filter((task) => !task.entry);
  const right = pool.filter((task) => task.entry && !wrongOf(task)).sort(byLastPractice);
  return [...wrong, ...fresh, ...right].slice(0, size).map(({ lesson, section, challenge }) => ({ lesson, section, challenge }));
}

/** Zahlen für die Karte auf dem Lernpfad: alle Fragen und davon die falschen. */
export function practiceCounts(state) {
  const pool = poolOf(state);
  return { total: pool.length, wrong: pool.filter(wrongOf).length };
}

// Bei einem Überlauf fliegen zuerst die richtigen Einträge raus, dann die ältesten.
const rank = (entry) => [entry?.wrong === true ? 1 : 0, typeof entry?.at === "string" ? entry.at : ""];
function trim(practice) {
  const extra = Object.keys(practice).length - MAX_PRACTICE;
  if (extra <= 0) return practice;
  const drop = new Set(
    Object.keys(practice)
      .sort((a, b) => {
        const [wrongA, atA] = rank(practice[a]);
        const [wrongB, atB] = rank(practice[b]);
        return wrongA - wrongB || atA.localeCompare(atB);
      })
      .slice(0, extra)
  );
  return Object.fromEntries(Object.entries(practice).filter(([key]) => !drop.has(key)));
}

/**
 * Neues Übungsobjekt nach einigen Antworten. Das alte bleibt unverändert; bei
 * mehreren Antworten zur selben Stelle zählt die letzte.
 * @param {{ lessonId: string, section: number | null, correct: boolean }[]} answers
 */
export function recordAnswers(practice, answers, now = Date.now()) {
  const next = { ...(isObject(practice) ? practice : {}) };
  for (const { lessonId, section, correct } of answers) {
    next[`${lessonId}:${section ?? "-"}`] = { at: dayKey(now), wrong: !correct };
  }
  return trim(next);
}
