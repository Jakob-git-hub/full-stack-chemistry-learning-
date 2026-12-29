// ---------------------------------------------------------------------------
// Angefangenes Molekül merken: Wer mittendrin aufhört, baut dort weiter.
// Es gibt immer nur einen Entwurf, den zuletzt angefassten.
// ---------------------------------------------------------------------------
const KEY = "chemvibe_lesson_draft";

export function readDraft(lessonId) {
  try {
    const draft = JSON.parse(localStorage.getItem(KEY));
    if (!draft || !Array.isArray(draft.atoms) || !Array.isArray(draft.bonds)) return null;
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

export function clearDraft(lessonId) {
  if (!readDraft(lessonId)) return;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nichts zu löschen
  }
}
