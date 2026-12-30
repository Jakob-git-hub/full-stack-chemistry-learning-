import { describe, expect, it } from "vitest";
import { findElements } from "./elementSearch";

const symbols = (query) => findElements(query).map(({ symbol }) => symbol);

describe("findElements", () => {
  it("findet Symbol, Name und Ordnungszahl", () => {
    expect(symbols("cl")[0]).toBe("Cl");
    expect(symbols("Eisen")).toEqual(["Fe"]);
    expect(symbols("17")).toEqual(["Cl"]);
    expect(symbols(" kohlen ")).toEqual(["C"]);
  });
  it("stellt das genaue Symbol vor Namen, die so beginnen", () => {
    expect(symbols("c")[0]).toBe("C");
    expect(symbols("s")[0]).toBe("S");
  });
  it("kennt andere Schreibweisen", () => {
    expect(symbols("Jod")).toEqual(["I"]);
    expect(symbols("Kobalt")).toEqual(["Co"]);
    expect(symbols("Cäsium")).toEqual(["Cs"]);
    expect(symbols("molybdan")).toEqual(["Mo"]);
  });
  it("unterscheidet keine Suche von keinem Treffer", () => {
    expect(findElements("  ")).toBeNull();
    expect(findElements("xyz")).toEqual([]);
    expect(findElements("119")).toEqual([]);
  });
});
