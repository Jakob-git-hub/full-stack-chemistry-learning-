import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { elementOf } from "../../utils/elements";
import { modelForChallenge } from "../../utils/moleculeModel";
import { prefersReducedMotion } from "../../utils/motion";
import { klack } from "../../utils/sound";
import { unfold } from "../../utils/unfold";
import useEvent from "../../utils/useEvent";
import CutOut, { engravings } from "../kit/CutOut";
import { UnitBall, inkOn } from "../kit/Paint";
import { createShow, flatOn } from "./show";

const TURNED = "chemvibe_model_turned";
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const STEP = Math.PI / 12;

const knowsHow = () => {
  try {
    return localStorage.getItem(TURNED) === "1";
  } catch {
    return true;
  }
};

/** Quiz und Anleitung haben kein Molekül: Hier fällt nur das fertige Teil ins Fach. */
function ShapeStage({ challenge, sound, onLand }) {
  const [still] = useState(prefersReducedMotion);
  const land = useEvent(() => {
    if (sound && !still) klack();
    onLand();
  });
  useEffect(() => {
    const id = setTimeout(land, still ? 0 : 470);
    return () => clearTimeout(id);
  }, [land, still]);
  return (
    <div className="stage" style={{ viewTransitionName: "molecule" }}>
      <CutOut challenge={challenge} state="done" width={720} height={560} maxScale={1.5} depth={17} className="shape-drop h-full" />
    </div>
  );
}

/** Größe der Bühne in Pixeln, vor dem ersten Bild bekannt. */
function useSize(box) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) flushSync(() => setSize({ width: Math.round(width), height: Math.round(height) }));
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [box]);
  return size;
}

