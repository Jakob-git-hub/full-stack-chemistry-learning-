import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAnswerSaver, forgetUnsent, readUnsent } from "./olympiadAnswers";

const offline = () => new TypeError("Failed to fetch");
const refused = (status) => Object.assign(new Error("nein"), { status });

describe("Antworten sichern", () => {
  let source;
  let onStatus;
  let saver;
  const open = (options) => {
    saver = createAnswerSaver({ source, problemId: "g1", onStatus, ...options });
    return saver;
  };
  beforeEach(() => {
    vi.useFakeTimers();
    source = { owner: "u", start: vi.fn().mockResolvedValue({ id: "v1" }), save: vi.fn().mockResolvedValue({}) };
    onStatus = vi.fn();
  });
  afterEach(() => {
    saver?.close();
    vi.useRealTimers();
    localStorage.clear();
  });

  it("beginnt den Versuch erst mit der ersten Antwort und schickt nur die letzte Fassung", async () => {
    open();
    await vi.advanceTimersByTimeAsync(5000);
    expect(source.start).not.toHaveBeenCalled();
    saver.set("a", { text: "1" });
    saver.set("a", { text: "12" });
    expect(readUnsent("u", "g1")).toEqual({ attemptId: null, parts: { a: { text: "12" } } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(source.save.mock.calls).toEqual([["v1", "g1", { a: { text: "12" } }]]);
    expect(onStatus).toHaveBeenLastCalledWith("saved");
    expect(localStorage.length).toBe(0);
  });

  it("behält Antworten ohne Netz und reicht sie nach, sobald es wieder da ist", async () => {
    open({ attemptId: "v1" });
    source.save.mockRejectedValueOnce(offline());
    saver.set("a", { text: "1" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(onStatus).toHaveBeenLastCalledWith("offline", expect.any(Error));
    expect(readUnsent("u", "g1").parts).toEqual({ a: { text: "1" } });
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(source.save).toHaveBeenCalledTimes(2);
    expect(readUnsent("u", "g1")).toBeNull();
  });

  it("schickt beim Öffnen, was liegen geblieben ist", async () => {
    open({ unsent: { b: { text: "2" } } });
    await vi.advanceTimersByTimeAsync(0);
    expect(source.save).toHaveBeenCalledWith("v1", "g1", { b: { text: "2" } });
  });

  it("verliert nichts, was während des Sendens getippt wird", async () => {
    open({ attemptId: "v1" });
    let arrive;
    source.save.mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
    saver.set("a", { text: "1" });
    await vi.advanceTimersByTimeAsync(1000);
    saver.set("a", { text: "2" });
    arrive({});
    await vi.advanceTimersByTimeAsync(0);
    expect(source.save).toHaveBeenLastCalledWith("v1", "g1", { a: { text: "2" } });
    expect(readUnsent("u", "g1")).toBeNull();
  });

  it("versucht es nach einer Absage nicht immer wieder", async () => {
    open({ attemptId: "v1" });
    source.save.mockRejectedValue(refused(409));
    saver.set("a", { text: "1" });
    await vi.advanceTimersByTimeAsync(60000);
    expect(source.save).toHaveBeenCalledTimes(1);
    expect(onStatus).toHaveBeenLastCalledWith("refused", expect.objectContaining({ status: 409 }));
  });

  it("sichert vor der Abgabe alles und nennt den Versuch, auch ohne eine Antwort", async () => {
    open();
    await expect(saver.settle()).resolves.toBe("v1");
    expect(source.save).not.toHaveBeenCalled();
    source.save.mockRejectedValueOnce(offline());
    saver.set("a", { text: "1" });
    await expect(saver.settle()).rejects.toThrow("Failed to fetch");
  });

  it("schickt beim Verlassen sofort, was noch wartet", async () => {
    open({ attemptId: "v1" });
    saver.set("a", { text: "1" });
    saver.close();
    await vi.advanceTimersByTimeAsync(0);
    expect(source.save).toHaveBeenCalledTimes(1);
  });

  it("trennt die Antworten verschiedener Accounts", () => {
    open();
    saver.set("a", { text: "1" });
    expect(readUnsent("jemand", "g1")).toBeNull();
  });

  it("vergisst nach dem Zurücksetzen nur die eigenen Antworten", () => {
    open();
    saver.set("a", { text: "1" });
    saver.close();
    forgetUnsent("jemand");
    expect(readUnsent("u", "g1")).not.toBeNull();
    forgetUnsent("u");
    expect(readUnsent("u", "g1")).toBeNull();
  });
});
