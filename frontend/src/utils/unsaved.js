// ---------------------------------------------------------------------------
// Geschaffte Lektionen, die das Backend noch nicht hat: Das Netz war weg oder
// die Sitzung abgelaufen. Sie bleiben im Browser, bis sie gespeichert sind,
// auch wenn jemand die App schließt. Jeder Eintrag gehört zu einem Account.
// ---------------------------------------------------------------------------
import { HEART_MINUTES, MAX_HEARTS } from "./hearts";

const KEY = "chemvibe_unsaved_lessons";
let memory = []; // falls der Browser nichts speichern lässt

function readAll() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((item) => item?.userId && item.lesson?.lessonId) : [];
  } catch {
    return memory;
  }
}

function writeAll(list) {
  memory = list;
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    // Dann gilt es nur, bis der Tab zugeht
  }
}

export const readUnsaved = (userId) => readAll().filter((item) => item.userId === userId);

/** knownAt: Abschluss derselben Lektion, der vor dem Versuch schon im Account stand. */
export function keepUnsaved(userId, lesson, knownAt = null, finishedAt = new Date().toISOString()) {
  const others = readAll().filter((item) => item.userId !== userId || item.lesson.lessonId !== lesson.lessonId);
  writeAll([...others, { userId, lesson, knownAt, finishedAt }]);
}

/** Ohne lessonId alles, was zu diesem Account gehört. */
export function dropUnsaved(userId, lessonId) {
  writeAll(readAll().filter((item) => item.userId !== userId || (lessonId && item.lesson.lessonId !== lessonId)));
}

/**
 * Kam nur die Antwort nicht an, steht im Account ein anderer Abschluss als vor dem Versuch.
 * Uhrzeiten taugen dafür nicht: Die Uhr des Geräts kann falsch gehen.
 */
export const hasArrived = ({ lesson, knownAt }, completed) => {
  const done = completed.find((e) => e.lessonId === lesson.lessonId);
  return Boolean(done) && (done.completedAt ?? null) !== (knownAt ?? null);
};

/** Seit dem Abschluss sind Herzen nachgewachsen. Der alte Stand nähme sie wieder weg. */
export function heartsNow({ lesson, finishedAt }, now = Date.now()) {
  const grown = Math.floor((now - Date.parse(finishedAt)) / (HEART_MINUTES * 60 * 1000)) || 0;
  return Math.min(MAX_HEARTS, (lesson.heartsRemaining ?? MAX_HEARTS) + Math.max(0, grown));
}
