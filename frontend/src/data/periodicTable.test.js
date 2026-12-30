import { describe, expect, it } from "vitest";
import { ELEMENTS } from "../utils/elements";
import { CLASSES, PERIODIC_TABLE } from "./periodicTable";

const by = Object.fromEntries(PERIODIC_TABLE.map((element) => [element.symbol, element]));
const CORES = { He: 2, Ne: 10, Ar: 18, Kr: 36, Xe: 54, Rn: 86 };

/** Elektronen in einer Schreibweise wie "[Ne] 3s2 3p5". */
const electrons = (configuration) =>
  configuration.split(" ").reduce((sum, part) => {
    const core = /^\[(\w+)\]$/.exec(part);
    return sum + (core ? CORES[core[1]] : Number(/^\d[spdf](\d+)$/.exec(part)[1]));
  }, 0);

describe("Periodensystem", () => {
  it("kennt alle 118 Elemente genau einmal und lückenlos", () => {
    expect(PERIODIC_TABLE).toHaveLength(118);
    expect(PERIODIC_TABLE.map(({ number }) => number)).toEqual(Array.from({ length: 118 }, (_, i) => i + 1));
    expect(new Set(PERIODIC_TABLE.map(({ symbol }) => symbol)).size).toBe(118);
    expect(new Set(PERIODIC_TABLE.map(({ name }) => name)).size).toBe(118);
    expect(PERIODIC_TABLE.every(({ kind }) => CLASSES[kind])).toBe(true);
  });

  it("hat in jeder Konfiguration so viele Elektronen wie Protonen", () => {
    PERIODIC_TABLE.forEach(({ symbol, number, configuration }) => {
      expect([symbol, electrons(configuration)]).toEqual([symbol, number]);
    });
  });

  it("setzt jedes Element auf einen eigenen Platz", () => {
    const main = PERIODIC_TABLE.filter(({ group }) => group);
    expect(main).toHaveLength(88);
    expect(new Set(main.map(({ period, group }) => `${period}-${group}`)).size).toBe(88);
    expect(PERIODIC_TABLE.filter(({ group }) => !group).every(({ kind }) => kind === "lanthanoid" || kind === "actinoid")).toBe(true);
    const place = (symbol) => [by[symbol].period, by[symbol].group];
    expect(place("H")).toEqual([1, 1]);
    expect(place("He")).toEqual([1, 18]);
    expect(place("B")).toEqual([2, 13]);
    expect(place("Sc")).toEqual([4, 3]);
    expect(place("Fe")).toEqual([4, 8]);
    expect(place("Hf")).toEqual([6, 4]);
    expect(place("Pb")).toEqual([6, 14]);
    expect(place("Og")).toEqual([7, 18]);
  });

  it("lässt Unbekanntes leer, statt zu raten", () => {
    expect(by.Ne.en).toBeNull();
    expect(by.Og.mass).toBeNull();
    expect(by.Tc.mass).toBe("[97]");
    expect(by.F.en).toBe(3.98);
    PERIODIC_TABLE.filter(({ en }) => en).forEach(({ en }) => {
      expect(en).toBeGreaterThanOrEqual(0.7);
      expect(en).toBeLessThanOrEqual(3.98);
    });
  });

  it("hat Massen, die bis auf die bekannten Ausnahmen steigen", () => {
    const value = ({ mass }) => Number(mass.replace(/[[\]]/g, ""));
    const falls = PERIODIC_TABLE.filter((element, i) => element.mass && i > 0 && value(element) < value(PERIODIC_TABLE[i - 1]));
    expect(falls.map(({ symbol }) => symbol)).toEqual(["K", "Ni", "I", "Pa", "Np", "Am"]);
  });

  it("nennt die Atome des Baukastens genauso", () => {
    Object.entries(ELEMENTS)
      .filter(([type]) => type !== "halogen")
      .forEach(([, { symbol, name }]) => expect(by[symbol].name).toBe(name));
  });
});
