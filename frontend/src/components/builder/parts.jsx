import { memo } from "react";
import { elementOf } from "../../utils/elements";
import { inkOn } from "../kit/Paint";

// ---------------------------------------------------------------------------
// Die Teile auf der Arbeitsfläche. Zwei Regeln, auf die sich Tests verlassen:
// Nur Atome tragen ein transform-Attribut an einem <g>, und jeder Strich einer
// Bindung ist genau eine <line>.
// ---------------------------------------------------------------------------
const f1 = (value) => Math.round(value * 10) / 10;

/** Glänzende Kugel mit festem Radius, ohne transform am <g>. */
export function Sphere({ r, token }) {
  return (
    <>
      <circle r={r} fill={`url(#paint-${token})`} />
      <circle cx={r * 0.04} cy={r * 0.05} r={r * 0.95} fill="url(#paint-rim)" opacity=".6" />
      <ellipse
        cx={-r * 0.34}
        cy={-r * 0.42}
        rx={r * 0.3}
        ry={r * 0.19}
        transform={`rotate(-38 ${-r * 0.34} ${-r * 0.42})`}
        fill="url(#paint-shine)"
        opacity=".85"
      />
    </>
  );
}

/** Offene Bindungsstelle: ein Loch in der Kugel, zum Rand hin verkürzt gesehen. */
function Hole({ angle, r }) {
  const [x, y] = [Math.cos(angle) * r * 0.7, Math.sin(angle) * r * 0.7];
  const turn = `rotate(${(angle * 180) / Math.PI} ${f1(x)} ${f1(y)})`;
  return (
    <>
      <ellipse cx={x + 0.9} cy={y + 1.3} rx="4.6" ry="6.2" transform={turn} fill="#fff" opacity=".42" />
      <ellipse cx={x} cy={y} rx="4.4" ry="6" transform={turn} fill="#000" opacity=".82" />
    </>
  );
}

