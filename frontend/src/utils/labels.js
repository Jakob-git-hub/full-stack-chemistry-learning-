// ---------------------------------------------------------------------------
// Anzeigetexte. Gespeichert und verglichen werden weiterhin die Rohwerte
// ("Organic Chemistry", "easy"), übersetzt wird erst beim Anzeigen.
// ---------------------------------------------------------------------------
import { modelForChallenge, toSubscript } from "./moleculeModel";
import { retroTask, sortingTask, spectrumTask } from "./tasks";

export const CATEGORIES = [
  { key: "Organic Chemistry", label: "Organische Chemie" },
  { key: "Inorganic Chemistry", label: "Anorganische Chemie" },
  { key: "Physical Chemistry", label: "Physikalische Chemie" },
  { key: "Analytical", label: "Analytik" },
];

const DIFFICULTIES = { easy: "einfach", medium: "mittel", hard: "schwer" };

export const categoryLabel = (key) =>
  CATEGORIES.find((category) => category.key === key)?.label ?? key ?? "Weitere Lektionen";

/** Lektionen nennen ihren Bereich mal "Organic Chemistry", mal "Organische Chemie". Beides ist derselbe. */
export const categoryKey = (name) => CATEGORIES.find((category) => category.label === name)?.key ?? name;

/** Bekannte Bereiche in fester Reihenfolge, weitere alphabetisch dahinter. */
export function sortCategories(keys) {
  const known = CATEGORIES.map((category) => category.key).filter((key) => keys.includes(key));
  const extra = keys.filter((key) => !known.includes(key)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...known, ...extra];
}

export const difficultyLabel = (key) => DIFFICULTIES[key] ?? "mittel";

/** "Methan aufbauen" → "Methan". Andere Titel bleiben, wie sie sind. */
export const lessonName = (lesson) =>
  (lesson?.title || "Unbenannte Lektion").replace(/\s+(aufbauen|bauen)$/i, "");

const KINDS = {
  molecule_builder: "build",
  quiz: "quiz",
  multiple_choice: "quiz",
  tutorial: "tutorial",
  mechanism_step: "tutorial",
  drag_drop_groups: "sort",
  reaction_arrow: "reaction",
  spectroscopy_match: "spectrum",
  retrosynthesis: "retro",
};

/**
 * Was in einer Aufgabe zu tun ist: build, quiz, tutorial, sort, reaction,
 * spectrum oder retro. "read" heißt nur Lesetext, "later" eine Aufgabe, der
 * etwas zum Lösen fehlt.
 */
export function kindOf(challenge) {
  if (!challenge) return "read";
  const kind = KINDS[challenge.type ?? "molecule_builder"] ?? "later";
  const solvable = {
    build: () => challenge.target_atoms?.length > 0 || modelForChallenge(challenge) !== null,
    quiz: () => challenge.options?.length > 0,
    tutorial: () => challenge.steps?.length > 0,
    sort: () => sortingTask(challenge) !== null,
    reaction: () => sortingTask(challenge) !== null,
    spectrum: () => spectrumTask(challenge) !== null,
    retro: () => retroTask(challenge) !== null,
  }[kind];
  return !solvable || solvable() ? kind : "later";
}

/** Die Aufgabe einer Lektion; kombinierte Lektionen haben sie in einem Abschnitt. */
const tasksIn = (lesson) => (lesson?.sections ?? []).map((section) => section.challenge).filter(Boolean);
export function taskOf(lesson) {
  if (lesson?.challenge) return lesson.challenge;
  const tasks = tasksIn(lesson);
  return tasks.find((task) => kindOf(task) !== "later") ?? tasks[0] ?? null;
}

/** Lösbare Aufgaben einer kombinierten Lektion, sonst 1. */
const taskCount = (lesson) => (lesson?.challenge ? 1 : tasksIn(lesson).filter((task) => kindOf(task) !== "later").length);

export const lessonKind = (lesson) => kindOf(taskOf(lesson));
export const isBuild = (lesson) => lessonKind(lesson) === "build";

