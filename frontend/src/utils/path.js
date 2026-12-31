// ---------------------------------------------------------------------------
// Der Lernpfad: Lektionen in Kapitel sortiert. Rein, ohne Appwrite-Zugriff.
// ---------------------------------------------------------------------------
import { CURRICULUM, CURRICULUM_CHAPTERS } from "../data/curriculum";
import { categoryKey, categoryLabel } from "./labels";

const CHAPTER_OF_TOPIC = new Map(CURRICULUM_CHAPTERS.flatMap((chapter) => chapter.topics.map((topic) => [topic, chapter])));

/** Das Kapitel zum Thema, sonst das des Fachs, sonst eines mit dem Namen der Kategorie. */
function chapterOf(lesson) {
  const category = categoryKey(lesson.category);
  return (
    CHAPTER_OF_TOPIC.get(lesson.topic) ??
    CURRICULUM_CHAPTERS.find((chapter) => chapter.category === category || chapter.title === category) ?? {
      key: `category-${category}`,
      title: categoryLabel(category),
    }
  );
}

/**
 * Kapitel mit mindestens einer Lektion, in Lehrplan-Reihenfolge, eigene
 * Kategorien dahinter. Innerhalb eines Kapitels gilt die Reihenfolge der
 * Liste, also die aus der Redaktion.
 */
export function buildChapters(lessons) {
  const chapters = new Map(CURRICULUM_CHAPTERS.map((chapter) => [chapter.key, { ...chapter, lessons: [] }]));
  for (const lesson of lessons) {
    const chapter = chapterOf(lesson);
    if (!chapters.has(chapter.key)) chapters.set(chapter.key, { ...chapter, lessons: [] });
    chapters.get(chapter.key).lessons.push(lesson);
  }
  return [...chapters.values()].filter((chapter) => chapter.lessons.length > 0);
}

/** Alle Lektionen in der Reihenfolge des Lernpfads. */
export const inPathOrder = (lessons) => buildChapters(lessons).flatMap((chapter) => chapter.lessons);

/**
 * Was man nach der Lektion kann. Im Lehrplan sind die Lernziele ein laufender
 * Satz: Nur das erste beginnt schon so, wie es allein stehen kann.
 */
export function goalsOf(lesson) {
  const goals = CURRICULUM.find((topic) => topic.id === lesson?.topic)?.goals ?? [];
  return goals.map((goal, i) => {
    const text = goal.replace(/\.$/, "");
    return i === 0 ? text : text[0].toUpperCase() + text.slice(1);
  });
}
