import { describe, expect, it } from "vitest";
import "./domGuard";
import { isChunkError, isConnectionError, isSignedOut, isTemporary, withTimeout } from "./network";

describe("Verbindung", () => {
  it("erkennt fehlendes Netz in jedem Browser", () => {
    for (const text of ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource.", "The Internet connection appears to be offline."]) {
      expect(isConnectionError(new TypeError(text))).toBe(true);
    }
  });

  it("trennt vorübergehende Fehler von endgültigen", () => {
    const appwrite = (code) => Object.assign(new Error("x"), { code });
    const backend = (status) => Object.assign(new Error("x"), { status });
    expect([appwrite(503), backend(502), backend(429)].every(isTemporary)).toBe(true);
    expect([appwrite(401), backend(400), backend(404), new Error("x")].some(isTemporary)).toBe(false);
    expect(isSignedOut(appwrite(401)) && isSignedOut(backend(401))).toBe(true);
  });

  it("verwechselt einen fehlenden Programmteil nicht mit einem Absturz", () => {
    expect(isChunkError(new TypeError("Failed to fetch dynamically imported module: /assets/Profile.js"))).toBe(true);
    expect(isChunkError(new TypeError("x is undefined"))).toBe(false);
  });

  it("wartet nicht ewig", async () => {
    await expect(withTimeout(new Promise(() => {}), 10)).rejects.toMatchObject({ timedOut: true });
    await expect(withTimeout(Promise.resolve(1), 10)).resolves.toBe(1);
  });

  it("verkraftet Knoten, die eine Übersetzung ausgetauscht hat", () => {
    const parent = document.createElement("p");
    const text = parent.appendChild(document.createTextNode("Hallo"));
    parent.replaceChild(document.createElement("font"), text);
    expect(() => parent.removeChild(text)).not.toThrow();
    parent.insertBefore(document.createElement("b"), text);
    expect(parent.lastChild.nodeName).toBe("B");
  });
});
