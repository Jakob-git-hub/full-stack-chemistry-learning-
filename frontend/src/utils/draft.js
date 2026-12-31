import { elementOf } from "./elements";

// ---------------------------------------------------------------------------
// Angefangene Lektion merken: Wer mittendrin aufhört, macht dort weiter.
// Es gibt immer nur einen Entwurf, den zuletzt angefassten.
//   { lessonId, sectionIndex, atoms, bonds, work, savedAt }
// work ist der Stand einer Aufgabe ohne Molekül, in der Form, die sie selbst liest.
// ---------------------------------------------------------------------------
const KEY = "chemvibe_lesson_draft";

const isAtom = (atom) => typeof atom?.id === "string" && typeof atom.type === "string" && Boolean(elementOf(atom.type, atom)) && Number.isFinite(atom.x) && Number.isFinite(atom.y);

/** Ein beschädigter Entwurf darf die Lektion nicht abstürzen lassen, sonst tut er es bei jedem Öffnen. */
function isSound(draft) {
  if (!draft?.lessonId || !Array.isArray(draft.atoms) || !Array.isArray(draft.bonds) || !draft.atoms.every(isAtom)) return false;
  const ids = new Set(draft.atoms.map((atom) => atom.id));
  return draft.bonds.every((bond) => ids.has(bond?.atom1) && ids.has(bond.atom2));
}

export function readDraft(lessonId) {
  try {
    const draft = JSON.parse(localStorage.getItem(KEY));
    if (!isSound(draft)) return null;
    return !lessonId || draft.lessonId === lessonId ? draft : null;
  } catch {
    return null;
  }
}

export function writeDraft(draft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Ohne Speicher gibt es eben keinen Entwurf
  }
}

/** Mit lessonId nur den Entwurf dieser Lektion, sonst jeden. */
export function clearDraft(lessonId) {
  if (lessonId && !readDraft(lessonId)) return;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nichts zu löschen
  }
}
