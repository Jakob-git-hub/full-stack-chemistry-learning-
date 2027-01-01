// ---------------------------------------------------------------------------
// Suche im Lernpfad: über Titel, Molekül, Formel, Lehrplanthema, Lernziele und
// Kapitel der geladenen Lektionen. Rein, ohne Netz.
// ---------------------------------------------------------------------------
import { CURRICULUM } from "../data/curriculum";
import { formulaOf, lessonName } from "./labels";
import { buildChapters, goalsOf } from "./path";

const TOPIC_TITLES = new Map(CURRICULUM.map(({ id, title }) => [id, title]));

/** NFKD macht aus ₄ eine 4 und trennt Umlaute in Buchstabe und Zeichen. */
const plain = (text) =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[\s\u2010-\u2015-]+/g, " ")
    .trim();

/** Kurze Wörter müssen am Wortanfang stehen, sonst passt fast alles. */
const holds = (text, word) => (word.length > 2 ? text.includes(word) : text.split(/[^a-z0-9]+/).some((part) => part.startsWith(word)));

/**
 * Lektionen zur Suche, die besten zuerst: erst Name und Formel, dann Thema,
 * Lernziele und Kapitel. Leere Suche: null.
 * @returns {{ lesson, chapter: string }[] | null}
 */
export function findLessons(query, lessons) {
  const text = plain(query);
  if (!/[a-z0-9]/.test(text)) return null;
  const words = text.split(" ");
  return buildChapters(lessons)
    .flatMap((chapter) =>
      chapter.lessons.map((lesson) => {
        const fields = [
          [lesson.title, lessonName(lesson), formulaOf(lesson)],
          [TOPIC_TITLES.get(lesson.topic)],
          goalsOf(lesson),
          [chapter.title],
        ].map((parts) => plain(parts.filter(Boolean).join(" · ")));
        // Ein Treffer ist so gut wie sein schwächstes Wort.
        const ranks = words.map((word) => fields.findIndex((field) => holds(field, word)));
        return { lesson, chapter: chapter.title, rank: ranks.includes(-1) ? null : Math.max(...ranks) };
      })
    )
    .filter(({ rank }) => rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .map(({ lesson, chapter }) => ({ lesson, chapter }));
}
