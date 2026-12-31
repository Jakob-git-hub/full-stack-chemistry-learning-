// ---------------------------------------------------------------------------
// Antworten auf Olympiade-Aufgaben sichern. Jede Änderung liegt sofort im
// Browser und geht kurz danach an den Server. Ohne Netz bleibt sie liegen und
// wird nachgereicht: von allein, sobald es wieder geht, oder beim nächsten Öffnen.
// ---------------------------------------------------------------------------
const KEY = "chemvibe_olympiad_unsent"; // { [Account]: { [Ort]: { attemptId, parts } } }, Ort: Aufgabe, in der Klausur „exam/Aufgabe“
const SAVE_AFTER = 1000;
const RETRY_AFTER = 15000;

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

function change(owner, problemId, update) {
  try {
    const all = readAll();
    const { [problemId]: draft, ...others } = all[owner] ?? {};
    const next = update(draft);
    const mine = next && Object.keys(next.parts).length ? { ...others, [problemId]: next } : others;
    const left = Object.fromEntries(Object.entries({ ...all, [owner]: mine }).filter(([, drafts]) => Object.keys(drafts).length));
    if (Object.keys(left).length) localStorage.setItem(KEY, JSON.stringify(left));
    else localStorage.removeItem(KEY);
  } catch {
    // Ohne Speicher zählt nur, was der Server hat
  }
}

/** Was von dieser Aufgabe noch nicht beim Server ist: { attemptId, parts }, sonst null. */
export const readUnsent = (owner, problemId) => readAll()[owner]?.[problemId] ?? null;
export const dropUnsent = (owner, problemId) => change(owner, problemId, () => null);
/** Fortschritt zurückgesetzt: Auch was noch hier liegt, wird vergessen. */
export function forgetUnsent(owner) {
  Object.keys(readAll()[owner] ?? {}).forEach((problemId) => dropUnsent(owner, problemId));
}

const entries = Object.entries;
const isEmpty = (object) => Object.keys(object).length === 0;
/** Der Server hat die Anfrage verstanden und abgelehnt: Noch einmal dasselbe zu schicken hilft nicht. */
export const isRefusal = ({ status }) => status >= 400 && status < 500 && ![401, 408, 429].includes(status);

/**
 * source     olympiadFor(userId) oder die Demo
 * place      wo die Antworten im Browser liegen; in der Klausur nicht dort, wo die Übung liegt
 * attemptId  offener Versuch; fehlt er, beginnt ihn die erste Antwort
 * unsent     Antworten, die beim letzten Mal liegen geblieben sind
 * onStatus   ("saving" | "saved" | "offline" | "refused", Fehler)
 */
export function createAnswerSaver({ source, problemId, place = problemId, attemptId = null, unsent = {}, onStatus }) {
  let id = attemptId;
  let waiting = unsent;
  let running = null;
  let timer = 0;
  let closed = false;

  const tell = (...status) => !closed && onStatus?.(...status);
  const later = (delay) => {
    clearTimeout(timer);
    if (!closed) timer = setTimeout(() => flush().catch(() => {}), delay);
  };

  async function send() {
    if (id === null) {
      ({ id } = await source.start(problemId));
      change(source.owner, place, (draft) => draft && { ...draft, attemptId: id });
    }
    while (!isEmpty(waiting)) {
      const batch = waiting;
      await source.save(id, problemId, batch);
      waiting = Object.fromEntries(entries(waiting).filter(([part, answer]) => answer !== batch[part]));
      // Nur entfernen, was angekommen ist: In einem zweiten Tab kann schon Neueres liegen.
      change(source.owner, place, (draft) => draft && {
        ...draft,
        parts: Object.fromEntries(entries(draft.parts).filter(([part, answer]) => JSON.stringify(answer) !== JSON.stringify(batch[part]))),
      });
    }
  }

  /** Schickt alles, was wartet. Scheitert mit einem Fehler, wenn das nicht geht. */
  function flush() {
    clearTimeout(timer);
    running ??= send()
      .then(
        () => tell("saved"),
        (err) => {
          const refused = isRefusal(err);
          tell(refused ? "refused" : "offline", err);
          if (!refused) later(RETRY_AFTER);
          throw err;
        }
      )
      .finally(() => {
        running = null;
      });
    return running;
  }

  const onOnline = () => !isEmpty(waiting) && flush().catch(() => {});
  window.addEventListener("online", onOnline);
  if (!isEmpty(waiting)) later(0);

  return {
    set(part, answer) {
      waiting = { ...waiting, [part]: answer };
      change(source.owner, place, (draft) => ({ attemptId: id, parts: { ...(draft?.attemptId === id ? draft.parts : {}), ...waiting } }));
      tell("saving");
      later(SAVE_AFTER);
    },
    /** Alles sichern und den Versuch nennen, auch wenn noch gar nichts beantwortet ist. */
    async settle() {
      await flush();
      // Während des Sendens kann noch eine Eingabe dazugekommen sein.
      if (!isEmpty(waiting)) await flush();
      return id;
    },
    close() {
      window.removeEventListener("online", onOnline);
      clearTimeout(timer);
      if (!isEmpty(waiting)) flush().catch(() => {});
      closed = true;
    },
  };
}
