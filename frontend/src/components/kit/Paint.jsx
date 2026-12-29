import { ELEMENTS } from "../../utils/elements";

// ---------------------------------------------------------------------------
// Kunststoff: Verläufe, die alle Atome der App gemeinsam benutzen. Einmal im
// Dokument, per url(#paint-…) angesprochen. Das Licht kommt von oben links.
// ---------------------------------------------------------------------------
const TOKENS = [...new Set(Object.values(ELEMENTS).map((element) => element.token))];

export function Paint() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        {TOKENS.map((token) => (
          <radialGradient key={token} id={`paint-${token}`} cx=".5" cy=".5" r=".5" fx=".34" fy=".28">
            <stop offset="0" stopColor={`var(--${token}-hi)`} />
            <stop offset=".46" stopColor={`var(--${token})`} />
            <stop offset="1" stopColor={`var(--${token}-lo)`} />
          </radialGradient>
        ))}
        <radialGradient id="paint-rim" cx=".5" cy=".5" r=".5">
          <stop offset=".76" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity=".26" />
        </radialGradient>
        <radialGradient id="paint-shine">
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".5" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

/** Eine Kugel mit Radius 1 um den Nullpunkt; Größe und Ort setzt der Aufrufer. */
export function UnitBall({ token }) {
  return (
    <>
      <circle r="1" fill={`url(#paint-${token})`} />
      <circle cx=".04" cy=".05" r=".95" fill="url(#paint-rim)" opacity=".6" />
      <ellipse cx="-.34" cy="-.42" rx=".3" ry=".19" transform="rotate(-38 -.34 -.42)" fill="url(#paint-shine)" opacity=".85" />
    </>
  );
}

export function Ball({ x = 0, y = 0, r, type }) {
  const token = ELEMENTS[type]?.token ?? "c";
  return (
    <g transform={`translate(${x} ${y}) scale(${r})`}>
      <UnitBall token={token} />
    </g>
  );
}

export const stickPath = (s) => `M${s.x1} ${s.y1}Q${s.cx} ${s.cy} ${s.x2} ${s.y2}`;

/** Ein Verbinder: Schattenseite, Körper, Lichtkante. */
export function Stick({ item }) {
  const d = stickPath(item);
  const w = item.width;
  return (
    <g fill="none">
      <path d={d} stroke="var(--stick-lo)" strokeWidth={w} />
      <path d={d} stroke="var(--stick)" strokeWidth={w * 0.72} transform={`translate(${-w * 0.08} ${-w * 0.1})`} />
      <path d={d} stroke="var(--stick-hi)" strokeWidth={w * 0.22} transform={`translate(${-w * 0.14} ${-w * 0.2})`} />
    </g>
  );
}

/** Lesbare Schriftfarbe auf einer Kugel. */
export const inkOn = (type) =>
  ["hydrogen", "sulfur"].includes(type) ? "var(--on-light)" : "var(--on-dark)";

/** Einzelnes Atom als Symbol, z. B. in Teilelisten. */
export function AtomIcon({ type, size = 32, label = true }) {
  const element = ELEMENTS[type] ?? ELEMENTS.carbon;
  return (
    <svg width={size} height={size} viewBox="-1.06 -1.06 2.12 2.12" aria-hidden="true" className="block shrink-0">
      <UnitBall token={element.token} />
      {label && (
        <text
          y=".34"
          textAnchor="middle"
          fontSize={element.symbol.length > 1 ? 0.82 : 0.96}
          fontWeight="800"
          fill={inkOn(type)}
        >
          {element.symbol}
        </text>
      )}
    </svg>
  );
}
