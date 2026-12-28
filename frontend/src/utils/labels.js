// ---------------------------------------------------------------------------
// Deutsche Anzeigenamen für gespeicherte (englische) Schlüssel
// ---------------------------------------------------------------------------

/** Bekannte Kategorien in der Reihenfolge, in der sie im Lernpfad erscheinen. */
export const CATEGORY_ORDER = [
  "Organic Chemistry",
  "Inorganic Chemistry",
  "Physical Chemistry",
  "Analytical",
];

const CATEGORY_LABELS = {
  "Organic Chemistry": "Organische Chemie",
  "Inorganic Chemistry": "Anorganische Chemie",
  "Physical Chemistry": "Physikalische Chemie",
  Analytical: "Analytik",
};

const DIFFICULTY_LABELS = { easy: "Einfach", medium: "Mittel", hard: "Schwer" };

const ACTIVITY_LABELS = {
  molecule_builder: "Molekül-Baukasten",
  tutorial: "Geführtes Tutorial",
  quiz: "Wissens-Quiz",
  combined: "Kombinierte Lektion",
};

export const categoryLabel = (key) => CATEGORY_LABELS[key] || key || "Ohne Kategorie";

export const difficultyLabel = (key) => DIFFICULTY_LABELS[key] || key || "Mittel";

/** Fehlender Typ = ältere Lektionen, die immer Molekül-Baukästen waren. */
export const activityLabel = (type) =>
  ACTIVITY_LABELS[type || "molecule_builder"] || "Lernaktivität";
