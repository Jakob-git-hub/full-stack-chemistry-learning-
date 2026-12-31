import { useEffect, useRef, useState } from "react";
import { prettyEquation } from "../../utils/grading/equation";
import { decimal, isAnswered, outcomeOf, outOf, slotOf } from "../../utils/olympiad";
import CutOut from "../kit/CutOut";
import { FormError } from "../kit/Fields";
import Groove from "../kit/Groove";
import Icon from "../kit/Icon";
import Checks from "./Checks";
import Drawing from "./Drawing";
import PartHead from "./PartHead";
import PartStrip, { usePart } from "./PartStrip";
import Sheet from "./Sheet";
import Solution from "./Solution";

const VERDICTS = {
  right: { text: "Richtig", icon: "check", color: "text-ok" },
  half: { text: "Teilweise richtig", icon: "check" },
  wrong: { text: "Nicht richtig", icon: "close", color: "text-bad" },
  empty: { text: "Nicht beantwortet" },
  unreadable: { text: "Nicht lesbar", icon: "close", color: "text-bad" },
  claimed: { text: "Von dir als richtig gewertet", icon: "check", color: "text-ok" },
};

function Verdict({ state }) {
  const { text, icon, color = "" } = VERDICTS[state];
  return (
    <p className={`name mt-5 flex items-center gap-2 ${color}`}>
      {icon && <Icon name={icon} strokeWidth={3} />}
      {text}
    </p>
  );
}

function OwnAnswer({ part, answer }) {
  if (part.type === "structure") return <Drawing {...answer} />;
  const text = part.type === "equation" ? prettyEquation(answer.text) : answer.text;
  return <p className="max-w-prose whitespace-pre-line font-[600] [overflow-wrap:anywhere]">{part.type === "number" ? `${text} ${part.unit ?? ""}` : text}</p>;
}

/** Was schon selbst bewertet war: { points: { [id]: Punkte }, checked: { [id]: [Zeile] } } */
function ownRatings(result) {
  const rated = Object.entries(result).filter(([, part]) => part.kind === "self" && part.points > 0);
  return {
    points: Object.fromEntries(rated.map(([id, { points }]) => [id, points])),
    checked: Object.fromEntries(rated.filter(([, part]) => part.checked).map(([id, { checked }]) => [id, checked])),
  };
}

const without = (object, key) => Object.fromEntries(Object.entries(object).filter(([other]) => other !== key));

/**
 * Nach der Abgabe: oben die Punkte, darunter je Teilaufgabe eigene Antwort, Lösung und Lösungsweg.
 * In der Auswertung einer Klausur fehlt onAgain, und onRated meldet jeden neuen Stand.
 */