export const BoardAtom = memo(function BoardAtom({
  id, type, symbol, x, y, holes, label, selected, picking, flagged, lifted, hit, nodeRef, onDown, onKey,
}) {
  const element = elementOf(type, { symbol });
  const r = element.radius;
  const angles = holes ? holes.split(" ").map(Number) : [];
  return (
    <g
      ref={(node) => nodeRef(id, node)}
      transform={`translate(${x},${y})`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      className={`atom ${lifted ? "is-lifted" : ""}`}
      onPointerDown={(event) => onDown(event, id)}
      onKeyDown={(event) => onKey(event, id)}
    >
      <g className="atom-glide">
        <circle className="atom-shadow" cx="5" cy="8" r={r} fill="#000" />
        {(selected || flagged) && (
          <circle
            className="atom-ring"
            r={r + 7}
            fill="none"
            strokeWidth="3.5"
            stroke={flagged ? "oklch(var(--bad))" : picking ? "oklch(var(--core))" : "oklch(var(--ink))"}
          />
        )}
        <circle className="atom-focus" r={r + 12} fill="none" stroke="oklch(var(--ink))" strokeWidth="2.5" />
        <g className="atom-ball">
          <Sphere r={r} token={element.token} />
          {angles.map((angle) => (
            <Hole key={angle} angle={angle} r={r} />
          ))}
          <text y={r * 0.33} textAnchor="middle" fontSize={r * (element.symbol.length > 1 ? 0.8 : 0.94)} fontWeight="800" fill={inkOn(type)}>
            {symbol ?? element.symbol}
          </text>
        </g>
        <circle r={Math.max(r + 6, hit)} fill="transparent" />
      </g>
    </g>
  );
});

// ---------------------------------------------------------------------------
// Verbinder
// ---------------------------------------------------------------------------
const STROKES = { 1: { w: 15, at: [0] }, 2: { w: 11, at: [-8.5, 8.5] }, 3: { w: 8.5, at: [-12, 0, 12] } };

/** Striche eines Verbinders: Schatten, Schattenseite, Körper, Lichtkante. */
function strokesOf(p, q, order) {
  const { w, at } = STROKES[order] ?? STROKES[1];
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const l = Math.hypot(dx, dy) || 1;
  const n = [-dy / l, dx / l];
  // Das Licht kommt von oben links, egal wie der Verbinder liegt.
  const lit = n[0] * -0.5 + n[1] * -0.86 >= 0 ? n : [-n[0], -n[1]];
  return at.map((offset) => {
    const point = (o, side, sx = 0, sy = 0) => [f1(o.x + n[0] * offset + lit[0] * side + sx), f1(o.y + n[1] * offset + lit[1] * side + sy)];
    const path = (side, sx, sy) => `M${point(p, side, sx, sy).join(" ")}L${point(q, side, sx, sy).join(" ")}`;
    const [x1, y1] = point(p, w * 0.08);
    const [x2, y2] = point(q, w * 0.08);
    return { w, shadow: path(0, 5, 8), low: path(0), high: path(w * 0.22), x1, y1, x2, y2 };
  });
}

/** Zeichnet einen vorhandenen Verbinder an neue Enden, ohne React zu bemühen. */
export function moveStick(node, p, q) {
  if (!node) return;
  strokesOf(p, q, Number(node.dataset.order)).forEach((s, i) => {
    const [shadow, low, line, high] = [...node.children].slice(i * 4, i * 4 + 4);
    shadow.setAttribute("d", s.shadow);
    low.setAttribute("d", s.low);
    ["x1", "y1", "x2", "y2"].forEach((key) => line.setAttribute(key, s[key]));
    high.setAttribute("d", s.high);
  });
  node.lastElementChild.setAttribute("d", `M${f1(p.x)} ${f1(p.y)}L${f1(q.x)} ${f1(q.y)}`);
}

export const BoardStick = memo(function BoardStick({ id, x1, y1, x2, y2, order, selected, nodeRef, onDown }) {
  const [p, q] = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
  return (
    <g ref={(node) => nodeRef(id, node)} data-order={order} className="stick" onPointerDown={(event) => onDown(event, id)}>
      {strokesOf(p, q, order).flatMap((s, i) => [
        <path key={`a${i}`} d={s.shadow} stroke="#000" strokeOpacity=".2" strokeWidth={s.w} />,
        <path key={`b${i}`} d={s.low} stroke={selected ? "oklch(var(--ink))" : "var(--stick-lo)"} strokeWidth={selected ? s.w + 6 : s.w} />,
        <line key={`c${i}`} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="var(--stick)" strokeWidth={s.w * 0.74} />,
        <path key={`d${i}`} d={s.high} stroke="var(--stick-hi)" strokeWidth={s.w * 0.2} />,
      ])}
      <path className="stick-hit" d={`M${x1} ${y1}L${x2} ${y2}`} stroke="transparent" strokeWidth="34" />
    </g>
  );
});

/** Leere Rille zwischen zwei Nachbarn: Hier passt ein Verbinder hinein. */
export function EmptyGroove({ p, q, label, onPick, preview = false }) {
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const l = Math.hypot(dx, dy) || 1;
  const cut = (inset) =>
    `M${f1(p.x + (dx / l) * inset)} ${f1(p.y + (dy / l) * inset)}L${f1(q.x - (dx / l) * inset)} ${f1(q.y - (dy / l) * inset)}`;
  const drawing = (
      <path d={cut(20)} stroke="oklch(var(--core))" strokeWidth="15" />
  );
  if (preview) return <g className="groove-preview" pointerEvents="none">{drawing}</g>;
  return (
    <g
      className="groove-slot"
      role="button"
      tabIndex={0}
      aria-label={label}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.preventDefault();
        onPick();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onPick(true);
      }}
    >
      <path className="groove-focus" d={cut(20)} stroke="oklch(var(--ink))" strokeWidth="25" />
      {drawing}
      <path d={cut(14)} stroke="transparent" strokeWidth="46" />
    </g>
  );
}

/** Raster der Arbeitsfläche, nur eben sichtbar. */
export function Pegs({ id }) {
  return (
    <pattern id={id} x="-20" y="-20" width="40" height="40" patternUnits="userSpaceOnUse">
      <circle cx="20" cy="20" r="1.8" fill="oklch(var(--foam-wall) / 0.55)" />
    </pattern>
  );
}
