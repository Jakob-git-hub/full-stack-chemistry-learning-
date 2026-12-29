import { afterEach, describe, expect, it, vi } from "vitest";
import {
  completeLesson,
  fetchImportPrompt,
  generateLesson,
  importLesson,
  verifyAdminAccess,
} from "./lessonGenerator";

vi.mock("appwrite", () => ({
  Account: class {
    async createJWT() {
      return { jwt: "signed-session-jwt" };
    }
  },
}));

vi.mock("./appwrite", () => ({ client: {} }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  localStorage.removeItem("chemvibe_completed_lessons");
  localStorage.removeItem("chemvibe_demo_profile");
});

describe("generateLesson", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("posts the topic with the current Appwrite session JWT", async () => {
    const response = { id: "lesson-1", title: "SN2", status: "draft" };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => response,
    });

    await expect(
      generateLesson({
        topic: "SN2",
        difficulty: "hard",
      })
    ).resolves.toEqual(response);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/generate-agent-lesson$/),
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Appwrite-JWT": "signed-session-jwt",
        },
        body: JSON.stringify({
          topic: "SN2",
          difficulty: "hard",
          lesson_type: "molecule_builder",
        }),
      })
    );
  });

  it("sends the selected lesson type to the backend", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        id: "lesson-2",
        title: "SN2 quiz",
        lesson_type: "quiz",
      }),
    });

    await generateLesson({
      topic: "SN2",
      difficulty: "medium",
      lessonType: "quiz",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/generate-agent-lesson$/),
      expect.objectContaining({
        body: JSON.stringify({
          topic: "SN2",
          difficulty: "medium",
          lesson_type: "quiz",
        }),
      })
    );
  });

  it("polls the job endpoint until the lesson is ready", async () => {
    vi.useFakeTimers();
    try {
      const lesson = { id: "lesson-job", title: "SN2 Async", lesson_type: "molecule_builder" };
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ job_id: "job-123", status: "pending" }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ job_id: "job-123", status: "pending" }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ job_id: "job-123", status: "done", lesson }),
        });

      const promise = generateLesson({ topic: "SN2", difficulty: "medium" });
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(2500);
      await vi.advanceTimersByTimeAsync(2500);

      await expect(promise).resolves.toEqual(lesson);
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining("/generate-jobs/job-123"),
        expect.objectContaining({
          headers: expect.objectContaining({ "X-Appwrite-JWT": "signed-session-jwt" }),
        })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("surfaces the backend error when the generation job fails", async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ job_id: "job-err", status: "pending" }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            job_id: "job-err",
            status: "failed",
            status_code: 502,
            error: "LangChain LLM-Fehler",
          }),
        });

      const promise = generateLesson({ topic: "SN2", difficulty: "medium" });
      const assertion = expect(promise).rejects.toThrow("LangChain LLM-Fehler");
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(2500);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports when the backend ignores a non-default lesson type", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        id: "lesson-3",
        title: "SN2",
        lesson_type: "molecule_builder",
      }),
    });

    await expect(
      generateLesson({
        topic: "SN2",
        difficulty: "medium",
        lessonType: "tutorial",
      })
    ).rejects.toThrow("Bitte das Heroku-Backend aktualisieren");
  });

  it("surfaces API errors returned by the backend", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ detail: "Invalid or expired Appwrite session" }),
    });

    await expect(
      generateLesson({
        topic: "SN2",
        difficulty: "medium",
      })
    ).rejects.toThrow("Invalid or expired Appwrite session");
  });

  it("verifies admin access with the Appwrite session", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ authorized: true }),
    });

    await expect(verifyAdminAccess()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/admin\/access$/),
      expect.objectContaining({
        headers: { "X-Appwrite-JWT": "signed-session-jwt" },
      })
    );
  });

  it("submits lesson completion to the backend", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project", {
      override: true,
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ xp: 130, level: 2, streak: 1, leveledUp: true }),
    });

    await completeLesson({
      lessonId: "lesson-1",
      xpReward: 30,
      score: 100,
      heartsRemaining: 3,
      lessonTitle: "Methane",
      lessonCategory: "Alkanes",
      timeSpentSeconds: 42,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/lessons\/complete$/),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          lesson_id: "lesson-1",
          xp_reward: 30,
          score: 100,
          hearts_remaining: 3,
          lesson_title: "Methane",
          lesson_category: "Alkanes",
          time_spent_seconds: 42,
        }),
      })
    );
  });
});

