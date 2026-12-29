import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const open = async (address) => {
  window.history.replaceState(null, "", address);
  vi.resetModules();
  return (await import("./recoveryLink")).recoveryLink;
};

describe("recoveryLink", () => {
  beforeEach(() => window.history.replaceState(null, "", "/"));
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("liest den Link aus der E-Mail und entfernt das Geheimnis aus der Adresse", async () => {
    expect(await open("/reset-password?userId=u1&secret=geheim&expire=x")).toEqual({ userId: "u1", secret: "geheim" });
    expect(window.location.href).not.toContain("geheim");
    expect(window.location.pathname).toBe("/");
  });

  it("lässt andere Adressen in Ruhe", async () => {
    expect(await open("/?userId=u1&secret=s")).toBeNull();
    expect(window.location.search).toBe("?userId=u1&secret=s");
  });
});
