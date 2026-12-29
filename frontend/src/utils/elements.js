// ---------------------------------------------------------------------------
// Elemente im Baukasten. Farben folgen der CPK-Konvention, die auch echte
// Molekülbaukästen verwenden; die Werte selbst stehen als Tokens in index.css.
//
//   valence  übliche Bindungszahl; danach werden Wasserstoffe ergänzt
//   max      höchste Bindungszahl, wenn sie davon abweicht (z. B. Schwefelsäure)
//   ball     Kugelradius im räumlichen Modell (Ångström)
//   radius   Kugelradius auf der Arbeitsfläche (SVG-Einheiten)
// ---------------------------------------------------------------------------
export const ELEMENTS = {
  carbon: { symbol: "C", name: "Kohlenstoff", valence: 4, ball: 0.46, radius: 34, token: "c" },
  hydrogen: { symbol: "H", name: "Wasserstoff", valence: 1, ball: 0.34, radius: 25, token: "h" },
  oxygen: { symbol: "O", name: "Sauerstoff", valence: 2, ball: 0.45, radius: 33, token: "o" },
  nitrogen: { symbol: "N", name: "Stickstoff", valence: 3, ball: 0.45, radius: 33, token: "n" },
  sulfur: { symbol: "S", name: "Schwefel", valence: 2, max: 6, ball: 0.5, radius: 36, token: "s" },
  phosphorus: { symbol: "P", name: "Phosphor", valence: 3, max: 5, ball: 0.5, radius: 36, token: "p" },
  fluorine: { symbol: "F", name: "Fluor", valence: 1, ball: 0.42, radius: 31, token: "x" },
  chlorine: { symbol: "Cl", name: "Chlor", valence: 1, ball: 0.5, radius: 36, token: "x" },
  bromine: { symbol: "Br", name: "Brom", valence: 1, ball: 0.52, radius: 37, token: "br" },
  iodine: { symbol: "I", name: "Iod", valence: 1, ball: 0.55, radius: 38, token: "i" },
  halogen: { symbol: "X", name: "Halogen", valence: 1, ball: 0.5, radius: 36, token: "x" },
};

export const maxValenceOf = (type) => ELEMENTS[type]?.max ?? ELEMENTS[type]?.valence ?? 4;

/** Übliche Bindungszahl; bei S und P die nächsthöhere, wenn schon mehr belegt ist (2, 4, 6 / 3, 5). */
export function valenceOf(type, used = 0) {
  let valence = ELEMENTS[type]?.valence ?? 4;
  while (valence < used && valence < maxValenceOf(type)) valence += 2;
  return valence;
}

const HALOGENS = ["fluorine", "chlorine", "bromine", "iodine"];

/**
 * Element zu einem Atomtyp. Nennt der Generator nur "halogen", entscheidet das
 * mitgelieferte Symbol, ob es Chlor oder Brom ist.
 */
export function elementOf(type, { symbol, name } = {}) {
  const specific = type === "halogen" && HALOGENS.find((key) => ELEMENTS[key].symbol === symbol);
  return (
    ELEMENTS[specific || type] ?? {
      symbol: symbol ?? "?",
      name: name ?? "Unbekanntes Element",
      valence: 4,
      ball: 0.46,
      radius: 34,
      token: "c",
    }
  );
}

/** Teile in der Ablage: was die Lektion vorgibt, ergänzt um alles, was das Ziel braucht. */
export function paletteFor(given, targetAtoms = []) {
  const palette = given?.length ? [...given] : ["carbon", "hydrogen", "oxygen", "nitrogen"].map((type) => ({ type }));
  const symbolIn = (item) => elementOf(item.type, item).symbol;
  const known = new Set(palette.map(symbolIn));
  targetAtoms.forEach(({ type, symbol }) => {
    const wanted = elementOf(type, { symbol }).symbol;
    if (known.has(wanted)) return;
    known.add(wanted);
    palette.push({ type, symbol: wanted });
  });
  return palette.map((item) => ({ ...item, symbol: symbolIn(item), name: elementOf(item.type, item).name }));
}