function ModelStage({ model, challenge, name, built = null, missing = null, named = true, stay = false, sound, landed, onLand }) {
  const id = `stage${useId().replace(/\W/g, "")}`;
  const box = useRef(null);
  const svg = useRef(null);
  const size = useSize(box);
  const show = useRef(null);
  const played = useRef(false);
  const items = useRef(new Map());
  const layers = useRef({});
  const [still] = useState(prefersReducedMotion);
  const [known, setKnown] = useState(knowsHow);
  const [held, setHeld] = useState(false);
  // Solange ein Atom fehlt, liegt das Modell still da und wartet.
  const waiting = missing !== null;
  const landedRef = useRef(false);

  const place = useMemo(() => {
    if (!size) return null;
    const { box: cut } = model.outline;
    // Im Nachschlagen liegen die Reiter dicht darüber: Dort bleibt Luft für den Flug.
    const [aside, above] = stay ? [72, Math.min(150, Math.max(76, size.height * 0.27))] : [40, 76];
    const k = Math.min(1.9, (size.width - aside) / cut.width, (size.height - above) / cut.height);
    // Auf einer Bühne ohne Platz gibt es nichts zu zeigen (schmale Fenster, Tastatur offen).
    if (k <= 0) return null;
    return {
      k,
      x: size.width / 2 - (cut.x + cut.width / 2) * k,
      y: size.height / 2 - (cut.y + cut.height / 2) * k,
      depth: Math.min(17, Math.max(9, 12 * k)),
    };
  }, [size, model, stay]);

  const land = useEvent(() => {
    if (sound && !still) klack({ volume: landedRef.current ? 0.6 : 1 });
    landedRef.current = true;
    onLand();
  });

  useLayoutEffect(() => {
    if (!place) return undefined;
    const first = !played.current;
    const flat = first && !still ? flatOn(svg.current, built, unfold(model, built), model) : null;
    show.current = createShow({ model, place, nodes: { ...layers.current, items: items.current }, flat, onLand: land });
    if (waiting) {
      show.current.rest();
      return () => show.current.stop();
    }
    if (first && !still) {
      show.current.play();
      // Erst wenn wirklich ein Bild lief, gilt der Auftritt als gespielt.
      const id = requestAnimationFrame(() => (played.current = true));
      return () => {
        cancelAnimationFrame(id);
        show.current.stop();
      };
    }
    show.current.rest();
    // Ändert sich die Fenstergröße mitten im Auftritt, liegt das Teil eben schon da.
    if (!landedRef.current) land();
    played.current = true;
    return () => show.current.stop();
  }, [place, model, built, still, waiting, land]);

  // --- Herausheben und drehen ----------------------------------------------
  const hand = useRef(null);
  const keyed = useRef(false);
  const learned = () => {
    if (known) return;
    setKnown(true);
    try {
      localStorage.setItem(TURNED, "1");
    } catch {
      // Dann erscheint der Hinweis beim nächsten Mal eben wieder.
    }
  };

  const down = (event) => {
    if (event.button > 0 || waiting || !show.current || show.current.busy) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    hand.current = { x: event.clientX, y: event.clientY, moved: 0, trail: [] };
    setHeld(true);
    show.current.grab(still);
  };
  const move = (event) => {
    const grip = hand.current;
    if (!grip) return;
    const reach = 0.34 * model.outline.box.width * place.k;
    const [dx, dy] = [(event.clientX - grip.x) / reach, (event.clientY - grip.y) / reach];
    Object.assign(grip, { x: event.clientX, y: event.clientY, moved: grip.moved + Math.hypot(dx, dy) });
    grip.trail.push({ t: event.timeStamp, dx, dy });
    if (grip.trail.length > 6) grip.trail.shift();
    show.current.turnBy(dx, dy, still);
  };
  const up = (event) => {
    const grip = hand.current;
    if (!grip) return;
    hand.current = null;
    setHeld(false);
    if (still) return stay ? undefined : show.current.rest();
    const recent = grip.trail.filter(({ t }) => event.timeStamp - t < 90);
    const sum = (key) => recent.reduce((total, step) => total + step[key], 0);
    const time = Math.max(16, recent.length ? event.timeStamp - recent[0].t : 16);
    const [dx, dy] = [sum("dx"), sum("dy")];
    const tap = grip.moved < 0.03;
    if (!tap) learned();
    return show.current.release({ axis: [dy || 1e-6, dx, 0], speed: Math.min(0.02, Math.hypot(dx, dy) / time), tap, stay });
  };

  const key = (event) => {
    const step = ARROWS[event.key];
    if (step && !waiting && !show.current?.busy) {
      event.preventDefault();
      learned();
      keyed.current = true;
      show.current.grab(true);
      show.current.turnBy(step[0] * STEP, step[1] * STEP, true);
    } else if (event.key === "Escape") putBack();
  };
  const putBack = () => {
    if (keyed.current) show.current?.rest();
    keyed.current = false;
  };

  const register = (key, slot) => (node) => {
    if (!node) return;
    items.current.set(key, { ...items.current.get(key), [slot]: node });
  };
  const cut = place && { d: model.outline.d, transform: `translate(${place.x} ${place.y}) scale(${place.k})` };

  return (
    <div
      ref={box}
      className="stage"
      role="group"
      aria-roledescription="drehbares Modell"
      aria-label={waiting ? `${name} als Modell` : `${name} als Modell. Die Pfeiltasten drehen es.`}
      tabIndex={waiting ? undefined : 0}
      onKeyDown={key}
      onBlur={putBack}
    >
      {place ? (
        <svg ref={svg} viewBox={`0 0 ${size.width} ${size.height}`} className={`stage-canvas ${landed ? "is-done" : ""}`} style={landed && named ? { viewTransitionName: "molecule" } : undefined} aria-hidden="true">
          <defs>
            <clipPath id={`${id}-in`}>
              <path {...cut} />
            </clipPath>
            <clipPath id={`${id}-out`}>
              <path clipRule="evenodd" transform={cut.transform} d={`M-9999 -9999H9999V9999H-9999Z${cut.d}`} />
            </clipPath>
            <g id={`${id}-shade`}>
              <g ref={(node) => (layers.current.shade = node)} fill="#000" stroke="#000">
                {model.items.map((item) =>
                  item.kind === "ball" ? (
                    <circle key={item.key} ref={register(item.key, "shade")} stroke="none" opacity={item.index === missing ? 0 : undefined} />
                  ) : (
                    <path key={item.key} ref={register(item.key, "shade")} fill="none" />
                  )
                )}
              </g>
            </g>
          </defs>

          <g transform={`translate(${place.depth * 0.18} ${place.depth * 0.32})`}>
            <path {...cut} className="cut-hole" fill="oklch(var(--foam-lip))" />
          </g>
          <path {...cut} className="cut-wall" />
          <g clipPath={`url(#${id}-in)`}>
            <g transform={`translate(${place.depth * 0.6} ${place.depth})`}>
              <path {...cut} className="cut-floor" />
              <g transform={cut.transform} className="cut-letters" fontWeight="800" textAnchor="middle">
                {engravings(model.items).map((ball) => (
                  <text key={ball.key} x={ball.x} y={ball.y + ball.r * 0.3} fontSize={ball.r * 0.86}>
                    {elementOf(ball.type).symbol}
                  </text>
                ))}
              </g>
            </g>
            <use ref={(node) => (layers.current.inside = node)} href={`#${id}-shade`} />
          </g>
          <g clipPath={`url(#${id}-out)`}>
            <use ref={(node) => (layers.current.outside = node)} href={`#${id}-shade`} />
          </g>

          <g className={`stage-part ${held ? "is-held" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <path {...cut} fill="transparent" />
            <g ref={(node) => (layers.current.part = node)}>
              {model.items.map((item) =>
                item.kind === "ball" ? (
                  <g key={item.key} ref={register(item.key, "part")} data-atom={item.index} opacity={item.index === missing ? 0 : undefined}>
                    <UnitBall token={elementOf(item.type).token} />
                    <text ref={register(item.key, "letter")} y=".33" textAnchor="middle" fontSize=".94" fontWeight="800" fill={inkOn(item.type)}>
                      {elementOf(item.type).symbol}
                    </text>
                  </g>
                ) : (
                  <g key={item.key} ref={register(item.key, "part")} fill="none">
                    <path stroke="var(--stick-lo)" />
                    <path stroke="var(--stick)" />
                    <path stroke="var(--stick-hi)" />
                  </g>
                )
              )}
            </g>
          </g>
        </svg>
      ) : (
        challenge && <CutOut challenge={challenge} state="done" width={720} height={560} maxScale={1.7} depth={17} />
      )}
      {place && !known && (
        <p className={`stage-hint ${landed ? "is-on" : ""}`} aria-hidden="true">
          Nimm es heraus und dreh es.
        </p>
      )}
    </div>
  );
}

/**
 * Bühne nach der Lektion: Das eigene flache Molekül klappt in seine wahre Form
 * auf, dreht sich und fällt in sein Fach. Danach kann man es herausheben und
 * drehen; losgelassen fällt es zurück, mit stay erst beim Antippen. onLand
 * meldet den Aufschlag. model geht vor challenge.
 */
export default function MoleculeStage(props) {
  const model = props.model ?? modelForChallenge(props.challenge);
  return model ? <ModelStage {...props} model={model} /> : <ShapeStage {...props} />;
}