describe("fetchImportPrompt", () => {
  it("posts the prompt request with the Appwrite session JWT and returns the prompt", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ prompt: "Erzeuge JSON für SN2" }),
    });

    await expect(
      fetchImportPrompt({
        topic: "SN2",
        difficulty: "hard",
        lessonType: "quiz",
        lessonFormat: "single",
        sourceText: "  Quelle  ",
      })
    ).resolves.toBe("Erzeuge JSON für SN2");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/lessons\/prompt$/),
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Appwrite-JWT": "signed-session-jwt",
        },
        body: JSON.stringify({
          topic: "SN2",
          difficulty: "hard",
          lesson_type: "quiz",
          lesson_format: "single",
          formats: undefined,
          source_text: "Quelle",
        }),
      })
    );
  });

  it("sends the learning goals of a curriculum topic and omits them when empty", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ prompt: "Prompt" }),
    });

    await fetchImportPrompt({
      topic: "SN2",
      difficulty: "medium",
      lessonType: "quiz",
      learningGoals: ["Mechanismus erklären."],
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).learning_goals).toEqual([
      "Mechanismus erklären.",
    ]);

    await fetchImportPrompt({ topic: "SN2", difficulty: "medium", lessonType: "quiz", learningGoals: [] });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).not.toHaveProperty("learning_goals");
  });

  it("sends the selected formats for a combined lesson", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ prompt: "p" }),
    });

    await fetchImportPrompt({
      topic: "SN2",
      difficulty: "easy",
      lessonType: "molecule_builder",
      lessonFormat: "combined",
      formats: ["quiz", "tutorial"],
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.lesson_format).toBe("combined");
    expect(body.formats).toEqual(["quiz", "tutorial"]);
    expect(body.source_text).toBeUndefined();
  });

  it("throws when the backend returns no prompt string", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });

    await expect(
      fetchImportPrompt({ topic: "SN2", difficulty: "easy", lessonType: "quiz" })
    ).rejects.toThrow("Das Backend hat eine ungültige Antwort zurückgegeben.");
  });
});

describe("importLesson", () => {
  it("posts the pasted JSON with the Appwrite session JWT and returns the draft", async () => {
    const draft = { id: "lesson-9", title: "Neu", status: "draft" };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => draft,
    });

    await expect(
      importLesson({ jsonText: '{"title":"Neu"}', topic: " SN2 " })
    ).resolves.toEqual(draft);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/lessons\/import$/),
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Appwrite-JWT": "signed-session-jwt",
        },
        body: JSON.stringify({ json_text: '{"title":"Neu"}', topic: "SN2" }),
      })
    );
  });

  it("throws when the backend returns no title", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ id: "lesson-9" }),
    });

    await expect(importLesson({ jsonText: "{}" })).rejects.toThrow(
      "Das Backend hat eine ungültige Antwort zurückgegeben."
    );
  });

  it("rejects with exactly the backend detail on a 422", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ detail: "Aufgabe, question: fehlt" }),
    });

    await expect(importLesson({ jsonText: "{}" })).rejects.toThrow(
      new Error("Aufgabe, question: fehlt")
    );
  });
});

