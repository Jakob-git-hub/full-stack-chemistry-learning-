// Hilfsfunktionen für den Olympiade-Lehrplan. Rein, ohne Appwrite-Zugriff.
import { CURRICULUM } from "../data/curriculum";

/** Niveau 1–3 → Schwierigkeit der Lektion. */
export function levelDifficulty(level) {
  return { 1: "easy", 2: "medium", 3: "hard" }[level] ?? "medium";
}

/**
 * Status eines Themas aus den Lektionen. Eine Lektion gehört zum Thema,
 * wenn ihr Attribut `topic` die Themen-ID trägt. Veröffentlicht schlägt Entwurf.
 */
export function topicStatus(topicId, lessons) {
  const mine = (lessons ?? []).filter((lesson) => lesson.topic === topicId);
  if (mine.some((lesson) => lesson.status === "published")) return "published";
  if (mine.length) return "draft";
  return "none";
}

/** Fortschritt über alle Themen; `next` ist das erste Thema ohne Lektion. */
export function curriculumProgress(lessons, curriculum = CURRICULUM) {
  const progress = { total: curriculum.length, published: 0, draft: 0, none: 0, next: null };
  for (const topic of curriculum) {
    const status = topicStatus(topic.id, lessons);
    progress[status] += 1;
    if (status === "none" && progress.next === null) progress.next = topic;
  }
  return progress;
}
