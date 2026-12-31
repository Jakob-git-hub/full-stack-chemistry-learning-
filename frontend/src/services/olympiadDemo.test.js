import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_PROBLEM } from "../data/olympiadDemo";
import { clearDemoAttempts, olympiadDemo } from "./olympiadDemo";

afterEach(() => {
  vi.restoreAllMocks();
  clearDemoAttempts();
});

it("behält den neuesten Stand, wenn der Browser mittendrin nichts mehr speichert", async () => {
  const { id } = await olympiadDemo.start();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("voll");
  });
  await olympiadDemo.save(id, DEMO_PROBLEM.id, { c: { text: "0,84" } });
  expect((await olympiadDemo.start()).answers[DEMO_PROBLEM.id]).toEqual({ c: { text: "0,84" } });
});

describe("clearDemoAttempts", () => {
  it("vergisst alle Versuche", async () => {
    await olympiadDemo.start();
    clearDemoAttempts();
    expect(await olympiadDemo.attempts()).toEqual([]);
  });
});
