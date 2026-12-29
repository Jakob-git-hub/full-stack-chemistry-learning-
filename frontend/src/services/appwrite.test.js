import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("appwrite", () => ({
  Client: vi.fn(() => ({
    setEndpoint: vi.fn().mockReturnThis(),
    setProject: vi.fn().mockReturnThis(),
    setLocale: vi.fn().mockReturnThis(),
    ping: vi.fn(),
  })),
  Databases: vi.fn(() => ({
    listDocuments: vi.fn(),
    getDocument: vi.fn(),
  })),
  ID: { unique: vi.fn(() => "id-123") },
  Query: {
    equal: vi.fn(() => "query-equal-status"),
    limit: vi.fn((n) => `query-limit-${n}`),
    cursorAfter: vi.fn((id) => `query-cursor-${id}`),
  },
}));

import {
  client,
  databases,
  APPWRITE_CONFIG,
  Query,
  fetchLessons,
  fetchLessonById,
  fetchDrafts,
  fetchAllLessons,
  DEMO_DRAFTS,
  fetchPublishedLessons,
  testAppwriteConnection,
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
      ["query-limit-100", "query-equal-status"]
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
      ["query-limit-100", "query-equal-status"]
    );
    expect(result[0].status).toBe("draft");
  });

  it("fetchAllLessons lädt alle Status ohne Filter", async () => {
    mockListDocuments.mockResolvedValue({ documents: [lessonDoc, { ...lessonDoc, $id: "lesson-2", status: "draft" }] });
    const result = await fetchAllLessons();
    expect(mockListDocuments).toHaveBeenCalledWith(
      APPWRITE_CONFIG.DATABASE_ID,
      APPWRITE_CONFIG.COLLECTION_ID,
      ["query-limit-100"]
    );
    expect(result).toHaveLength(2);
  });

  it("fetchAllLessons ruft im Demo-Modus Appwrite nicht auf und liefert DEMO_DRAFTS", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "");
    const result = await fetchAllLessons();
    expect(mockListDocuments).not.toHaveBeenCalled();
    expect(result).toBe(DEMO_DRAFTS);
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

  describe("Paging (#170)", () => {
    const docs = (n, offset = 0) =>
      Array.from({ length: n }, (_, i) => ({
        $id: `l${offset + i}`,
        title: `L${offset + i}`,
        status: "published",
      }));

    it("lädt eine zweite Seite, wenn die erste voll ist (100 + 30 = 130)", async () => {
      mockListDocuments
        .mockResolvedValueOnce({ documents: docs(100) })
        .mockResolvedValueOnce({ documents: docs(30, 100) });

      const result = await fetchLessons();

      expect(result).toHaveLength(130);
      expect(mockListDocuments).toHaveBeenCalledTimes(2);
      const secondQueries = mockListDocuments.mock.calls[1][2];
      expect(secondQueries).toContain("query-cursor-l99");
    });

    it("ruft genau zweimal auf, wenn es genau 100 Dokumente gibt (100 + 0)", async () => {
      mockListDocuments
        .mockResolvedValueOnce({ documents: docs(100) })
        .mockResolvedValueOnce({ documents: [] });

      const result = await fetchLessons();

      expect(result).toHaveLength(100);
      expect(mockListDocuments).toHaveBeenCalledTimes(2);
      expect(mockListDocuments.mock.calls[1][2]).toContain("query-cursor-l99");
    });

    it("liefert eine leere Liste bei 0 Dokumenten, nach einem Aufruf", async () => {
      mockListDocuments.mockResolvedValueOnce({ documents: [] });

      const result = await fetchLessons();

      expect(result).toEqual([]);
      expect(mockListDocuments).toHaveBeenCalledTimes(1);
    });

    it("behält den Status-Filter in jedem Seitenaufruf bei", async () => {
      mockListDocuments
        .mockResolvedValueOnce({ documents: docs(100) })
        .mockResolvedValueOnce({ documents: docs(5, 100) });

      await fetchLessons("published");

      expect(mockListDocuments).toHaveBeenCalledTimes(2);
      for (const call of mockListDocuments.mock.calls) {
        expect(call[2]).toContain("query-equal-status");
        expect(call[2]).toContain("query-limit-100");
      }
      expect(mockQueryEqual).toHaveBeenCalledWith("status", "published");
    });

    it("sortiert erst nach dem Zusammenführen aller Seiten", async () => {
      const first = docs(100).map((d, i) => ({ ...d, order: 1000 - i }));
      const second = [{ $id: "late", title: "Spät", status: "published", order: 0 }];
      mockListDocuments
        .mockResolvedValueOnce({ documents: first })
        .mockResolvedValueOnce({ documents: second });

      const result = await fetchLessons();

      expect(result[0].id).toBe("late");
    });
  });

  it("fetchLessonById wirft Fehler weiter, wenn das Dokument fehlt", async () => {
    mockGetDocument.mockRejectedValue(new Error("Nicht gefunden"));
    await expect(fetchLessonById("missing")).rejects.toThrow("Nicht gefunden");
  });

  describe("Demo-Modus ohne Appwrite-Aufrufe (#174)", () => {
    it("testAppwriteConnection pingt im Demo-Modus nicht und liefert false", async () => {
      vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "");
      const result = await testAppwriteConnection();
      expect(client.ping).not.toHaveBeenCalled();
      expect(result).toBe(false);
    });

    it("fetchPublishedLessons ruft im Demo-Modus nichts ab und liefert []", async () => {
      vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "");
      const result = await fetchPublishedLessons();
      expect(mockListDocuments).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it("testAppwriteConnection pingt bei gesetzter Projekt-ID", async () => {
      client.ping.mockResolvedValue({});
      const result = await testAppwriteConnection();
      expect(client.ping).toHaveBeenCalled();
      expect(result).toBe(true);
    });

    it("fetchPublishedLessons fragt bei gesetzter Projekt-ID Appwrite ab", async () => {
      mockListDocuments.mockResolvedValue({ documents: [] });
      await fetchPublishedLessons();
      expect(mockListDocuments).toHaveBeenCalled();
    });
  });

  it("APPWRITE_CONFIG enthält die erwarteten Collection-IDs", () => {
    expect(APPWRITE_CONFIG.DATABASE_ID).toBe("6ae347430032fa3b3d1a");
    expect(APPWRITE_CONFIG.COLLECTION_ID).toBe("6ae34795003d2e6b65ff");
    expect(APPWRITE_CONFIG.PROFILES_COLLECTION_ID).toBe("6ae3491c0021a86ab1b0");
  });
});
