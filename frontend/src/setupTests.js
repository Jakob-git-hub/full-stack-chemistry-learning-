// Test setup file
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, ""); // Sonst öffnet der nächste Test, was der letzte offen ließ.
});

Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: (() => {
    const storage = new Map();
    return {
      getItem: (key) => storage.get(String(key)) ?? null,
      setItem: (key, value) => storage.set(String(key), String(value)),
      removeItem: (key) => storage.delete(String(key)),
      clear: () => storage.clear(),
      key: (index) => [...storage.keys()][index] ?? null,
      get length() {
        return storage.size;
      },
    };
  })(),
});