import { afterEach, describe, expect, it, vi } from "vitest";
import { generateLesson, verifyAdminAccess } from "./lessonGenerator";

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
        body: JSON.stringify({ topic: "SN2", difficulty: "hard" }),
      })
    );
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
});
