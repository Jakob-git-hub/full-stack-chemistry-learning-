import { useEffect, useRef, useState } from "react";
import { Stats } from "../Header";
import Groove from "../kit/Groove";
import Icon from "../kit/Icon";

/** Zählt verlorene Herzen, damit jeder Verlust das Rütteln neu auslöst. */
function useLosses(hearts) {
  const last = useRef(hearts);
  const [losses, setLosses] = useState(0);
  useEffect(() => {
    if (hearts < last.current) setLosses((n) => n + 1);
    last.current = hearts;
  }, [hearts]);
  return losses;
}

export default function LessonBar({ value, hearts, onBack, onPause, onLookup }) {
  const losses = useLosses(hearts);
  return (
    <header
      className="mx-auto grid h-[var(--bar)] w-full max-w-page grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 sm:gap-6 sm:px-8 md:grid-cols-[1fr_minmax(0,28rem)_1fr]"
      style={{ viewTransitionName: "lesson-bar" }}
    >
      <button type="button" className="btn-quiet -ml-2.5 justify-self-start" title="Zurück zum Lernpfad" aria-label="Zurück zum Lernpfad" onClick={onBack}>
        <Icon name="close" size={24} />
      </button>
      <Groove value={value} minimum={0.05} label="Fortschritt der Lektion" />
      <div className="flex items-center justify-self-end sm:gap-3">
        <span key={losses} className={`mr-1 ${losses ? "shake" : ""}`}>
          <Stats hearts={hearts} />
        </span>
        {onLookup && (
          <button type="button" className="btn-quiet" title="Nachschlagen" aria-label="Nachschlagen" aria-haspopup="dialog" onClick={onLookup}>
            <Icon name="book" size={22} />
          </button>
        )}
        <button type="button" className="btn-quiet -mr-2.5" title="Pause" aria-label="Pause" onClick={onPause}>
          <Icon name="pause" size={22} />
        </button>
      </div>
    </header>
  );
}
