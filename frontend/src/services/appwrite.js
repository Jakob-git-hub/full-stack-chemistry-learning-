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

/** Stabile Sortierung: Lektionen mit gesetzter `order` (aufsteigend) zuerst, danach Rest nach Erstellungsdatum. */
function sortLessonsByOrder(lessons) {
  const weight = (lesson) =>
    typeof lesson.order === "number" ? lesson.order : Number.MAX_SAFE_INTEGER;
  return [...lessons].sort((a, b) => {
    const diff = weight(a) - weight(b);
    if (diff !== 0) return diff;
    return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
  });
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
    order: typeof doc.order === "number" ? doc.order : null,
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

    return sortLessonsByOrder(response.documents.map(mapLessonDocument));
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

/** Demo-Modus: Appwrite ist nicht konfiguriert (keine VITE_APPWRITE_PROJECT_ID). */
export function isDemoMode() {
  return !import.meta.env.VITE_APPWRITE_PROJECT_ID;
}

/**
 * Demo-Entwürfe, die angezeigt werden, wenn Appwrite nicht konfiguriert oder
 * nicht erreichbar ist. Damit bleibt das Admin-Dashboard auch ohne Backend
 * nutzbar (Demo-Modus-Fallback).
 */
export const DEMO_DRAFTS = [
  {
    id: "demo-draft-1",
    title: "Methan aufbauen",
    category: "Organic Chemistry",
    theory:
      "Methan (CH₄) ist das einfachste Alkan. Es besteht aus einem Kohlenstoffatom, das mit vier Wasserstoffatomen verbunden ist.\n\n💡 Wusstest du schon? Methan ist der Hauptbestandteil von Erdgas und ein starkes Treibhausgas.",
    challenge: {
      type: "molecule_builder",
      question: "Baue Methan (CH₄) – ein Kohlenstoff mit vier Wasserstoffen.",
      difficulty: "easy",
      target_smiles: "C",
      target_atoms: [
        { type: "carbon", x: 350, y: 250 },
        { type: "hydrogen", x: 350, y: 150 },
        { type: "hydrogen", x: 450, y: 250 },
        { type: "hydrogen", x: 350, y: 350 },
        { type: "hydrogen", x: 250, y: 250 },
      ],
      target_bonds: 4,
      preplaced_atoms: [{ type: "carbon", x: 350, y: 250 }],
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "hydrogen", symbol: "H", name: "Wasserstoff" },
      ],
    },
    status: "draft",
    topic: "Methan",
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "demo-draft-2",
    title: "Ethanol funktionelle Gruppe",
    category: "Functional Groups",
    theory:
      "Ethanol (C₂H₅OH) enthält eine Hydroxy-Gruppe (-OH) und gehört damit zu den Alkoholen. Alkohole sind polar und bilden Wasserstoffbrückenbindungen.",
    challenge: {
      type: "tutorial",
      question: "Welche funktionelle Gruppe ist in Ethanol enthalten?",
      difficulty: "medium",
    },
    status: "draft",
    topic: "Alkohole",
    createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
  },
];

/**
 * Lädt alle Lektionen mit Status "draft" (für das Admin-Dashboard).
 * Im Demo-Modus (Appwrite nicht konfiguriert/erreichbar) werden Demo-Entwürfe
 * zurückgegeben, damit das Dashboard nicht leer bleibt.
 */
export async function fetchDrafts() {
  if (isDemoMode()) {
    return DEMO_DRAFTS;
  }
  return fetchLessons("draft");
}

/**
 * Lädt alle veröffentlichten Lektionen (für den öffentlichen Lernpfad).
 */
export async function fetchPublishedLessons() {
  return fetchLessons("published");
}

export { client, databases, ID, Query };