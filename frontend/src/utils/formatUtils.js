// ---------------------------------------------------------------------------
// Shared formatting and counting utilities (deduplicated across components)
// ---------------------------------------------------------------------------

export function formatDate(iso) {
  if (!iso) return "—";
  const parsedDate = new Date(iso);
  return Number.isNaN(parsedDate.getTime())
    ? "—"
    : parsedDate.toLocaleDateString("de-DE", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

export function countAtomsByType(atoms) {
  const counts = {};
  (atoms || []).forEach((atom) => {
    counts[atom.type] = (counts[atom.type] || 0) + 1;
  });
  return counts;
}