describe("completeLesson (Demo-Modus / localStorage-Fallback)", () => {
  const lessonArgs = {
    lessonId: "lesson-1",
    xpReward: 30,
    score: 100,
    heartsRemaining: 3,
    lessonTitle: "Methane",
    lessonCategory: "Alkanes",
    timeSpentSeconds: 42,
  };

  it("persistiert den Abschluss in localStorage, ohne das Backend aufzurufen", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "", { override: true });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("Backend darf im Demo-Modus nicht kontaktiert werden");
    });

    const result = await completeLesson(lessonArgs);

    expect(fetchMock).not.toHaveBeenCalled();
    const stored = JSON.parse(
      localStorage.getItem("chemvibe_completed_lessons")
    );
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      lessonId: "lesson-1",
      title: "Methane",
      category: "Alkanes",
      score: 100,
      xpEarned: 30,
      heartsRemaining: 3,
      timeSpentSeconds: 42,
    });
    expect(stored[0].completedAt).toBeDefined();

    expect(result).toMatchObject({
      xp: 30,
      level: 1,
      streak: 1,
      leveledUp: false,
      lessonEntry: stored[0],
    });
  });

  it("überschreibt den bestehenden Abschluss derselben Lektion", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "", { override: true });

    await completeLesson(lessonArgs);
    await completeLesson({ ...lessonArgs, xpReward: 50, score: 90 });

    const stored = JSON.parse(
      localStorage.getItem("chemvibe_completed_lessons")
    );
    expect(stored).toHaveLength(1);
    expect(stored[0].xpEarned).toBe(50);
    expect(stored[0].score).toBe(90);

    const result = await completeLesson({ ...lessonArgs, xpReward: 50 });
    expect(result.xp).toBe(50);
    expect(result.lessonEntry.lessonId).toBe("lesson-1");
  });

  it("fällt auf localStorage zurück, wenn das Backend nicht erreichbar ist", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project", {
      override: true,
    });
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("Network down")
    );

    const result = await completeLesson(lessonArgs);

    const stored = JSON.parse(
      localStorage.getItem("chemvibe_completed_lessons")
    );
    expect(stored).toHaveLength(1);
    expect(result.lessonEntry.lessonId).toBe("lesson-1");
    expect(result.xp).toBe(30);
    expect(result.level).toBe(1);
    expect(result.leveledUp).toBe(false);
  });

  // Task 5 Befund (H3) / Task 6: Server-Fehler werden gemeldet, nicht still lokal gespeichert.
  it("meldet einen Fehler statt stillem Erfolg, wenn das Backend mit 503 antwortet", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project", {
      override: true,
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ detail: "Appwrite is not configured" }),
    });

    await expect(completeLesson(lessonArgs)).rejects.toThrow(
      "Appwrite is not configured"
    );
    expect(localStorage.getItem("chemvibe_completed_lessons")).toBeNull();
  });

  it("wirft bei 401 und schreibt nichts in localStorage", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project", {
      override: true,
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ detail: "Invalid session" }),
    });

    await expect(completeLesson(lessonArgs)).rejects.toMatchObject({
      status: 401,
    });
    expect(localStorage.getItem("chemvibe_completed_lessons")).toBeNull();
  });

  it("wirft bei 500 statt lokal zu speichern", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project", {
      override: true,
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => {
        throw new SyntaxError("kein JSON");
      },
    });

    await expect(completeLesson(lessonArgs)).rejects.toMatchObject({
      status: 500,
    });
    expect(localStorage.getItem("chemvibe_completed_lessons")).toBeNull();
  });

  it("fällt bei „Failed to fetch“ (Backend nicht erreichbar) auf localStorage zurück", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project", {
      override: true,
    });
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("Failed to fetch")
    );

    const result = await completeLesson(lessonArgs);

    expect(result).toMatchObject({ offline: true, xp: 30 });
    expect(
      JSON.parse(localStorage.getItem("chemvibe_completed_lessons"))
    ).toHaveLength(1);
  });

  it("berechnet xp, level und leveledUp aus dem lokalen Stand", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "", { override: true });
    localStorage.setItem(
      "chemvibe_completed_lessons",
      JSON.stringify([
        {
          lessonId: "old-lesson",
          title: "Alte Lektion",
          category: "Alkanes",
          completedAt: "2026-01-01T00:00:00.000Z",
          score: 100,
          xpEarned: 90,
          heartsRemaining: 3,
          timeSpentSeconds: 10,
        },
      ])
    );

    const result = await completeLesson({
      ...lessonArgs,
      xpReward: 20,
      lessonId: "lesson-2",
    });

    // 90 + 20 = 110 XP -> Level 2, zuvor Level 1
    expect(result.xp).toBe(110);
    expect(result.level).toBe(2);
    expect(result.leveledUp).toBe(true);
    // Streak zählt aufeinanderfolgende Tage rückwärts ab heute.
    // Die alte Lektion liegt am 2026-01-01 (nicht aufeinanderfolgend mit heute),
    // daher ist der Streak 1 (nur heute), nicht 2 distinct days.
    expect(result.streak).toBe(1);
    expect(JSON.parse(localStorage.getItem("chemvibe_completed_lessons"))).toHaveLength(
      2
    );
  });

  it("countet einen aufeinanderfolgenden Streak für gestern + heute", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "", { override: true });

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    localStorage.setItem(
      "chemvibe_completed_lessons",
      JSON.stringify([
        {
          lessonId: "old-lesson",
          title: "Gestern",
          category: "Alkanes",
          completedAt: yesterday,
          score: 100,
          xpEarned: 50,
          heartsRemaining: 3,
          timeSpentSeconds: 10,
        },
      ])
    );

    const result = await completeLesson({
      ...lessonArgs,
      xpReward: 20,
      lessonId: "lesson-2",
    });

    expect(result.streak).toBe(2);
    expect(result.xp).toBe(70);
  });
});

