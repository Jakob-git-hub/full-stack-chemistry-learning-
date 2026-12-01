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
