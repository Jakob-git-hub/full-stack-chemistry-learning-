import { Analytics, Client, Databases, ID, Query, Tracking } from "appwrite";

// ---------------------------------------------------------------------------
// Appwrite Web SDK Konfiguration
// Reads endpoint and project ID from Vite env vars, falling back to the
// defaults defined in frontend/.env.example when the env vars are not set.
// ---------------------------------------------------------------------------
const client = new Client();

// Endpoint und Project ID stammen ausschließlich aus Vite-Umgebungsvariablen
// (VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID). Es gibt keine
// hardcodierten Fallbacks: fehlt die Konfiguration, läuft die App im
// Demo-Modus (siehe UserProfileContext), statt versehentlich eine fremde
// Appwrite-Projekt anzusprechen. `setEndpoint` wird nur aufgerufen, wenn
// ein Endpoint konfiguriert ist, um einen Absturz bei leerem Wert zu vermeiden.
const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT;
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID;

if (endpoint) {
  client.setEndpoint(endpoint);
}
if (projectId) {
  client.setProject(projectId);
}

const databases = new Databases(client);

const analyticsTrackingId = import.meta.env.VITE_APPWRITE_ANALYTICS_TRACKING_ID;
export const tracking =
  client.config?.endpoint && client.config.project && analyticsTrackingId
    ? new Tracking(new Analytics(client), analyticsTrackingId)
    : null;

if (tracking) {
  tracking.start();
  tracking.enableAutoDownloadTracking();
}

/**
 * Testet die Appwrite-Verbindung.
 * Aufruf in main.jsx nach React-Mount.
 */
export async function testAppwriteConnection() {
  try {
    await client.ping();
    console.log("✅ Appwrite connected successfully");
    return true;
  } catch (err) {
    console.warn("⚠️ Appwrite connection failed (using demo mode):", err.message);
    return false;
  }
}

export const APPWRITE_CONFIG = {
  DATABASE_ID: import.meta.env.VITE_APPWRITE_DATABASE_ID || "6ae347430032fa3b3d1a",
  COLLECTION_ID: import.meta.env.VITE_APPWRITE_LESSONS_COLLECTION_ID || "6ae34795003d2e6b65ff",
  PROFILES_COLLECTION_ID: import.meta.env.VITE_APPWRITE_PROFILES_COLLECTION_ID || "6ae3491c0021a86ab1b0",
};

/**
 * Parst das `challenge`-Feld, falls es als JSON-String gespeichert wurde
 * (z. B. durch `json.dumps()` im Backend). Ist es bereits ein Objekt, wird
 * es unverändert zurückgegeben.
 */
function parseChallenge(challenge) {
  if (challenge === null || challenge === undefined) {
    return challenge;
  }
  if (typeof challenge === "string") {
    try {
      return JSON.parse(challenge);
    } catch (err) {
      console.warn("Fehler beim Parsen des challenge-Felds:", err.message);
      return challenge;
    }
  }
  return challenge;
}

function mapLessonDocument(doc) {
  return {
    id: doc.$id,
    title: doc.title,
    category: doc.category,
    theory: doc.theory,
    challenge: parseChallenge(doc.challenge),
    status: doc.status,
    topic: doc.topic,
    createdAt: doc.$createdAt,
    updatedAt: doc.$updatedAt,
  };
}

/**
 * Lädt alle Lektionen aus der Appwrite-Collection `lessons`.
 * Optional filterbar nach Status (z.B. "published" für den öffentlichen Lernpfad).
 */
export async function fetchLessons(statusFilter = null) {
  try {
    const queries = [];
    if (statusFilter) {
      queries.push(Query.equal("status", statusFilter));
    }

    const response = await databases.listDocuments(
      APPWRITE_CONFIG.DATABASE_ID,
      APPWRITE_CONFIG.COLLECTION_ID,
      queries
    );

    return response.documents.map(mapLessonDocument);
  } catch (error) {
    console.error("Fehler beim Laden der Lektionen:", error);
    throw error;
  }
}

/**
 * Lädt eine einzelne Lektion anhand ihrer ID.
 */
export async function fetchLessonById(lessonId) {
  try {
    const doc = await databases.getDocument(
      APPWRITE_CONFIG.DATABASE_ID,
      APPWRITE_CONFIG.COLLECTION_ID,
      lessonId
    );

    return mapLessonDocument(doc);
  } catch (error) {
    console.error("Fehler beim Laden der Lektion:", error);
    throw error;
  }
}

/**
 * Lädt alle Lektionen mit Status "draft" (für das Admin-Dashboard).
 */
export async function fetchDrafts() {
  return fetchLessons("draft");
}

/**
 * Lädt alle veröffentlichten Lektionen (für den öffentlichen Lernpfad).
 */
export async function fetchPublishedLessons() {
  return fetchLessons("published");
}

export { client, databases, ID, Query };