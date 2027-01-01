import { beforeEach, describe, expect, it, vi } from "vitest";

const createJWT = vi.hoisted(() => vi.fn());
vi.mock("appwrite", () => ({ Account: vi.fn(() => ({ createJWT })) }));
vi.mock("./appwrite", () => ({ client: {} }));
vi.mock("./lessonGenerator", () => ({ requestAdminEndpoint: vi.fn() }));

describe("profileApi", () => {
  let api;
  let send;
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    createJWT.mockImplementation(async () => ({ jwt: `jwt-${createJWT.mock.calls.length}` }));
    send = (await import("./lessonGenerator")).requestAdminEndpoint;
    send.mockReset().mockResolvedValue({ $id: "p" });
    api = await import("./profileApi");
  });

  it("verwendet ein JWT mehrmals, aber nicht für einen anderen Account", async () => {
    await api.loseHeart("a");
    await api.saveSettings("a", { sound: false });
    expect(createJWT).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenLastCalledWith(
      "/profile/settings",
      expect.objectContaining({ method: "PATCH", body: '{"sound":false}' }),
      "jwt-1"
    );
    await api.ensureProfile("b");
    expect(send).toHaveBeenLastCalledWith("/profile", { method: "POST" }, "jwt-2");
  });

  it("holt nach 401 einmal ein neues JWT", async () => {
    send.mockRejectedValueOnce(Object.assign(new Error("abgelaufen"), { status: 401 }));
    await expect(api.resetProgress("a")).resolves.toEqual({ $id: "p" });
    expect(send.mock.calls.map((call) => call[2])).toEqual(["jwt-1", "jwt-2"]);
  });

  it("gibt andere Fehler ohne zweiten Versuch weiter", async () => {
    send.mockRejectedValueOnce(Object.assign(new Error("kaputt"), { status: 502 }));
    await expect(api.refillHearts("a")).rejects.toThrow("kaputt");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("schickt Übungsantworten im Backend-Format", async () => {
    await api.savePractice("a", [
      { lessonId: "l1", section: 2, correct: false },
      { lessonId: "l2", section: null, correct: true },
    ]);
    expect(send).toHaveBeenLastCalledWith(
      "/practice",
      expect.objectContaining({
        method: "POST",
        body: '{"answers":[{"lesson_id":"l1","section":2,"correct":false},{"lesson_id":"l2","section":null,"correct":true}]}',
      }),
      "jwt-1"
    );
  });

  it("leert den Browser-Speicher erst, wenn der Account gelöscht ist", async () => {
    localStorage.setItem("cookieFallback", "x");
    send.mockRejectedValueOnce(Object.assign(new Error("falsch"), { status: 403 }));
    await expect(api.deleteAccount("a", "falsch")).rejects.toThrow();
    expect(localStorage.getItem("cookieFallback")).toBe("x");
    await api.deleteAccount("a", "geheim");
    expect(send).toHaveBeenLastCalledWith("/account/delete", expect.objectContaining({ body: '{"password":"geheim"}' }), "jwt-1");
    expect(localStorage.getItem("cookieFallback")).toBeNull();
  });
});
