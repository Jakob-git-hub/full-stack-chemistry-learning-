// ---------------------------------------------------------------------------
// Die Zurück-Taste von Browser und Telefon. Die App hat keine eigenen Adressen,
// deshalb merkt sich jeder Eintrag im Verlauf den Weg dorthin als Stapel:
//   [{ view: "skilltree" }, { view: "lesson-in-progress", lessonId }, …]
// Unten liegt immer der Lernpfad. Wer dorthin geht, räumt den Stapel ab, und
// die nächste Zurück-Taste verlässt die App wie gewohnt.
// ---------------------------------------------------------------------------
const HOME = "skilltree";
// Der Knopf zur Seite darüber ist derselbe Schritt wie die Zurück-Taste.
const ABOVE = { "olympiad-problem": "olympiad", "olympiad-exam": "olympiad", "olympiad-exam-problem": "olympiad-exam" };
const isLesson = (entry) => entry?.view.startsWith("lesson");

function readStack() {
  const stack = window.history.state?.chemvibe;
  return Array.isArray(stack) && stack.length && stack.every((entry) => typeof entry?.view === "string") ? stack : null;
}

export function createViewHistory(first = { view: HOME }) {
  let stack = [first];
  let silent = 0; // eigene Schritte zurück, die die Ansicht nicht noch einmal wechseln

  const write = (method) => window.history[method]({ ...window.history.state, chemvibe: stack }, "");
  const back = (steps) => {
    stack = stack.slice(0, -steps);
    silent += 1;
    window.history.go(-steps);
  };

  return {
    /** Nach dem Neuladen: was zuletzt offen war, sonst nichts. */
    restore() {
      const found = readStack();
      if (found) stack = found;
      else write("replaceState");
      return found?.at(-1) ?? null;
    },

    /** Vor einem Wechsel innerhalb der App aufrufen. */
    visit(entry) {
      const top = stack.at(-1);
      if (entry.view === HOME) {
        if (stack.length > 1 && stack[0].view === HOME) return back(stack.length - 1);
        stack = [entry];
        return write("replaceState");
      }
      // „Zurück zur Lektion“ ist derselbe Schritt wie die Zurück-Taste.
      if (isLesson(entry) && !isLesson(top) && stack.at(-2)?.lessonId === entry.lessonId && isLesson(stack.at(-2))) return back(1);
      if (ABOVE[top.view] === entry.view && stack.at(-2)?.view === entry.view) return back(1);
      // Lektion, Ergebnis und nächste Lektion sind ein Schritt: Zurück führt immer aus ihnen heraus.
      const same = top.view === entry.view || (isLesson(top) && isLesson(entry));
      stack = same ? [...stack.slice(0, -1), entry] : [...stack, entry];
      return write(same ? "replaceState" : "pushState");
    },

    /** Ruft onMove(eintrag), wenn jemand die Zurück- oder Vorwärts-Taste drückt. */
    listen(onMove) {
      const onPop = () => {
        if (silent > 0) {
          silent -= 1;
          return;
        }
        stack = readStack() ?? [{ view: HOME }];
        onMove(stack.at(-1));
      };
      window.addEventListener("popstate", onPop);
      return () => window.removeEventListener("popstate", onPop);
    },
  };
}
