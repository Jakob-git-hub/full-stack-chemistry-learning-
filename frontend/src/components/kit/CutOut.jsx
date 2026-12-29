import { forwardRef, useId } from "react";
import { elementOf } from "../../utils/elements";
import { kindOf } from "../../utils/labels";
import { modelForChallenge } from "../../utils/moleculeModel";
import { Ball, Stick, inkOn, stickPath } from "./Paint";
import { shapeFor } from "./shapes";

// ---------------------------------------------------------------------------
// Aussparung im Schaumstoff. Der Zustand steckt im Material:
//
//   done   Das fertige Teil liegt drin.
//   next   Der Schnitt geht bis auf den leuchtenden Kern.
//   later  Nur angedrückt, Ton in Ton.
//
// Lektionen ohne Molekül (Quiz, Anleitung) bekommen ihre eigene Form.
// Auf Papier wird nichts ausgeschnitten: bare zeichnet nur das Modell.
// ---------------------------------------------------------------------------

/**
 * Plätze für die Elementsymbole am Boden. Liegt eine Kugel halb hinter einer
 * anderen, rückt ihr Symbol nach außen, bis beide lesbar sind.
 */
export function engravings(items) {
  const balls = items.filter((item) => item.kind === "ball");
  const spots = [];
  // Von vorn nach hinten: die vordere Kugel behält ihren Platz.
  for (const ball of [...balls].reverse()) {
    let { x, y } = ball;
    let fits = true;
    for (const other of spots) {
      const room = (other.r + ball.r) * 0.62;
      const [dx, dy] = [x - other.x, y - other.y];
      const distance = Math.hypot(dx, dy) || 1;
      if (distance >= room) continue;
      x += (dx / distance) * (room - distance);
      y += (dy / distance) * (room - distance);
      if (Math.hypot(x - ball.x, y - ball.y) > ball.r * 0.6) fits = false;
    }
    if (fits) spots.push({ ...ball, x, y });
  }
  return spots;
}

const CutOut = forwardRef(function CutOut(
  {
    challenge,
    shape,
    state = "later",
    width = 300,
    height = 190,
    maxScale = 0.62,
    depth = 6,
    engrave = false,
    bare = false,
    letters = false,
    align = "center",
    className = "",
    style,
  },
  floorRef
) {
  const id = `cut${useId().replace(/\W/g, "")}`;
  const model = shape ? null : modelForChallenge(challenge);
  const form = model ? null : shapeFor(shape ?? kindOf(challenge));
  const { d, box } = model ? model.outline : form;

  const k = Math.min(maxScale, (width - depth * 2) / box.width, (height - depth * 3) / box.height);
  const x = align === "start" ? -box.x * k : width / 2 - (box.x + box.width / 2) * k;
  const place = `translate(${x} ${
    height / 2 - (box.y + box.height / 2) * k
  }) scale(${k})`;
  const core = state === "next";
  // Buchstaben nur auf Kugeln, die nicht halb hinter einer anderen liegen.
  const named = new Set(letters && model ? engravings(model.items).filter((ball) => model.items.some((item) => item.key === ball.key && Math.hypot(item.x - ball.x, item.y - ball.y) < ball.r * 0.25)).map((ball) => ball.key) : []);
  const done = state === "done";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={`cutout block h-auto w-full overflow-visible ${className}`} style={style} aria-hidden="true">
      {!bare && (
        <>
          <clipPath id={id}>
            <path d={d} transform={place} />
          </clipPath>
          {/* Lichtkante unten rechts, Schnittwand, dann der verschobene Boden */}
          <g transform={`translate(${depth * 0.18} ${depth * 0.32})`}>
            <path d={d} transform={place} fill="oklch(var(--foam-lip))" />
          </g>
          <path d={d} transform={place} fill={core ? "oklch(var(--core-wall))" : "oklch(var(--foam-wall))"} />
          <g clipPath={`url(#${id})`}>
            <g ref={floorRef} className="cutout-floor" transform={`translate(${depth * 0.6} ${depth})`}>
              <path d={d} transform={place} fill={core ? "oklch(var(--core))" : "oklch(var(--foam-in))"} />
              {engrave && model && (
                <g transform={place} fill={core ? "oklch(var(--core-wall))" : "oklch(var(--foam-wall))"} fontWeight="800" textAnchor="middle">
                  {engravings(model.items).map((ball) => (
                    <text key={ball.key} x={ball.x} y={ball.y + ball.r * 0.3} fontSize={ball.r * 0.86}>
                      {elementOf(ball.type).symbol}
                    </text>
                  ))}
                </g>
              )}
            </g>
            {done && model && (
              <g className="cutout-shadow" transform={`translate(${depth * 0.7} ${depth * 1.15})`}>
                <g transform={place} opacity=".28" fill="#000" stroke="#000">
                  {model.items.map((item) =>
                    item.kind === "ball" ? (
                      <circle key={item.key} cx={item.x} cy={item.y} r={item.r} stroke="none" />
                    ) : (
                      <path key={item.key} d={stickPath(item)} fill="none" strokeWidth={item.width} />
                    )
                  )}
                </g>
              </g>
            )}
          </g>
        </>
      )}
      {done && (
        <g className="cutout-part">
          <g transform={place}>
            {model
              ? model.items.map((item) =>
                  item.kind === "ball" ? (
                    <g key={item.key}>
                      <Ball x={item.x} y={item.y} r={item.r} type={item.type} />
                      {named.has(item.key) && (
                        <text x={item.x} y={item.y + item.r * 0.32} fontSize={item.r * 0.9} fontWeight="800" textAnchor="middle" fill={inkOn(item.type)}>
                          {elementOf(item.type).symbol}
                        </text>
                      )}
                    </g>
                  ) : (
                    <Stick key={item.key} item={item} />
                  )
                )
              : form.part}
          </g>
        </g>
      )}
    </svg>
  );
});

export default CutOut;
