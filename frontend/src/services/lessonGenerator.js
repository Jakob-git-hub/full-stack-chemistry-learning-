import { Account } from "appwrite";
import { client } from "./appwrite";

const BACKEND_API_URL = (
  import.meta.env.VITE_BACKEND_API_URL ||
  "https://chemvibe-backend.herokuapp.com"
).replace(/\/+$/, "");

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
}) {
  const result = await requestAdminEndpoint("/generate-agent-lesson", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, difficulty, lesson_type: lessonType }),
  });
  if (!result || typeof result.title !== "string") {
    throw new Error("Das Backend hat eine ungültige Antwort zurückgegeben.");
  }
  if ((result.lesson_type || "molecule_builder") !== lessonType) {
    throw new Error(
      "Das Backend unterstützt den ausgewählten Lektionstyp noch nicht. Bitte das Heroku-Backend aktualisieren."
    );
  }
  return result;
}

export async function completeLesson({
  lessonId,
  xpReward,
  score,
  heartsRemaining,
  lessonTitle,
  lessonCategory,
  timeSpentSeconds,
}) {
  return requestAdminEndpoint("/lessons/complete", {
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
