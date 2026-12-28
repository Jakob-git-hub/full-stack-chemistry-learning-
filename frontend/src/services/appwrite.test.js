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
  Query: {
    equal: vi.fn(() => "query-equal-status"),
    limit: vi.fn((value) => `query-limit-${value}`),
    cursorAfter: vi.fn((value) => `query-cursor-${value}`),
  },
}));

import {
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
      ["query-limit-100"]
    );
    expect(result).toEqual([expect.objectContaining({ id: "lesson-1", title: "SN2-Reaktion" })]);
  });

  it("fetchLessons lädt alle Seiten, auch wenn mehr als 100 Lektionen existieren", async () => {
    const firstPage = Array.from({ length: 100 }, (_, i) => ({
      ...lessonDoc,
      $id: `lesson-${i}`,
    }));
    const secondPage = [{ ...lessonDoc, $id: "lesson-100" }];
    mockListDocuments
      .mockResolvedValueOnce({ documents: firstPage, total: 101 })
      .mockResolvedValueOnce({ documents: secondPage, total: 101 });

    const result = await fetchLessons();

    expect(result).toHaveLength(101);
    expect(mockListDocuments).toHaveBeenCalledTimes(2);
    expect(mockListDocuments.mock.calls[1][2]).toEqual([
      "query-limit-100",
      "query-cursor-lesson-99",
    ]);
  });

  it("fetchLessons behält den Status-Filter auf jeder Seite bei", async () => {
    mockListDocuments
      .mockResolvedValueOnce({ documents: Array.from({ length: 100 }, (_, i) => ({ ...lessonDoc, $id: `d-${i}` })) })
      .mockResolvedValueOnce({ documents: [] });
    await fetchLessons("published");
    expect(mockListDocuments.mock.calls[0][2]).toEqual(["query-equal-status", "query-limit-100"]);
    expect(mockListDocuments.mock.calls[1][2]).toEqual([
      "query-equal-status",
      "query-limit-100",
      "query-cursor-d-99",
    ]);
  });

  it("mappt sections und lesson_type für kombinierte Lektionen", async () => {
    const sections = [
      { id: "s1", title: "Theorie", type: "theory", content: "Text" },
      { id: "s2", title: "Quiz", type: "challenge", challenge: { type: "quiz", question: "Frage?" } },
    ];
    mockGetDocument.mockResolvedValue({ ...lessonDoc, lesson_type: "combined", sections });
    const result = await fetchLessonById("lesson-1");
    expect(result.lesson_type).toBe("combined");
    expect(result.sections).toEqual(sections);
  });

  it("parst sections und das challenge jedes Abschnitts aus JSON-Strings", async () => {
    const sections = [
      { id: "s2", type: "challenge", challenge: JSON.stringify({ type: "tutorial", question: "Los" }) },
    ];
    mockGetDocument.mockResolvedValue({ ...lessonDoc, lesson_type: "combined", sections: JSON.stringify(sections) });
    const result = await fetchLessonById("lesson-1");
    expect(result.sections).toEqual([
      { id: "s2", type: "challenge", challenge: { type: "tutorial", question: "Los" } },
    ]);
  });

  it("überlebt ungültiges JSON in sections und challenge ohne Absturz", async () => {
    mockGetDocument.mockResolvedValue({ ...lessonDoc, sections: "{kaputt", challenge: "{kaputt" });
    const result = await fetchLessonById("lesson-1");
    expect(result.sections).toBeNull();
    expect(result.challenge).toBeNull();
  });

  it("setzt sections auf null, wenn ein Abschnitt-challenge ungültig ist", async () => {
    mockGetDocument.mockResolvedValue({
      ...lessonDoc,
      sections: [{ id: "s1", type: "challenge", challenge: "{kaputt" }],
    });
    const result = await fetchLessonById("lesson-1");
    expect(result.sections).toEqual([{ id: "s1", type: "challenge", challenge: null }]);
  });

  it("liefert sections null für Einzellektionen ohne sections-Feld", async () => {
    mockGetDocument.mockResolvedValue(lessonDoc);
    const result = await fetchLessonById("lesson-1");
    expect(result.sections).toBeNull();
    expect(result.lesson_type).toBeNull();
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
      ["query-equal-status", "query-limit-100"]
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
      ["query-equal-status", "query-limit-100"]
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
