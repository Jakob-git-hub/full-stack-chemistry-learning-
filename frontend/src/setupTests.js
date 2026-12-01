// Test setup file
import "@testing-library/jest-dom/vitest";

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