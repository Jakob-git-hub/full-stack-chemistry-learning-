import { Account } from "appwrite";
import { client } from "./appwrite";
import { createDefaultProfile } from "./profileData";

const BACKEND_API_URL = (
  import.meta.env.VITE_BACKEND_API_URL ||
  "https://chem-learner-02d4ba9375c6.herokuapp.com"
).replace(/\/+$/, "");

const COMPLETED_LESSONS_KEY = "chemvibe_completed_lessons";

/** Demo-Modus: Appwrite ist nicht konfiguriert (keine VITE_APPWRITE_PROJECT_ID). */
function isDemoMode() {
  return !import.meta.env.VITE_APPWRITE_PROJECT_ID;
}

const DEMO_PROFILE_KEY = "chemvibe_demo_profile"; // gleiche Shape wie UserProfileContext

const entryLessonId = (e) => (typeof e === "string" ? e : e?.lessonId);

/** Streak wie im UserProfileContext (getNextStreak) berechnen. */
function nextStreak(streak, lastLessonDate, today) {
  if (lastLessonDate === today) return streak;
  const yesterday = new Date(`${today}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return lastLessonDate === yesterday.toISOString().slice(0, 10) ? streak + 1 : 1;
}

/** Liest das Demo-Profil aus localStorage (Shape wie UserProfileContext), sonst null. */
function readDemoProfile() {
  try {
    const raw = localStorage.getItem(DEMO_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return { ...createDefaultProfile(true), ...parsed };
  } catch (err) {
    console.warn("Konnte Demo-Profil nicht aus localStorage lesen:", err.message);
    return null;
  }
}

function writeDemoProfile(profile) {
  try {
    localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(profile));
  } catch (err) {
    console.warn("Konnte Demo-Profil nicht in localStorage speichern:", err.message);
  }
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
    const error = new Error(
      typeof result?.detail === "string"
        ? result.detail
        : `Backend-Anfrage fehlgeschlagen (HTTP ${response.status}).`
    );
    error.status = response.status;
    throw error;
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
  const result = await requestGeneration("/generate-agent-lesson", body);
  return validateGeneratedLesson(result, lessonType, lessonFormat);
}

/** Holt den exakten Prompt, den der Admin in ein beliebiges LLM kopiert. */
export async function fetchImportPrompt({
  topic,
  difficulty,
  lessonType,
  lessonFormat = "single",
  formats,
  sourceText,
  learningGoals,
}) {
  const result = await requestAdminEndpoint("/lessons/prompt", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      topic,
      difficulty,
      lesson_type: lessonType,
      lesson_format: lessonFormat,
      formats: lessonFormat === "combined" ? formats || [] : undefined,
      source_text: sourceText?.trim() || undefined,
      learning_goals: learningGoals?.length ? learningGoals : undefined,
    }),
  });
  if (!result || typeof result.prompt !== "string") {
    throw new Error("Das Backend hat eine ungültige Antwort zurückgegeben.");
  }
  return result.prompt;
}

/** Speichert das vom Admin eingefügte LLM-JSON als Entwurf. */
export async function importLesson({ jsonText, topic }) {
  const result = await requestAdminEndpoint("/lessons/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      json_text: jsonText,
      topic: topic?.trim() || undefined,
    }),
  });
  if (!result || typeof result.title !== "string") {
    throw new Error("Das Backend hat eine ungültige Antwort zurückgegeben.");
  }
  return result;
}

/**
 * Markiert eine Lektion als abgeschlossen.
 *
 * Im Demo-Modus (Appwrite nicht konfiguriert) wird der Abschluss in
 * localStorage persistiert und ein backend-ähnliches Ergebnis ({ xp, level,
 * streak, leveledUp, lessonEntry, offline: true }) zurückgegeben. Der
 * Offline-Fallback greift nur, wenn das Backend nicht erreichbar ist (z. B.
 * „Failed to fetch“). Antwortet der Server mit einem Fehler (HTTP-Status) oder
 * weist Appwrite die Sitzung ab, wird der Fehler geworfen, damit die UI einen
 * erneuten Versuch anbieten kann, statt still Erfolg zu melden. Der Abschluss
 * wird sowohl unter `chemvibe_completed_lessons` (Abwärtskompatibilität) als
 * auch – in derselben Shape, die UserProfileContext liest und schreibt – im
 * Demo-Profil unter `chemvibe_demo_profile` gespiegelt, damit XP, Level,
 * Streak, Herzen und Lernverlauf in der UI sichtbar sind.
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
    const existingIndex = entries.findIndex((e) => entryLessonId(e) === lessonId);
    const completedEntries =
      existingIndex >= 0
        ? entries.map((e, i) => (i === existingIndex ? entry : e))
        : [...entries, entry];
    writeCompletedLessons(completedEntries);

    const totalXp = completedEntries.reduce(
      (sum, e) => sum + (e.xpEarned || 0),
      0
    );
    const completedDaysSet = new Set(
      completedEntries
        .map((e) => (typeof e === "string" ? null : e.completedAt?.slice(0, 10)))
        .filter(Boolean)
    );

    // Den Abschluss zusätzlich in das Demo-Profil (`chemvibe_demo_profile`)
    // spiegeln – dieselbe Shape, die UserProfileContext liest und schreibt –,
    // damit die UI XP, Level, Streak, Herzen und Lernverlauf auch ohne
    // Backend/Appwrite widerspiegelt.
    const today = new Date().toISOString().slice(0, 10);
    const demoProfile = readDemoProfile();
    const baseCompleted =
      demoProfile && Array.isArray(demoProfile.completedLessons)
        ? demoProfile.completedLessons
        : completedEntries;
    const replaced = baseCompleted.find((e) => entryLessonId(e) === lessonId);
    const replacedXp =
      replaced && typeof replaced !== "string" ? Number(replaced.xpEarned) || 0 : 0;

    let xp;
    let level;
    let streak;
    let leveledUp;
    if (demoProfile) {
      // Profil-basiert akkumulieren (XP kann auch aus Nicht-Lektions-Quellen stammen)
      const prevXp = (typeof demoProfile.xp === "number" ? demoProfile.xp : 0) - replacedXp;
      const prevLevel =
        typeof demoProfile.level === "number"
          ? demoProfile.level
          : Math.floor(prevXp / 100) + 1;
      xp = prevXp + (xpReward || 0);
      level = Math.floor(xp / 100) + 1;
      leveledUp = level > prevLevel;
      streak = nextStreak(demoProfile.streak || 0, demoProfile.lastLessonDate, today);
    } else {
      // Kein Demo-Profil vorhanden: Werte aus den gespeicherten Abschlüssen ableiten
      xp = totalXp;
      level = Math.floor(xp / 100) + 1;
      leveledUp = level > Math.floor((totalXp - (xpReward || 0)) / 100) + 1;
      // Streak = aufeinanderfolgende Tage rückwärts ab heute (nicht: distinct days ever)
      let streakCount = 0;
      let cursor = today;
      while (completedDaysSet.has(cursor)) {
        streakCount++;
        const day = new Date(`${cursor}T00:00:00.000Z`);
        day.setUTCDate(day.getUTCDate() - 1);
        cursor = day.toISOString().slice(0, 10);
      }
      streak = streakCount;
    }

    const demoIndex = baseCompleted.findIndex(
      (e) => entryLessonId(e) === lessonId
    );
    const updatedDemoCompleted =
      demoIndex >= 0
        ? baseCompleted.map((e, i) => (i === demoIndex ? entry : e))
        : [...baseCompleted, entry];

    writeDemoProfile({
      ...(demoProfile ?? createDefaultProfile(true)),
      completedLessons: updatedDemoCompleted,
      xp,
      level,
      streak,
      lastLessonDate: today,
      hearts: heartsRemaining ?? demoProfile?.hearts ?? 3,
    });

    return {
      xp,
      level,
      streak,
      leveledUp,
      lessonEntry: entry,
      offline: true,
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
    // Der Server hat geantwortet (HTTP-Fehler) oder Appwrite hat die Sitzung
    // abgelehnt: nicht still lokal speichern, sondern den Fehler weitergeben.
    if (
      typeof err?.status === "number" ||
      (typeof err?.code === "number" && err.code >= 400)
    ) {
      console.error(
        "Lektionsabschluss konnte nicht gespeichert werden:",
        err.message
      );
      throw err;
    }
    // Backend nicht erreichbar → lokaler Fallback, damit die UI nicht abstürzt
    console.warn(
      "Backend nicht erreichbar, speichere Lektionsabschluss lokal:",
      err.message
    );
    return completeLocally();
  }
}

export async function generateLessonViaSpider({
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
  const result = await requestGeneration("/generate-spider-lesson", body);
  return validateGeneratedLesson(result, lessonType, lessonFormat);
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
