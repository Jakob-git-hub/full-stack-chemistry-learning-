import { useEffect, useRef, useState } from "react";
import { prettyEquation } from "../../utils/grading/equation";
import { decimal, isAnswered, outOf } from "../../utils/olympiad";
import { FormError } from "../kit/Fields";
import Icon from "../kit/Icon";
import Checks from "./Checks";
import Drawing from "./Drawing";
import Solution from "./Solution";

const VERDICTS = { right: "Richtig", half: "Teilweise richtig", wrong: "Nicht richtig", empty: "Nicht beantwortet", unreadable: "Nicht lesbar" };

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

/** Nach der Abgabe: Punkte, eigene Antwort, Lösung und Lösungsweg je Teilaufgabe. */
export default function Review({ source, problem, attempt, fresh, onAgain, onBack }) {
  const { intro, parts } = problem.content;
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

  return (
    <>
      <section aria-labelledby="result-title" className="paper rounded-panel px-6 py-7 sm:px-10 sm:py-9">
        <h2 id="result-title" ref={heading} tabIndex={-1} className="display outline-none [--display:clamp(1.75rem,5vw,2.5rem)] focus-visible:outline-none">
          {outOf(total, problem.points)}
        </h2>
        <p className="mt-2 text-lead text-mute">
          {[own > 0 && `davon ${decimal(own)} selbst bewertet`, fresh && attempt.xpEarned > 0 && `+${attempt.xpEarned} XP`].filter(Boolean).join(" · ") || "Vergleiche deine Antworten mit der Lösung."}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" className="btn btn-core w-full sm:w-auto" onClick={onBack}>Zur Übersicht</button>
          <button type="button" className="btn btn-foam w-full sm:w-auto" onClick={onAgain}>
            <Icon name="repeat" />
            Noch mal lösen
          </button>
        </div>
      </section>

      <details className="disclosure mt-8 max-w-prose">
        <summary className="flex min-h-[44px] items-center gap-2 font-[650]">Aufgabentext <Icon name="chevron" /></summary>
        <p className="mt-2 whitespace-pre-line">{intro}</p>
      </details>

      {parts.map((part) => {
        const solution = solutions[part.id];
        const { state } = result[part.id];
        const claimed = part.type !== "self" && mine.points[part.id] !== undefined;
        const answered = isAnswered(part, answers[part.id]);
        return (
          <section key={part.id} aria-labelledby={`part-${part.id}-title`} className="problem-part max-w-3xl">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id={`part-${part.id}-title`} className="title">{part.id})</h2>
              <p className="figures text-mute">{outOf(pointsFor(part.id), part.points)}</p>
            </div>
            <p className="mt-2 max-w-prose whitespace-pre-line">{part.prompt}</p>
            {part.type !== "self" && (
              <p className={`mt-4 flex items-center gap-2 font-[700] ${claimed || state === "right" ? "text-ok" : state === "wrong" || state === "unreadable" ? "text-bad" : ""}`}>
                {claimed ? "Von dir als richtig gewertet" : VERDICTS[state]}
              </p>
            )}
            {answered && part.type !== "choice" && (
              <>
                <h3 className="label mt-5">{part.type === "self" ? "Deine Notizen" : "Deine Antwort"}</h3>
                <OwnAnswer part={part} answer={answers[part.id]} />
              </>
            )}
            {part.type !== "self" && (
              <>
                <h3 className="label mt-5">Lösung</h3>
                <Solution part={part} solution={solution} chosen={answers[part.id]?.selected} />
              </>
            )}
            <h3 className="label mt-5">Lösungsweg</h3>
            <p className="max-w-prose whitespace-pre-line">{solution.explanation}</p>
            {part.type === "self" && (
              <div className="mt-5">
                <p className="mb-3 font-[650]">Hake ab, was in deiner Lösung steht:</p>
                <Checks
                  label="Punkteliste"
                  items={solution.checklist.map(({ text, points }, i) => ({ id: i, text, note: `${decimal(points)} P.` }))}
                  value={mine.checked[part.id] ?? []}
                  onChange={(checked) => check(part, checked)}
                />
              </div>
            )}
            {part.type !== "self" && answered && (claimed || state !== "right") && (
              <button
                type="button"
                className="btn btn-foam mt-5"
                onClick={() => save({ ...mine, points: claimed ? without(mine.points, part.id) : { ...mine.points, [part.id]: part.points } })}
              >
                {claimed ? "Doch nicht richtig" : "Meine Antwort stimmt"}
              </button>
            )}
          </section>
        );
      })}
      {failed && (
        <div className="paper fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-sheet py-3 pl-5 pr-3 shadow-dialog">
          <FormError>Deine Punkte konnten nicht gespeichert werden.</FormError>
          <button type="button" className="btn btn-foam" onClick={() => save(mine)}>Erneut versuchen</button>
        </div>
      )}
    </>
  );
}
