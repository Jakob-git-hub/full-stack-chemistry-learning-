import { Account } from "appwrite";
import { client } from "./appwrite";

const BACKEND_API_URL = (
  import.meta.env.VITE_BACKEND_API_URL ||
  "https://chemvibe-backend.herokuapp.com"
).replace(/\/+$/, "");

const COMPLETED_LESSONS_KEY = "chemvibe_completed_lessons";

/** Demo-Modus: Appwrite ist nicht konfiguriert (keine VITE_APPWRITE_PROJECT_ID). */
function isDemoMode() {
  return !import.meta.env.VITE_APPWRITE_PROJECT_ID;
}

/** Liest den Array abgeschlossener Lektionen aus localStorage. */
function readCompletedLessons() {
  try {
    const raw = localStorage.getItem(COMPLETED_LESSONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn(
      "Konnte abgeschlossene Lektionen nicht aus localStorage lesen:",
      err.message
    );
    return [];
  }
}

/** Speichert den Array abgeschlossener Lektionen in localStorage. */
function writeCompletedLessons(entries) {
  try {
    localStorage.setItem(COMPLETED_LESSONS_KEY, JSON.stringify(entries));
  } catch (err) {
    console.warn(
      "Konnte abgeschlossene Lektionen nicht in localStorage speichern:",
      err.message
    );
  }
}

async function requestAdminEndpoint(path, options = {}) {
  const { jwt } = await new Account(client).createJWT();
  const response = await fetch(`${BACKEND_API_URL}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      "X-Appwrite-JWT": jwt,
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

export async function generateLesson({
  topic,
  difficulty,
  lessonType = "molecule_builder",
  lessonFormat = "single",
  formats,
}) {
  const body = { topic, difficulty, lesson_type: lessonType };
  if (lessonFormat === "combined") {
    body.lesson_format = "combined";
    body.formats = formats || [];
  }
  const result = await requestAdminEndpoint("/generate-agent-lesson", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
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

/**
 * Markiert eine Lektion als abgeschlossen.
 *
 * Im Demo-Modus (Appwrite nicht konfiguriert) oder wenn das Backend nicht
 * erreichbar ist, wird der Abschluss in localStorage unter
 * `chemvibe_completed_lessons` persistiert und ein backend-ähnliches Ergebnis
 * ({ xp, level, streak, leveledUp, lessonEntry }) zurückgegeben, sodass die
 * UI nicht abstürzt.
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
  const completeLocally = () => {
    const entries = readCompletedLessons();
    const entry = {
      lessonId,
      title: lessonTitle,
      category: lessonCategory,
      completedAt: new Date().toISOString(),
      score,
      xpEarned: xpReward,
      heartsRemaining,
      timeSpentSeconds,
    };
    const existingIndex = entries.findIndex((e) => e.lessonId === lessonId);
    const updated =
      existingIndex >= 0
        ? entries.map((e, i) => (i === existingIndex ? entry : e))
        : [...entries, entry];
    writeCompletedLessons(updated);

    const totalXp = updated.reduce((sum, e) => sum + (e.xpEarned || 0), 0);
    const previousXp = totalXp - (xpReward || 0);
    const level = Math.floor(totalXp / 100) + 1;
    const previousLevel = Math.floor(previousXp / 100) + 1;
    const completedDays = new Set(
      updated.map((e) => e.completedAt?.slice(0, 10))
    ).size;

    return {
      xp: totalXp,
      level,
      streak: completedDays,
      leveledUp: level > previousLevel,
      lessonEntry: entry,
    };
  };

  // Demo-Modus: Appwrite nicht konfiguriert → lokaler Fallback
  if (isDemoMode()) {
    return completeLocally();
  }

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
    // Backend nicht erreichbar → lokaler Fallback, damit die UI nicht abstürzt
    console.warn(
      "Backend nicht erreichbar, speichere Lektionsabschluss lokal:",
      err.message
    );
    return completeLocally();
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
