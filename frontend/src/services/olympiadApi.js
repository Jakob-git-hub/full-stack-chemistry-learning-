import { requestAdminEndpoint } from "./lessonGenerator";

// ---------------------------------------------------------------------------
// Olympiade-Aufgaben für die Redaktion. Die App liest sie nie direkt aus
// Appwrite: Nur das Backend kennt die Lösungen (backend/olympiad.py).
// ---------------------------------------------------------------------------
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
