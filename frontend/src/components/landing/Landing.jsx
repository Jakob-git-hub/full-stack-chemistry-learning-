import { useRef, useState } from "react";
import { lessonName, taskOf } from "../../utils/labels";
import { klack } from "../../utils/sound";
import Icon from "../kit/Icon";
import MoleculeStage from "../result/MoleculeStage";
import Headline from "./Headline.jsx";
import LooseAtom from "./LooseAtom";
import Story from "./Story";

/* ---------------------------------------------------------------------------
   DREHBUCH (ms ab dem Antippen des losen Atoms)

      0   Der Satzpunkt, ein Wasserstoff, hebt ab und fliegt im Bogen   (Arcs)
    460   rastet am Methan ein, Klacken                                 (Staging)
    460   Vom Modell aus leuchtet der Kern durch jeden Buchstaben       (Overlapping action)
    620   Das fertige Modell hebt ab, dreht sich einmal                 (Solid drawing)
   2030   fällt in sein Fach, Klacken                                   (Slow in, follow through)
   2030   Das Orange läuft zurück zum Modell, der Knopf leuchtet allein (Staging)
   ------------------------------------------------------------------------ */
const LOOSE = 2; // Dieses Wasserstoffatom fehlt dem Modell.

function Hero({ lesson, sound, onStart }) {
  const stage = useRef(null);
  const fly = useRef(null);
  const [plugged, setPlugged] = useState(false);
  const [landed, setLanded] = useState(false);
  return (
    <section aria-labelledby="landing-title" className="hero mx-auto max-w-page px-5 sm:px-8">
      <h1 id="landing-title" className="sr-only">Chemie zum Zusammenstecken.</h1>
      <div className="hero-type">
        <Headline lit={plugged && !landed} />
        {!plugged && (
          <LooseAtom
            flyRef={fly}
            findHome={() => stage.current?.querySelector(`[data-atom="${LOOSE}"]`)?.getBoundingClientRect()}
            onSnap={() => {
              if (sound) klack();
              setPlugged(true);
            }}
          />
        )}
      </div>
      {/* Auch das leere Fach lässt sich antippen; für Tastatur und Vorleser gibt es das Atom. */}
      <div ref={stage} className={`hero-stage ${plugged ? "" : "cursor-pointer"}`} onClick={() => fly.current?.()}>
        <MoleculeStage
          challenge={taskOf(lesson)}
          name={lessonName(lesson)}
          sound={sound}
          missing={plugged ? null : LOOSE}
          landed={landed}
          named={false}
          onLand={() => setLanded(true)}
        />
        <p className="hero-hint">
          {plugged ? "" : "Hier fehlt ein Wasserstoff. Steck ihn an."}
        </p>
      </div>
      <div className="hero-text">
        <p className="hero-lead">Lerne organische Chemie, indem du Moleküle selbst baust.</p>
        <button type="button" className="btn btn-core btn-show" onClick={() => onStart(stage.current)}>
          Erstes Molekül bauen
          <Icon name="arrow-right" size="1em" />
        </button>
      </div>
    </section>
  );
}

/** Startseite für alle, die noch nichts gelernt haben. Darunter beginnt der echte Lernpfad. */
export default function Landing({ first, example, sound = true, onStart }) {
  return (
    <div className="show show-ground">
      <Hero lesson={first} sound={sound} onStart={onStart} />
      <Story lesson={example} />
    </div>
  );
}
