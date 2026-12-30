// ---------------------------------------------------------------------------
// Zahlen, wie man sie in Deutschland und auf dem Taschenrechner schreibt.
// ---------------------------------------------------------------------------
const SPACES = /[\s\u00a0\u2009\u202f]/g;
const POWER = /^(.*?)(?:e|(^|[·*x×⋅])10\^?(?=[+-]?\d))([+-]?\d+)$/i;

/** Dezimal- und Tausenderzeichen: Kommen beide vor, ist das letzte das Komma. */
function plain(text) {
  const last = Math.max(text.lastIndexOf(","), text.lastIndexOf("."));
  if (last < 0) return text;
  const mark = text[last];
  const other = mark === "," ? "." : ",";
  const many = text.split(mark).length > 2;
  if (many && text.includes(other)) return null;
  // 1.234.567: nur Tausender. 1.234,5: Tausender vor dem Komma. Sonst ist es das Komma.
  const [whole, digits] = many ? [text.replaceAll(mark, other), ""] : [text.slice(0, last), text.slice(last + 1)];
  const groups = many ? whole.split(other) : whole.split(other);
  if (groups.length > 1 && (!/^\d{1,3}$/.test(groups[0]) || groups.slice(1).some((group) => !/^\d{3}$/.test(group)))) return null;
  return `${groups.join("") || "0"}${digits && `.${digits}`}`;
}

/** Die Zahl in einer Eingabe, oder null, wenn dort keine (oder mehr als eine) steht. */
export function parseNumber(input) {
  const text = String(input ?? "").normalize("NFKC").replace(SPACES, "").replace(/[−–]/g, "-");
  const sign = text.startsWith("-") ? -1 : 1;
  const bare = text.replace(/^[+-]/, "");
  const power = POWER.exec(bare);
  // Allein stehendes 10^-3 meint 1·10^-3, eine schlichte 105 dagegen die Zahl.
  const lone = power && power[2] === "" && !bare.includes("^");
  const [mantissa, exponent] = power && !lone ? [power[2] === "" ? "1" : power[1], power[3]] : [bare, "0"];
  if (!/^[\d.,]*\d[.,]?$/.test(mantissa)) return null;
  const value = plain(mantissa.replace(/[.,]$/, ""));
  return value === null || !/^\d+(\.\d+)?$/.test(value) ? null : sign * Number(`${value}e${exponent}`);
}

/** Liegt der Wert nah genug am Ziel? Bei 0 gilt die Toleranz als absoluter Abstand. */
export function closeTo(value, target, tolerance = 0.02) {
  const room = target === 0 ? tolerance : Math.abs(target) * tolerance;
  return Math.abs(value - target) <= room * (1 + 1e-9);
}
