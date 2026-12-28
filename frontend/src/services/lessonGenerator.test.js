import { afterEach, describe, expect, it, vi } from "vitest";
import {
  completeLesson,
  generateLesson,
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

describe("completeLesson (Backend nicht erreichbar)", () => {
  it("meldet offline statt zu werfen und schreibt nichts in localStorage", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Network down"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.clear();

    const result = await completeLesson({ lessonId: "lesson-1", xpReward: 30 });

    expect(result).toEqual({ offline: true });
    expect(localStorage).toHaveLength(0);
  });
});
