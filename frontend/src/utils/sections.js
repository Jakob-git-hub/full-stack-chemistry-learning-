// ---------------------------------------------------------------------------
// Eine Lektion ist eine Folge von Schritten: erst lesen, dann tun.
// ---------------------------------------------------------------------------
import { kindOf } from "./labels";

const GENERIC = /^(theorie|einführung|grundlagen)$/i;

/**
 * Schritte einer Lektion. Fehlt die Aufgabe in den Abschnitten, kommt sie ans
 * Ende, fehlt die Theorie, kommt sie an den Anfang. Eine unlösbare Aufgabe
 * entfällt, solange eine andere übrig bleibt: Sie wäre eine Sackgasse.
 */
export function buildSections(lesson) {
  const challenge = lesson?.challenge;
  const task = challenge && { id: "challenge", type: "challenge", title: "Aufgabe", challenge };
  const theory = lesson?.theory && { id: "theory", type: "theory", title: "Theorie", content: lesson.theory };
  if (lesson?.sections?.length) {
    const all = lesson.sections
      .map((section, i) => ({
        id: section.id || `section-${i}`,
        type: section.type || "theory",
        title: section.title || `Abschnitt ${i + 1}`,
        content: section.content,
        challenge: section.challenge ?? (section.type === "challenge" ? challenge : undefined),
      }))
      .filter((section) => (section.type === "challenge" ? section.challenge : section.content));
    const playable = all.filter((section) => section.type !== "challenge" || kindOf(section.challenge) !== "later");
    const sections = playable.some((section) => section.type === "challenge") ? playable : all;
    const told = !theory || sections.some((section) => section.content?.trim() === lesson.theory.trim());
    const asked = !task || sections.some((section) => section.type === "challenge");
    return [...(told ? [] : [theory]), ...sections, ...(asked ? [] : [task])];
  }
  return [theory, task].filter(Boolean);
}

/** Überschrift eines Leseschritts: der eigene Titel, wenn er etwas sagt, sonst der der Lektion. */
export const headingOf = (section, lesson, index) =>
  index > 0 && section.title && !GENERIC.test(section.title) ? section.title : lesson?.title || "Unbenannte Lektion";

const ACTIVITY = { build: "Molekül-Baukasten", quiz: "Quiz", tutorial: "Schritt für Schritt", sort: "Zuordnung", reaction: "Reaktionsgleichung", spectrum: "Spektrum", retro: "Retrosynthese" };
export const activityName = (section) =>
  section.type === "challenge" ? ACTIVITY[kindOf(section.challenge)] ?? "Aufgabe" : section.title;

/** Aufgaben, deren Erklärung erst mit der richtigen Lösung erscheint. */
const EXPLAINED = new Set(["quiz", "spectrum", "sort", "reaction"]);
export const explains = (section) => section?.type === "challenge" && EXPLAINED.has(kindOf(section.challenge));

const ONWARD = {
  build: "Losbauen",
  quiz: "Zum Quiz",
  tutorial: "Zur Anleitung",
  sort: "Zur Zuordnung",
  reaction: "Zur Reaktion",
  spectrum: "Zum Spektrum",
  retro: "Zur Retrosynthese",
};

/** Was der Knopf am Ende eines Leseschritts tut. */
export function onwardLabel(next) {
  if (!next) return "Lektion abschließen";
  if (next.type !== "challenge") return `Weiter: ${next.title}`;
  return ONWARD[kindOf(next.challenge)] ?? "Zur Aufgabe";
}
