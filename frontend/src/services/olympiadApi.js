import { requestAdminEndpoint } from "./lessonGenerator";
import { request } from "./profileApi";

// ---------------------------------------------------------------------------
// Olympiade-Aufgaben. Die App liest sie nie direkt aus Appwrite: Nur das
// Backend kennt die Lösungen (backend/olympiad.py).
// ---------------------------------------------------------------------------

// Für die Redaktion
const PATH = "/olympiad/admin/problems";
const one = (id) => `${PATH}/${encodeURIComponent(id)}`;

/** Alle Aufgaben samt Lösung, Entwürfe und veröffentlichte. */
export const fetchAllProblems = () => requestAdminEndpoint(PATH);

/** Prüft das JSON auf dem Server und speichert es als Entwurf. */
export const importProblem = (jsonText) =>
  requestAdminEndpoint(PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json_text: jsonText }),
  });

export const publishProblem = (id) => requestAdminEndpoint(`${one(id)}/publish`, { method: "POST" });
export const deleteProblem = (id) => requestAdminEndpoint(one(id), { method: "DELETE" });

/**
 * Für Lernende: alles, was die Olympiade-Seite braucht. Der Demo-Modus hat
 * dieselben Funktionen in olympiadDemo.js.
 */
export function olympiadFor(userId) {
  const attempt = (id) => `/olympiad/attempts/${encodeURIComponent(id)}`;
  return {
    owner: userId,
    /** Veröffentlichte Aufgaben ohne Inhalt */
    problems: () => request(userId, "GET", "/olympiad/problems"),
    /** Eine Aufgabe ohne Lösung */
    problem: (id) => request(userId, "GET", `/olympiad/problems/${encodeURIComponent(id)}`),
    /** Eigene Versuche ohne Antworten, neueste zuerst */
    attempts: () => request(userId, "GET", "/olympiad/attempts"),
    /** Beginnt eine Aufgabe oder setzt den offenen Versuch fort */
    start: (problemId) => request(userId, "POST", "/olympiad/attempts", { problem_id: problemId }),
    /** answers: { [Teilaufgabe]: Antwort }, auch nur die geänderten */
    save: (id, problemId, answers) => request(userId, "PATCH", attempt(id), { answers: { [problemId]: answers } }),
    /** Gibt ab. Bei einem schon abgegebenen Versuch: Ergebnis und Lösungen noch einmal */
    submit: (id) => request(userId, "POST", `${attempt(id)}/submit`),
    /** Selbst vergebene Punkte; ersetzt alle früheren */
    rate: (id, problemId, { points, checked }) =>
      request(userId, "PUT", `${attempt(id)}/result`, { self_points: { [problemId]: points }, checked: { [problemId]: checked } }),
  };
}
