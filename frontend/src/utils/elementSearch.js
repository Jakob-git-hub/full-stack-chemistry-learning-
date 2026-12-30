import { PERIODIC_TABLE } from "../data/periodicTable";

// Ältere oder alltägliche Schreibweisen, unter denen man auch sucht.
const ALSO = {
  Ca: "Kalzium", Co: "Kobalt", I: "Jod", Cs: "Cäsium", Bi: "Wismut", Si: "Silizium", Zr: "Zirkon",
  At: "Astatin", O: "Oxygenium", N: "Nitrogenium", H: "Hydrogenium", Ts: "Tennessine",
};

const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Elemente zu Name, Symbol oder Ordnungszahl, das beste zuerst. Leere Suche: null.
 */
export function findElements(query) {
  const text = plain(query.trim());
  if (!text) return null;
  if (/^\d+$/.test(text)) return PERIODIC_TABLE.filter(({ number }) => number === Number(text));
  const rank = ({ symbol, name }) => {
    const names = [name, ALSO[symbol]].filter(Boolean).map(plain);
    if (plain(symbol) === text) return 0;
    if (names.includes(text)) return 1;
    if (names.some((item) => item.startsWith(text))) return 2;
    // Mitten im Wort erst ab drei Buchstaben, sonst passt fast alles.
    return text.length > 2 && names.some((item) => item.includes(text)) ? 3 : null;
  };
  return PERIODIC_TABLE.map((element) => ({ element, rank: rank(element) }))
    .filter((hit) => hit.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.element.number - b.element.number)
    .map((hit) => hit.element);
}
