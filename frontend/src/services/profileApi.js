import { Account } from "appwrite";
import { client } from "./appwrite";
import { requestAdminEndpoint } from "./lessonGenerator";

// ---------------------------------------------------------------------------
// Das eigene Profil ändern. XP, Streak, Herzen und Einstellungen schreibt nur
// das Backend; jede Funktion liefert das gespeicherte Profil-Dokument zurück.
// ---------------------------------------------------------------------------

// Ein JWT gilt 15 Minuten, und Appwrite begrenzt, wie oft man eines anfordern darf.
const JWT_LIFETIME = 10 * 60 * 1000;
let session = null; // { userId, jwt, until }

async function jwtFor(userId) {
  if (session?.userId !== userId || session.until < Date.now()) {
    const { jwt } = await new Account(client).createJWT();
    session = { userId, jwt, until: Date.now() + JWT_LIFETIME };
  }
  return session.jwt;
}

/** Anfrage im Namen des angemeldeten Nutzers, auch für olympiadApi.js. */
export async function request(userId, method, path, body) {
  const send = async () =>
    requestAdminEndpoint(
      path,
      { method, ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) },
      await jwtFor(userId)
    );
  try {
    return await send();
  } catch (err) {
    if (err?.status !== 401) throw err;
    session = null; // Nach Ab- und Anmelden gilt das alte JWT nicht mehr.
    return send();
  }
}

export const ensureProfile = (userId) => request(userId, "POST", "/profile");
export const loseHeart = (userId) => request(userId, "POST", "/profile/hearts/lose");
export const refillHearts = (userId) => request(userId, "POST", "/profile/hearts/refill");
export const resetProgress = (userId) => request(userId, "POST", "/profile/reset");
export const saveSettings = (userId, settings) => request(userId, "PATCH", "/profile/settings", settings);
export const answerDaily = (userId, { lessonId, section, optionId }) =>
  request(userId, "POST", "/daily", { lesson_id: lessonId, section, option_id: optionId });
export const savePractice = (userId, answers) =>
  request(userId, "POST", "/practice", {
    answers: answers.map(({ lessonId, section, correct }) => ({ lesson_id: lessonId, section: section ?? null, correct })),
  });

/** Löscht Account und Profil auf dem Server, danach alles, was die App in diesem Browser gespeichert hat. */
export async function deleteAccount(userId, password) {
  await request(userId, "POST", "/account/delete", { password });
  session = null;
  try {
    localStorage.clear();
  } catch {
    // Ohne Speicher liegt hier auch nichts
  }
}
