import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("appwrite", () => ({
  Client: vi.fn(() => ({
    setEndpoint: vi.fn().mockReturnThis(),
    setProject: vi.fn().mockReturnThis(),
  })),
  Databases: vi.fn(() => ({
    listDocuments: vi.fn(),
    getDocument: vi.fn(),
  })),
  ID: { unique: vi.fn(() => "id-123") },
  Query: { equal: vi.fn(() => "query-equal-status") },
}));

import {
  client,
  databases,
  APPWRITE_CONFIG,
  Query,
  fetchLessons,
  fetchLessonById,
  fetchDrafts,
  fetchPublishedLessons,
} from "./appwrite";

const mockListDocuments = databases.listDocuments;
const mockGetDocument = databases.getDocument;
const mockQueryEqual = Query.equal;

describe("appwrite service (Demo-Modus / gemocktes Backend)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Keep the tests out of demo mode (which short-circuits fetchDrafts
    // without hitting Appwrite) regardless of local .env contents.
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const lessonDoc = {
    $id: "lesson-1",
    title: "SN2-Reaktion",
    category: "Reaktionsmechanismen",
    theory: "Nukleophile Substitution.",
    challenge: { question: "Baue Methanol", target_smiles: "CO" },
    status: "published",
    topic: "SN2",
    $createdAt: "2026-01-01T00:00:00.000Z",
    $updatedAt: "2026-01-01T00:00:00.000Z",
  };

  it("fetchLessons liefert alle Lektionen ohne Filter", async () => {
    mockListDocuments.mockResolvedValue({ documents: [lessonDoc] });
    const result = await fetchLessons();
    expect(mockListDocuments).toHaveBeenCalledWith(
      APPWRITE_CONFIG.DATABASE_ID,
      APPWRITE_CONFIG.COLLECTION_ID,
      []
    );
    expect(result).toEqual([expect.objectContaining({ id: "lesson-1", title: "SN2-Reaktion" })]);
  });

  it("fetchLessons übergibt den Status-Filter an die Query", async () => {
    mockListDocuments.mockResolvedValue({ documents: [] });
    await fetchLessons("draft");
    expect(mockListDocuments).toHaveBeenCalledWith(
      APPWRITE_CONFIG.DATABASE_ID,
      APPWRITE_CONFIG.COLLECTION_ID,
      expect.any(Array)
    );
    expect(mockQueryEqual).toHaveBeenCalledWith("status", "draft");
  });

  it("fetchPublishedLessons ruft fetchLessons mit 'published' auf", async () => {
    mockListDocuments.mockResolvedValue({ documents: [lessonDoc] });
    const result = await fetchPublishedLessons();
    expect(mockListDocuments).toHaveBeenCalledWith(
      APPWRITE_CONFIG.DATABASE_ID,
      APPWRITE_CONFIG.COLLECTION_ID,
      ["query-equal-status"]
    );
    expect(result[0].status).toBe("published");
  });

  it("fetchDrafts ruft fetchLessons mit 'draft' auf", async () => {
    const draftDoc = { ...lessonDoc, status: "draft" };
    mockListDocuments.mockResolvedValue({ documents: [draftDoc] });
    const result = await fetchDrafts();
    expect(mockListDocuments).toHaveBeenCalledWith(
      APPWRITE_CONFIG.DATABASE_ID,
      APPWRITE_CONFIG.COLLECTION_ID,
      ["query-equal-status"]
    );
    expect(result[0].status).toBe("draft");
  });

  it("fetchLessonById lädt eine einzelne Lektion und mapped sie", async () => {
    mockGetDocument.mockResolvedValue(lessonDoc);
    const result = await fetchLessonById("lesson-1");
    expect(mockGetDocument).toHaveBeenCalledWith(
      APPWRITE_CONFIG.DATABASE_ID,
      APPWRITE_CONFIG.COLLECTION_ID,
      "lesson-1"
    );
    expect(result).toMatchObject({
      id: "lesson-1",
      title: "SN2-Reaktion",
      status: "published",
      topic: "SN2",
    });
  });

  it("parseChallenge parst einen JSON-String zu einem Objekt", async () => {
    const stringChallengeDoc = { ...lessonDoc, challenge: '{"question":"Baue Methanol","target_smiles":"CO"}' };
    mockGetDocument.mockResolvedValue(stringChallengeDoc);
    const result = await fetchLessonById("lesson-1");
    expect(result.challenge).toEqual({ question: "Baue Methanol", target_smiles: "CO" });
  });

  it("parseChallenge gibt ein Objekt unverändert zurück", async () => {
    mockGetDocument.mockResolvedValue(lessonDoc);
    const result = await fetchLessonById("lesson-1");
    expect(result.challenge).toEqual({ question: "Baue Methanol", target_smiles: "CO" });
  });

  it("parseChallenge gibt null/undefined unverändert zurück", async () => {
    for (const challenge of [null, undefined]) {
      mockGetDocument.mockResolvedValue({ ...lessonDoc, challenge });
      const result = await fetchLessonById("lesson-1");
      expect(result.challenge).toBe(challenge);
    }
  });

  it("mapLessonDocument mappt alle Felder inklusive Timestamps", async () => {
    mockGetDocument.mockResolvedValue(lessonDoc);
    const result = await fetchLessonById("lesson-1");
    expect(result.id).toBe(lessonDoc.$id);
    expect(result.createdAt).toBe(lessonDoc.$createdAt);
    expect(result.updatedAt).toBe(lessonDoc.$updatedAt);
  });

  it("fetchLessons wirft Fehler weiter, wenn die Liste nicht lädt", async () => {
    mockListDocuments.mockRejectedValue(new Error("Appwrite offline"));
    await expect(fetchLessons()).rejects.toThrow("Appwrite offline");
  });

  it("fetchLessonById wirft Fehler weiter, wenn das Dokument fehlt", async () => {
    mockGetDocument.mockRejectedValue(new Error("Nicht gefunden"));
    await expect(fetchLessonById("missing")).rejects.toThrow("Nicht gefunden");
  });

  it("APPWRITE_CONFIG enthält die erwarteten Collection-IDs", () => {
    expect(APPWRITE_CONFIG.DATABASE_ID).toBe("6ae347430032fa3b3d1a");
    expect(APPWRITE_CONFIG.COLLECTION_ID).toBe("6ae34795003d2e6b65ff");
    expect(APPWRITE_CONFIG.PROFILES_COLLECTION_ID).toBe("6ae3491c0021a86ab1b0");
  });
});
