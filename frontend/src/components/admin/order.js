const place = (lesson) => (typeof lesson.order === "number" ? lesson.order : Infinity);

/** Dieselbe Reihenfolge wie im Lernpfad: erst der Platz, ohne Platz ans Ende nach Datum. */
export const byOrder = (a, b) => {
  const [first, second] = [place(a), place(b)];
  return first === second ? String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")) : first - second;
};

/**
 * Tauscht eine Lektion mit ihrem Nachbarn in derselben Kategorie. Liefert nur
 * die Plätze, die sich ändern. Fehlen Plätze oder sind sie doppelt, wird die
 * Kategorie neu durchgezählt, sonst bliebe das Verschieben ohne Wirkung.
 */
export function moveLesson(lessons, id, delta) {
  const list = [...lessons].sort(byOrder);
  const from = list.findIndex((lesson) => lesson.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= list.length) return [];
  const known = list.map((lesson) => lesson.order);
  const clean = known.every((order) => typeof order === "number") && new Set(known).size === known.length;
  [list[from], list[to]] = [list[to], list[from]];
  return list
    .map((lesson, i) => ({ id: lesson.id, order: clean ? known[i] : i, was: lesson.order }))
    .filter(({ order, was }) => order !== was)
    .map(({ id: lessonId, order }) => ({ id: lessonId, order }));
}
