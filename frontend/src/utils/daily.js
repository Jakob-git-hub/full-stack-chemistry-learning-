// ---------------------------------------------------------------------------
// Tagesaufgabe: jeden Tag eine Ankreuzfrage aus einer geschafften Lektion.
// Geprüft und gespeichert wird im Backend (POST /daily), hier wird ausgewählt.
// ---------------------------------------------------------------------------
import { kindOf } from "./labels";
import { dayKey } from "./streak";

export const DAILY_XP = 10;

export const placeOf = ({ lesson, section }) => `${lesson.id}:${section ?? "-"}`;
export const solutionOf = (challenge) => challenge?.correct_option_id ?? challenge?.correct;

/** Ankreuzfragen einer Lektion. section ist der Platz unter den Abschnitten, null bei nur einer Aufgabe. */
export function questionsIn(lesson) {
  const tasks = lesson.sections?.length
    ? lesson.sections.map(({ challenge }, section) => ({ lesson, section, challenge }))
    : [{ lesson, section: null, challenge: lesson.challenge }];
  return tasks.filter(
    ({ challenge }) => challenge && kindOf(challenge) === "quiz" && challenge.options.some(({ id }) => id === solutionOf(challenge))
  );
}

/** Was heute schon beantwortet ist, sonst null. */
export const answeredToday = (daily, now = Date.now()) => (daily?.date === dayKey(now) ? daily : null);

/**
 * Die Frage für heute: aus der Lektion, die am längsten nicht dran war, und dort
 * die am längsten nicht gestellte. Ist sie beantwortet, steht die Antwort dabei.
 * @returns {{ lesson, section, challenge, day, answer } | null}
 */
export function dailyTask({ lessons = [], completed = [], daily = null }, now = Date.now()) {
  const answer = answeredToday(daily, now);
  if (answer) {
    const lesson = lessons.find(({ id }) => id === answer.lessonId);
    const task = lesson && questionsIn(lesson).find(({ section }) => section === (answer.section ?? null));
    return task ? { ...task, day: dayKey(now), answer } : null;
  }

  const doneAt = new Map(completed.map((entry) => (typeof entry === "string" ? [entry, ""] : [entry.lessonId, entry.completedAt ?? ""])));
  const seenAt = (task) => daily?.seen?.[placeOf(task)] ?? "";
  const pools = lessons
    .filter(({ id }) => doneAt.has(id))
    .map((lesson) => {
      const tasks = questionsIn(lesson);
      const last = [doneAt.get(lesson.id).slice(0, 10), ...tasks.map(seenAt)].sort().at(-1);
      return { tasks, last };
    })
    .filter(({ tasks }) => tasks.length > 0)
    .sort((a, b) => a.last.localeCompare(b.last));
  if (!pools.length) return null;
  const [task] = [...pools[0].tasks].sort((a, b) => seenAt(a).localeCompare(seenAt(b)));
  return { ...task, day: dayKey(now), answer: null };
}
