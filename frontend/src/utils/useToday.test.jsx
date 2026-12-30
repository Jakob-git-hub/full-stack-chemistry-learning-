import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import useToday from "./useToday";

afterEach(() => vi.useRealTimers());

it("nimmt den neuen Tag, sobald der Tab wieder sichtbar wird", () => {
  vi.useFakeTimers({ now: Date.parse("2026-12-30T22:00:00Z") });
  const { result } = renderHook(() => useToday());
  expect(result.current).toBe("2026-12-30");
  vi.setSystemTime(Date.parse("2026-12-31T06:00:00Z"));
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current).toBe("2026-12-31");
});
