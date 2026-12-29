import { useEffect, useRef, useState } from "react";
import { elementOf } from "../../utils/elements";
import { lessonName, taskOf } from "../../utils/labels";
import { Sphere } from "../builder/parts";
import { inkOn } from "../kit/Paint";
import Leaflet from "../lesson/Leaflet";
import MoleculeStage from "../result/MoleculeStage";

/* ---------------------------------------------------------------------------
   DREHBUCH: eine Lektion in einem einzigen Fach. Der Text läuft vorbei, das
   Fach bleibt stehen, und dieselben Atome gehen durch alle drei Schritte.

     1   Die Seite liegt im Fach.
     2   Die Seite rutscht hinaus, die Atome springen nacheinander herein
         und stecken sich zusammen.                    (Pose to pose, Stagger)
     3   Aus der flachen Zeichnung klappt das Modell auf, dreht sich einmal
         und fällt in seine Aussparung.                        (Solid drawing)

   Rückwärts läuft alles zurück. Bei weniger Bewegung blenden die Bilder um.
   ------------------------------------------------------------------------ */

// Methanol, so wie es auf der Arbeitsfläche liegt.
const ATOMS = [["carbon", -60, 0], ["oxygen", 50, 0], ["hydrogen", -60, -110], ["hydrogen", -60, 110], ["hydrogen", -170, 0], ["hydrogen", 160, 0]];
const BONDS = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5]];

function Drawing({ svg }) {
  return (
    <svg ref={svg} viewBox="-240 -175 480 350" className="story-flat" aria-hidden="true">
      {BONDS.map(([a, b], i) => {
        const [[, x1, y1], [, x2, y2]] = [ATOMS[a], ATOMS[b]];
        return (
          <g key={i} className="story-stick" style={{ "--i": i }}>
            <path d={`M${x1 + 4} ${y1 + 7}L${x2 + 4} ${y2 + 7}`} stroke="#000" strokeOpacity=".2" strokeWidth="15" />
            <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke="var(--stick-lo)" strokeWidth="15" />
            <path d={`M${x1 - 1} ${y1 - 1}L${x2 - 1} ${y2 - 1}`} stroke="var(--stick)" strokeWidth="11" />
          </g>
        );
      })}
      {ATOMS.map(([type, x, y], i) => {
        const { radius, token, symbol } = elementOf(type);
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <g className="story-atom" style={{ "--i": i }}>
              <circle cx="4" cy="7" r={radius} opacity=".2" />
              <Sphere r={radius} token={token} />
              <text y={radius * 0.33} textAnchor="middle" fontSize={radius * 0.94} fontWeight="800" fill={inkOn(type)}>
                {symbol}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Wo die gezeichneten Atome gerade im Fenster liegen: Von dort klappt das Modell auf. */
function readFlat(svg) {
  const box = svg?.getBoundingClientRect();
  if (!box?.width) return null;
  const unit = Math.min(box.width / 480, box.height / 350);
  const [cx, cy] = [box.left + box.width / 2, box.top + box.height / 2];
  return {
    unit,
    atoms: ATOMS.map(([type, x, y]) => ({ type, symbol: elementOf(type).symbol, x: cx + x * unit, y: cy + y * unit })),
    bonds: BONDS.map(([a, b]) => ({ a, b, order: 1 })),
  };
}

/** Klappt beim Einsetzen aus der Zeichnung auf. */
function Model({ lesson, built }) {
  const [landed, setLanded] = useState(false);
  return (
    <div className="story-model">
      <MoleculeStage challenge={taskOf(lesson)} name={lessonName(lesson)} built={built} sound={false} landed={landed} named={false} onLand={() => setLanded(true)} />
    </div>
  );
}

export default function Story({ lesson }) {
  const name = lessonName(lesson);
  const list = useRef(null);
  const drawing = useRef(null);
  const [{ step, built }, setScene] = useState({ step: 0, built: null });
  const steps = [
    ["Lies eine Seite.", `Was ${name} ist und wo es vorkommt.`],
    ["Bau das Molekül.", "Atom für Atom, bis nichts mehr fehlt."],
    ["Dreh es in der Hand.", "Aus deiner Zeichnung wird das räumliche Modell."],
  ];

  useEffect(() => {
    let frame = 0;
    // Es gilt der letzte Schritt, dessen Text die Linie erreicht hat, auch nach einem Sprung.
    const read = () => {
      frame = 0;
      const line = window.innerHeight * (window.innerWidth >= 1024 ? 0.55 : 0.72);
      const tops = [...(list.current?.children ?? [])].map((item) => item.querySelector("h3").getBoundingClientRect().top);
      const next = Math.max(0, tops.filter((top) => top <= line).length - 1);
      const flat = next === 2 ? readFlat(drawing.current) : null;
      setScene((scene) => (scene.step === next ? scene : { step: next, built: flat }));
    };
    const onScroll = () => (frame ||= requestAnimationFrame(read));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section aria-labelledby="story-title" className="story mx-auto max-w-page px-5 sm:px-8">
      <h2 id="story-title" className="display [--display:clamp(2rem,5vw,3.5rem)]">So läuft eine Lektion</h2>
      <div className="story-body">
        <div className="story-well" data-step={step}>
          <div className="story-sheet paper" aria-hidden="true">
            <Leaflet title={name} content={lesson.theory} />
          </div>
          <Drawing svg={drawing} />
          {step === 2 && <Model lesson={lesson} built={built} />}
        </div>
        <ol ref={list} className="story-steps">
          {steps.map(([title, text], i) => (
            <li key={title} className={i === step ? "is-now" : i < step ? "is-past" : ""}>
              <h3 className="display [--display:clamp(1.75rem,4.2vw,4rem)]">{title}</h3>
              <p className="mt-2 max-w-[30ch] text-lead text-mute">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
