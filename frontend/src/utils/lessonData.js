// ---------------------------------------------------------------------------
// Aufgabe und Abschnitte einer Lektion, egal in welcher Form sie gespeichert
// sind. Kombinierte Lektionen liegen als {"type":"combined","sections":[…]} im
// Textfeld challenge, ältere Daten im Feld sections.
// ---------------------------------------------------------------------------
function parse(raw) {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn("Fehler beim Parsen des challenge-Felds:", err.message);
    return raw;
  }
}
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function readLessonData(doc) {
  const stored = parse(doc.challenge);
  const combined = isObject(stored) && (stored.type === "combined" || Array.isArray(stored.sections));
  const list = parse((combined && stored.sections) || doc.sections);
  const sections = (Array.isArray(list) ? list : [])
    .map(parse)
    .filter(isObject)
    .map((section) => (section.challenge ? { ...section, challenge: parse(section.challenge) } : section));
  return {
    challenge: combined ? null : stored,
    sections,
    difficulty: stored?.difficulty ?? sections.find((section) => section.challenge?.difficulty)?.challenge.difficulty ?? null,
  };
}