export default function Review({ source, problem, attempt, fresh, onAgain, onRated, onBack, backLabel = "Zur Übersicht" }) {
  const { parts } = problem.content;
  const { part, index, last, go, column, heading: partHeading } = usePart(parts);
  const answers = attempt.answers[problem.id] ?? {};
  const solutions = attempt.solutions[problem.id];
  // Nimmt jemand „Meine Antwort stimmt“ später zurück, nennt die Antwort des Servers wieder die automatischen Punkte.
  const [result, setResult] = useState(attempt.result[problem.id]);
  const [mine, setMine] = useState(() => ownRatings(result));
  const [failed, setFailed] = useState(false);
  const heading = useRef(null);
  const queue = useRef(Promise.resolve());
  const turn = useRef(0);

  useEffect(() => {
    if (!fresh) return;
    document.documentElement.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [fresh]);

  const automatic = (id) => (result[id].kind === "auto" ? result[id].points : 0);
  const pointsFor = (id) => mine.points[id] ?? automatic(id);
  const total = parts.reduce((sum, { id }) => sum + pointsFor(id), 0);
  const own = Object.values(mine.points).reduce((sum, points) => sum + points, 0);

  const save = (next) => {
    setMine(next);
    setFailed(false);
    const current = ++turn.current;
    // Nacheinander schicken, damit am Ende der letzte Stand gespeichert ist.
    queue.current = queue.current.then(async () => {
      if (current !== turn.current) return; // Es gibt schon einen neueren
      try {
        const saved = await source.rate(attempt.id, problem.id, next);
        if (current === turn.current) setResult(saved.result[problem.id]);
        onRated?.(saved);
      } catch (err) {
        console.warn("Eigene Punkte konnten nicht gespeichert werden:", err?.message);
        if (current === turn.current) setFailed(true);
      }
    });
  };

  const check = (part, checked) => {
    const sum = checked.reduce((points, i) => points + solutions[part.id].checklist[i].points, 0);
    save({
      points: checked.length ? { ...mine.points, [part.id]: Math.min(part.points, sum) } : without(mine.points, part.id),
      checked: checked.length ? { ...mine.checked, [part.id]: checked } : without(mine.checked, part.id),
    });
  };

  const solution = solutions[part.id];
  const given = answers[part.id];
  const answered = isAnswered(part, given);
  const self = part.type === "self";
  const claimed = !self && mine.points[part.id] !== undefined;
  const { state } = result[part.id];
  const compares = !self && part.type !== "choice" && answered;

  return (
    <>
      <div className="problem-result">
        <div className="min-w-0">
          <h1 className="name text-mute [overflow-wrap:anywhere]">{problem.title}</h1>
          <h2 id="result-title" ref={heading} tabIndex={-1} className="display mt-1 outline-none [--display:clamp(2rem,6vw,3.25rem)] focus-visible:outline-none">
            {outOf(total, problem.points)}
          </h2>
          <Groove value={total / problem.points} minimum={total ? 0.05 : 0} label="Erreichte Punkte" className="mt-5 max-w-md" />
          <p className="mt-3 text-mute">
            {[fresh && attempt.xpEarned > 0 && `+${attempt.xpEarned} XP`, own > 0 && `davon ${decimal(own)} selbst bewertet`].filter(Boolean).join(" · ") || "Vergleiche deine Antworten mit der Lösung."}
          </p>
          {onAgain && (
            <button type="button" className="btn btn-foam mt-6 w-full sm:w-auto" onClick={onAgain}>
              <Icon name="repeat" />
              Noch mal lösen
            </button>
          )}
        </div>
        <CutOut {...slotOf(problem)} state="done" width={360} height={240} maxScale={0.95} depth={7} className="max-md:hidden" />
      </div>

      <div className="problem-grid">
        <Sheet problem={problem} folded />
        <div ref={column} className="problem-column">
          <PartStrip
            index={index}
            onGo={go}
            items={parts.map((item) => ({
              id: item.id,
              state: outcomeOf(item, pointsFor(item.id), isAnswered(item, answers[item.id])),
              says: outOf(pointsFor(item.id), item.points),
            }))}
          />
          <section key={part.id} aria-labelledby="part-title" className="part-body">
            <PartHead part={part} note={outOf(pointsFor(part.id), part.points)} headingRef={partHeading} />
            {!self && <Verdict state={claimed ? "claimed" : state} />}
            {part.type === "choice" ? (
              <div className="mt-4">
                <Solution part={part} solution={solution} chosen={given?.selected} />
              </div>
            ) : (
              (answered || !self) && (
                <div className={`recess mt-4 grid gap-x-8 gap-y-5 rounded-panel p-5 sm:p-6 ${compares ? "sm:grid-cols-2" : ""}`}>
                  {answered && (
                    <div className="min-w-0">
                      <h3 className="label text-mute">{self ? "Deine Notizen" : "Deine Antwort"}</h3>
                      <OwnAnswer part={part} answer={given} />
                    </div>
                  )}
                  {!self && (
                    <div className="min-w-0">
                      <h3 className="label text-mute">Lösung</h3>
                      <Solution part={part} solution={solution} />
                    </div>
                  )}
                </div>
              )
            )}
            <h3 className="name mt-8">Lösungsweg</h3>
            <p className="mt-1.5 max-w-prose whitespace-pre-line">{solution.explanation}</p>
            {self && (
              <>
                <h3 className="name mb-3 mt-8">Was steht in deiner Lösung?</h3>
                <Checks
                  label="Punkteliste"
                  items={solution.checklist.map(({ text, points }, i) => ({ id: i, text, note: `${decimal(points)} P.` }))}
                  value={mine.checked[part.id] ?? []}
                  onChange={(checked) => check(part, checked)}
                />
              </>
            )}
          </section>
          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
            {last ? (
              <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" onClick={onBack}>{backLabel}</button>
            ) : (
              <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" onClick={() => go(index + 1)}>
                Weiter zu {parts[index + 1].id})
                <Icon name="arrow-right" />
              </button>
            )}
            {!self && answered && (claimed || state !== "right") && (
              <button
                type="button"
                className="btn-quiet w-full sm:w-auto"
                onClick={() => save({ ...mine, points: claimed ? without(mine.points, part.id) : { ...mine.points, [part.id]: part.points } })}
              >
                {claimed ? "Doch nicht richtig" : "Meine Antwort stimmt"}
              </button>
            )}
          </div>
        </div>
      </div>
      {failed && (
        <div className="paper fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-sheet py-3 pl-5 pr-3 shadow-dialog">
          <FormError>Deine Punkte konnten nicht gespeichert werden.</FormError>
          <button type="button" className="btn btn-foam" onClick={() => save(mine)}>Erneut versuchen</button>
        </div>
      )}
    </>
  );
}