describe("completeLesson (Demo-Profil-Spiegelung)", () => {
  const lessonArgs = {
    lessonId: "lesson-mirror",
    xpReward: 30,
    score: 100,
    heartsRemaining: 2,
    lessonTitle: "Methanol",
    lessonCategory: "Alcohols",
    timeSpentSeconds: 42,
  };

  it("spiegelt den Abschluss ins Demo-Profil (chemvibe_demo_profile)", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "", { override: true });

    const result = await completeLesson(lessonArgs);

    const demoProfile = JSON.parse(
      localStorage.getItem("chemvibe_demo_profile")
    );
    expect(demoProfile).toBeTruthy();
    expect(demoProfile.xp).toBe(30);
    expect(demoProfile.level).toBe(1);
    expect(demoProfile.streak).toBe(1);
    expect(demoProfile.hearts).toBe(2);
    expect(demoProfile.lastLessonDate).toBe(
      new Date().toISOString().slice(0, 10)
    );
    expect(demoProfile.completedLessons).toHaveLength(1);
    expect(demoProfile.completedLessons[0]).toMatchObject({
      lessonId: "lesson-mirror",
      xpEarned: 30,
      heartsRemaining: 2,
      title: "Methanol",
      category: "Alcohols",
    });
    expect(result).toMatchObject({ xp: 30, level: 1, streak: 1, offline: true });
  });

  it("akkumuliert XP auf einem bestehenden Demo-Profil statt es zu überschreiben", async () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "", { override: true });
    localStorage.setItem(
      "chemvibe_demo_profile",
      JSON.stringify({
        xp: 90,
        level: 1,
        streak: 1,
        hearts: 3,
        lastLessonDate: "2000-01-01",
        completedLessons: [
          {
            lessonId: "old-lesson",
            title: "Alt",
            category: "Alkane",
            completedAt: "2000-01-01T00:00:00.000Z",
            xpEarned: 90,
            heartsRemaining: 3,
          },
        ],
      })
    );

    const result = await completeLesson(lessonArgs);

    const demoProfile = JSON.parse(
      localStorage.getItem("chemvibe_demo_profile")
    );
    expect(demoProfile.xp).toBe(120);
    expect(demoProfile.level).toBe(2);
    expect(demoProfile.completedLessons).toHaveLength(2);
    expect(result).toMatchObject({ xp: 120, level: 2, leveledUp: true });
  });
});
