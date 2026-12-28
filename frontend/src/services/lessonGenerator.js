import { Account } from "appwrite";
import { client } from "./appwrite";

const BACKEND_API_URL = (
  import.meta.env.VITE_BACKEND_API_URL ||
  "https://chem-learner-02d4ba9375c6.herokuapp.com"
).replace(/\/+$/, "");

async function requestAdminEndpoint(path, options = {}, jwt = null) {
  const token = jwt ?? (await new Account(client).createJWT()).jwt;
  const response = await fetch(`${BACKEND_API_URL}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      "X-Appwrite-JWT": token,
    },
  });

  let result;
  try {
    result = await response.json();
  } catch {
    result = null;
  }

  if (!response.ok) {
    throw new Error(
      typeof result?.detail === "string"
        ? result.detail
        : `Backend-Anfrage fehlgeschlagen (HTTP ${response.status}).`
    );
  }

  return result;
}

export async function verifyAdminAccess() {
  const result = await requestAdminEndpoint("/admin/access");
  if (!result || typeof result.authorized !== "boolean") {
    throw new Error("Das Backend hat eine ungültige Antwort zurückgegeben.");
  }
  return result.authorized === true;
}


const GENERATION_POLL_INTERVAL_MS = 2500;
const GENERATION_TIMEOUT_MS = 8 * 60 * 1000;

/**
 * Ruft einen Lektions-Generierungs-Endpunkt auf und wartet auf das Ergebnis.
 *
 * Das Backend antwortet mit 202 { job_id, status: "pending" } und führt die
 * eigentliche Generierung im Hintergrund aus (Heroku-30-Sekunden-Limit); der
 * Job wird über GET /generate-jobs/{job_id} gepollt. Ältere Backends, die die
 * fertige Lektion direkt zurückgeben, werden weiterhin unterstützt.
 */
async function requestGeneration(path, body) {
  const { jwt } = await new Account(client).createJWT();
  const start = await requestAdminEndpoint(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    jwt
  );

  if (!start || typeof start.job_id !== "string") {
    // Synchrones (älteres) Backend: Lektion kommt direkt in der Antwort.
    return start;
  }

  const deadline = Date.now() + GENERATION_TIMEOUT_MS;
  for (;;) {
    if (Date.now() > deadline) {
      throw new Error(
        "Die Lektionserstellung dauert zu lange. Bitte versuche es erneut."
      );
    }
    await new Promise((resolve) =>
      setTimeout(resolve, GENERATION_POLL_INTERVAL_MS)
    );
    const job = await requestAdminEndpoint(
      `/generate-jobs/${encodeURIComponent(start.job_id)}`,
      {},
      jwt
    );
    if (job.status === "done") {
      return job.lesson;
    }
    if (job.status === "failed") {
      throw new Error(
        job.error ||
          "Die Lektion konnte nicht generiert werden. Bitte versuche es erneut."
      );
    }
    // "pending": weiter pollen
  }
}

function validateGeneratedLesson(result, lessonType, lessonFormat) {
  if (!result || typeof result.title !== "string") {
    throw new Error("Das Backend hat eine ungültige Antwort zurückgegeben.");
  }
  const returnedType = result.lesson_type || "molecule_builder";
  if (lessonFormat === "combined") {
    if (returnedType !== "combined") {
      throw new Error(
        "Das Backend unterstützt das kombinierte Lektionsformat noch nicht. Bitte das Heroku-Backend aktualisieren."
      );
    }
  } else if (returnedType !== lessonType) {
    throw new Error(
      "Das Backend unterstützt den ausgewählten Lektionstyp noch nicht. Bitte das Heroku-Backend aktualisieren."
    );
  }
  return result;
}

async function generateVia(
  path,
  { topic, difficulty, lessonType = "molecule_builder", lessonFormat = "single", formats }
) {
  const body = { topic, difficulty, lesson_type: lessonType };
  if (lessonFormat === "combined") {
    body.lesson_format = "combined";
    body.formats = formats || [];
  }
  const result = await requestGeneration(path, body);
  return validateGeneratedLesson(result, lessonType, lessonFormat);
}

export const generateLesson = (options) => generateVia("/generate-agent-lesson", options);

export const generateLessonViaSpider = (options) =>
  generateVia("/generate-spider-lesson", options);

/**
 * Meldet einen Lektionsabschluss an das Backend.
 *
 * Ist das Backend nicht erreichbar, wird { offline: true } zurückgegeben; der
 * UserProfileContext berechnet den Abschluss dann lokal. Der Demo-Modus ruft
 * diese Funktion nicht auf.
 */
export async function completeLesson({
  lessonId,
  xpReward,
  score,
  heartsRemaining,
  lessonTitle,
  lessonCategory,
  timeSpentSeconds,
}) {
  try {
    return await requestAdminEndpoint("/lessons/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lesson_id: lessonId,
        xp_reward: xpReward,
        score,
        hearts_remaining: heartsRemaining,
        lesson_title: lessonTitle,
        lesson_category: lessonCategory,
        time_spent_seconds: timeSpentSeconds,
      }),
    });
  } catch (err) {
    console.warn("Backend nicht erreichbar, Abschluss wird lokal berechnet:", err.message);
    return { offline: true };
  }
}

export async function publishLesson(lessonId) {
  return requestAdminEndpoint(`/lessons/${encodeURIComponent(lessonId)}/publish`, {
    method: "POST",
  });
}

export async function deleteLesson(lessonId) {
  return requestAdminEndpoint(`/lessons/${encodeURIComponent(lessonId)}`, {
    method: "DELETE",
  });
}

export async function fetchLessonsAdmin() {
  const data = await requestAdminEndpoint("/lessons");
  return Array.isArray(data) ? data : [];
}

export async function fetchLessonAdmin(lessonId) {
  return requestAdminEndpoint(`/lessons/${encodeURIComponent(lessonId)}`);
}

export async function updateLesson(lessonId, patch) {
  return requestAdminEndpoint(`/lessons/${encodeURIComponent(lessonId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function reorderLessons(updates) {
  return requestAdminEndpoint("/lessons/reorder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ updates }),
  });
}
