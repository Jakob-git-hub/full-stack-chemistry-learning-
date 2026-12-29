// ---------------------------------------------------------------------------
// Formen für alles, was kein Molekül ist. Maße in denselben Einheiten wie die
// Modelle (100 = 1 Ångström), damit Strichstärken und Tiefen zusammenpassen.
//
//   d     Umriss der Aussparung
//   box   umschließendes Rechteck des Umrisses
//   part  das fertige Teil, das darin liegt
// ---------------------------------------------------------------------------
const f1 = (v) => Math.round(v * 10) / 10;

/** Abgerundetes, gedrehtes Rechteck als Pfad. */
function card(cx, cy, w, h, r, degrees = 0) {
  const a = (degrees * Math.PI) / 180;
  const at = (x, y) =>
    `${f1(cx + x * Math.cos(a) - y * Math.sin(a))} ${f1(cy + x * Math.sin(a) + y * Math.cos(a))}`;
  const [x, y] = [w / 2, h / 2];
  const arc = (px, py) => `A${r} ${r} 0 0 1 ${at(px, py)}`;
  return (
    `M${at(-x + r, -y)}L${at(x - r, -y)}${arc(x, -y + r)}L${at(x, y - r)}${arc(x - r, y)}` +
    `L${at(-x + r, y)}${arc(-x, y - r)}L${at(-x, -y + r)}${arc(-x + r, -y)}Z`
  );
}

const paper = "oklch(var(--paper))";
const line = "oklch(var(--ink) / .3)";

const QUIZ = {
  d: card(-26, 6, 190, 244, 26, -11) + card(38, -2, 190, 244, 26, 7),
  box: { x: -152, y: -148, width: 306, height: 290 },
  part: (
    <>
      <path d={card(-26, 6, 172, 226, 18, -11)} fill={paper} stroke={line} strokeWidth="3" />
      <path d={card(38, -2, 172, 226, 18, 7)} fill={paper} stroke={line} strokeWidth="3" />
      <g transform="translate(38 -2) rotate(7)" fill="none" stroke="oklch(var(--core))" strokeWidth="21" strokeLinecap="round">
        <path d="M-30 -32a31 31 0 1 1 46 27c-11 7-15 14-15 29" />
        <path d="M1 60v.1" />
      </g>
    </>
  ),
};

const MANUAL = {
  d: card(-72, 0, 162, 214, 20, -4) + card(72, 0, 162, 214, 20, 4),
  box: { x: -164, y: -118, width: 328, height: 236 },
  part: (
    <>
      <path d={card(-70, 0, 146, 196, 12, -4)} fill={paper} stroke={line} strokeWidth="3" />
      <path d={card(70, 0, 146, 196, 12, 4)} fill={paper} stroke={line} strokeWidth="3" />
      <g fill="none" stroke={line} strokeWidth="9" strokeLinecap="round">
        <path d="M34 -52l66 5M31 -22l66 5M29 8l66 5M27 38l40 3" />
      </g>
      <g transform="translate(-72 0) rotate(-4)">
        <circle cx="-24" cy="22" r="26" fill="url(#paint-c)" />
        <circle cx="28" cy="-24" r="21" fill="url(#paint-o)" />
        <path d="M-6 5l18 -16" stroke="var(--stick)" strokeWidth="11" />
      </g>
    </>
  ),
};

const FLASK = {
  d: "M-46 -150a22 22 0 0 1 22 -22h48a22 22 0 0 1 14 39v62l82 148a42 42 0 0 1 -37 62h-166a42 42 0 0 1 -37 -62l82 -148v-62a22 22 0 0 1 -8 -17Z",
  box: { x: -126, y: -172, width: 252, height: 311 },
  part: (
    <>
      <path d="M-26 -152h52a9 9 0 0 1 0 18h-3v68l84 152a27 27 0 0 1 -24 40h-166a27 27 0 0 1 -24 -40l84 -152v-68h-3a9 9 0 0 1 0 -18Z" fill="oklch(1 0 0 / .6)" stroke="oklch(var(--ink) / .4)" strokeWidth="5" strokeLinejoin="round" />
      <path d="M-60 24h120l37 68a18 18 0 0 1 -16 27h-162a18 18 0 0 1 -16 -27Z" fill="var(--i)" />
      <path d="M-60 24h120l4 8h-128Z" fill="var(--i-hi)" />
    </>
  ),
};

// Abzeichen: glänzende Plaketten in den Farben der Atome.
const badge = (d, box, token, extra = null) => ({
  d,
  box,
  part: (
    <>
      <g transform="scale(.93)">
        <path d={d} fill={`url(#paint-${token})`} />
        <path d={d} fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="5" />
      </g>
      {extra}
    </>
  ),
});

const hexagon = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 3) * i - Math.PI / 2;
  return [130 * Math.cos(a), 130 * Math.sin(a)];
});
const roundedPolygon = (points, r) =>
  points
    .map((p, i) => {
      const prev = points[(i + points.length - 1) % points.length];
      const next = points[(i + 1) % points.length];
      const toward = (q) => {
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        return `${f1(p[0] + ((q[0] - p[0]) / l) * r)} ${f1(p[1] + ((q[1] - p[1]) / l) * r)}`;
      };
      return `${i ? "L" : "M"}${toward(prev)}Q${f1(p[0])} ${f1(p[1])} ${toward(next)}`;
    })
    .join("") + "Z";

const RING = badge(
  roundedPolygon(hexagon, 30),
  { x: -113, y: -130, width: 226, height: 260 },
  "n",
  <path
    d={roundedPolygon(hexagon.map(([x, y]) => [x * 0.5, y * 0.5]), 12)}
    fill="none"
    stroke="var(--on-dark)"
    strokeWidth="16"
    strokeLinejoin="round"
  />
);

const FLAME = badge(
  "M4 -146c10 58 92 92 92 172a96 96 0 0 1 -192 0c0 -42 20 -66 42 -92c24 -28 52 -46 58 -80Z",
  { x: -96, y: -146, width: 192, height: 268 },
  "p",
  <path d="M0 8c4 24 34 36 34 66a34 34 0 0 1 -68 0c0 -30 30 -42 34 -66Z" fill="var(--s-hi)" />
);

const COIN = badge(
  "M-126 0a126 126 0 1 1 252 0a126 126 0 1 1 -252 0Z",
  { x: -126, y: -126, width: 252, height: 252 },
  "s",
  <text y="29" textAnchor="middle" fontSize="84" fontWeight="900" style={{ fontStretch: "118%" }} fill="var(--on-light)">
    100
  </text>
);

const HEART = badge(
  "M0 122C-84 62 -128 14 -128 -40a70 70 0 0 1 128 -40a70 70 0 0 1 128 40C128 14 84 62 0 122Z",
  { x: -128, y: -112, width: 256, height: 234 },
  "o"
);

const SHAPES = { quiz: QUIZ, tutorial: MANUAL, flask: FLASK, ring: RING, flame: FLAME, coin: COIN, heart: HEART };

export const shapeFor = (name) => (name === "read" ? MANUAL : SHAPES[name] ?? FLASK);