const NAMES = { quiz: "Quiz", tutorial: "Anleitung", sort: "Zuordnung", reaction: "Reaktion", spectrum: "Spektrum", retro: "Retrosynthese" };

/** Die Formel, wie sie im Text der Lektion steht, sonst die Summenformel, sonst die Art der Lektion. */
export function formulaOf(lesson) {
  const tasks = taskCount(lesson);
  if (tasks > 1) return `${tasks} Aufgaben`;
  const kind = lessonKind(lesson);
  if (kind !== "build") return NAMES[kind] ?? "Lesetext";
  const written = /\(([A-Z][A-Za-z0-9₀-₉()]*)\)/.exec(lesson?.theory ?? "")?.[1];
  return written ? toSubscript(written) : modelForChallenge(taskOf(lesson))?.formula ?? "Molekül";
}

const STARTS = {
  quiz: "Quiz starten",
  tutorial: "Schritt für Schritt starten",
  sort: "Stoffe zuordnen",
  reaction: "Reaktion ordnen",
  spectrum: "Spektrum deuten",
  retro: "Synthese planen",
};

/** Verb und Ergebnis auf dem Startknopf. */
export function startLabel(lesson) {
  if (taskCount(lesson) > 1) return "Lektion starten";
  const kind = lessonKind(lesson);
  if (kind !== "build") return STARTS[kind] ?? "Lektion lesen";
  return /\s(aufbauen|bauen)$/i.test(lesson?.title ?? "")
    ? `${lessonName(lesson)} bauen`
    : "Molekül bauen";
}

const FACT_START = /^(?:💡\s*)?Wusstest du(?:\s+schon)?\s*[?:,-]*\s*/i;

/** Trennt den Theorietext in Absätze und den „Wusstest du schon?“-Hinweis. */
export function parseTheory(theory = "") {
  return theory
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) =>
      FACT_START.test(part) || part.startsWith("💡")
        ? { type: "fact", text: part.replace(FACT_START, "").replace(/^💡\s*/, "") }
        : { type: "text", text: part }
    );
}

/**
 * Der erste Satz der Theorie als Kurzbeschreibung. Name und Formel stehen
 * schon groß darüber: "Methan (CH₄) ist das einfachste Alkan." → "Das einfachste Alkan."
 */
export function teaser(theory = "", name = "") {
  const first = parseTheory(theory).find((part) => part.type === "text")?.text ?? "";
  const end = first.search(/[.!?](\s|$)/);
  const sentence = end > 0 ? first.slice(0, end + 1) : first;
  const rest = name && sentence.startsWith(name) ? sentence.slice(name.length).replace(/^\s*\([^)]*\)/, "") : "";
  const claim = /^\s+ist\s+((?:das|der|die|ein|eine)\s.+)$/s.exec(rest)?.[1];
  return claim ? claim[0].toUpperCase() + claim.slice(1) : sentence;
}

/** 1156 → "1.156" */
export const count = (n) => Number(n || 0).toLocaleString("de-DE");

export const plural = (n, one, many) => `${count(n)} ${n === 1 ? one : many}`;

/**
 * Schriftgrad für große Namen: Das längste Wort füllt höchstens die Spalte
 * (0,7 em je Zeichen, gemessen an ChemVibe Sans 850/120), lange Titel bleiben
 * kleiner. Braucht einen Behälter mit container-type: inline-size.
 */
export function displaySize(name, max = 7) {
  const longest = Math.max(1, ...name.split(/[\s-]+/).map((word) => word.length));
  const step = name.length <= 10 ? 1 : name.length <= 20 ? 0.75 : name.length <= 44 ? 0.55 : 0.42;
  return `clamp(1.75rem, calc(100cqi / ${(longest * 0.7).toFixed(2)}), ${(max * step).toFixed(2)}rem)`;
}

/** "heute", "gestern", "vor 12 Tagen" */
export function daysAgo(iso, now = new Date()) {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const day = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  const days = Math.max(0, day(now) - day(then));
  return days === 0 ? "heute" : days === 1 ? "gestern" : `vor ${days} Tagen`;
}
