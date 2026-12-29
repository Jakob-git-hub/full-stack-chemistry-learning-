import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useHeartRefill } from "./hearts";

const NOW = new Date("2024-01-05T12:00:00Z");
const minutesAgo = (minutes) => new Date(NOW.getTime() - minutes * 60000).toISOString();

describe("useHeartRefill", () => {
  beforeEach(() => vi.useFakeTimers({ now: NOW }));
  afterEach(() => vi.useRealTimers());

  it("füllt fällige Herzen gleich beim Öffnen auf", () => {
    const refill = vi.fn();
    renderHook(() => useHeartRefill({ hearts: 1, lastHeartRegen: minutesAgo(45) }, refill));
    vi.advanceTimersByTime(100);
    expect(refill).toHaveBeenCalledTimes(1);
  });

  it("wartet, bis die 30 Minuten um sind", () => {
    const refill = vi.fn();
    renderHook(() => useHeartRefill({ hearts: 2, lastHeartRegen: minutesAgo(20) }, refill));
    vi.advanceTimersByTime(9 * 60000);
    expect(refill).not.toHaveBeenCalled();
    vi.advanceTimersByTime(61000);
    expect(refill).toHaveBeenCalledTimes(1);
  });

  it("lässt volle Herzen und fehlende Profile in Ruhe", () => {
    const refill = vi.fn();
    renderHook(() => useHeartRefill({ hearts: 3 }, refill));
    renderHook(() => useHeartRefill(null, refill));
    vi.advanceTimersByTime(3600000);
    expect(refill).not.toHaveBeenCalled();
  });

  it("schluckt Fehler beim Speichern", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderHook(() => useHeartRefill({ hearts: 0, lastHeartRegen: minutesAgo(31) }, () => Promise.reject(new Error("offline"))));
    await vi.advanceTimersByTimeAsync(100);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
