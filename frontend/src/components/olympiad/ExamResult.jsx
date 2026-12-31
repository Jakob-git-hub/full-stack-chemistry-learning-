import { useEffect, useRef } from "react";
import { areasOf, minutesTaken, pointsByKind, problemPoints, topicSlot, weakestTopics } from "../../utils/exam";
import { AREAS, decimal, outOf, slotOf } from "../../utils/olympiad";
import CutOut from "../kit/CutOut";
import Groove from "../kit/Groove";

/** Auswertung einer Probeklausur: Punkte gesamt und je Bereich, schwächste Themen, die acht Aufgaben. */
export default function ExamResult({ attempt, fresh, lessons, onLesson, onProblem }) {
  const heading = useRef(null);
  useEffect(() => {
    if (!fresh) return;
    document.documentElement.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [fresh]);

  const { points, maxPoints, xpEarned } = attempt;
  const { auto, self } = pointsByKind(attempt);
  const weak = weakestTopics(attempt, lessons);
  const open = attempt.problems.some(({ id, content }) => content.parts.some((part) => part.type === "self" && !attempt.result[id]?.[part.id]?.points));

  return (
    <>
      <div className="problem-result exam-result">
        <div className="min-w-0">
          <h1 className="name text-mute">Probeklausur</h1>
          <h2 ref={heading} tabIndex={-1} className="display mt-1 outline-none [--display:clamp(2rem,6vw,3.25rem)] focus-visible:outline-none">{outOf(points, maxPoints)}</h2>
          <Groove value={points / maxPoints} minimum={points ? 0.05 : 0} label="Erreichte Punkte" className="mt-5 max-w-md" />
          <p className="figures mt-3 text-mute">
            {[`${minutesTaken(attempt)} von 180 Minuten`, `${decimal(auto)} automatisch bewertet`, `${decimal(self)} selbst bewertet`, xpEarned > 0 && `+${xpEarned} XP`].filter(Boolean).join(" · ")}
          </p>
          {open && <p className="mt-5 max-w-[46ch]">Manche Teile bewertest du selbst. Öffne dafür unten die Aufgaben und vergleiche mit der Lösung.</p>}
        </div>
        <dl className="recess grid gap-4 rounded-panel p-5 sm:p-6">
          {areasOf(attempt).map(({ area, label, points: reached, max }) => (
            <div key={area}>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="min-w-0">{label}</dt>
                <dd className="figures shrink-0 font-[650]">{decimal(reached)} von {decimal(max)}</dd>
              </div>
              <Groove value={reached / max} label={`Punkte: ${label}`} className="mt-1.5" />
            </div>
          ))}
        </dl>
      </div>

      {weak.length > 0 && (
        <section aria-labelledby="weak-topics" className="mt-12">
          <h2 id="weak-topics" className="title">Hier lohnt sich eine Lektion</h2>
          <ul className="mt-6 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {weak.map(({ topic, title, points: reached, max, lesson }) => (
              <li key={topic}>
                <button type="button" className="slot block w-full rounded-panel text-left" onClick={() => onLesson(lesson)}>
                  <CutOut {...topicSlot(topic)} state="next" width={250} height={150} maxScale={0.66} depth={5} align="start" className="max-w-[18rem]" />
                  <span className="name mt-4 block hyphens-auto leading-6 [overflow-wrap:anywhere] sm:text-lead">{lesson.title}</span>
                  <span className="figures mt-1 block text-caption text-mute">{title} · {outOf(reached, max)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="exam-problems" className="mt-14">
        <h2 id="exam-problems" className="title">Aufgaben und Lösungen</h2>
        <ol className="mt-6 grid grid-cols-2 gap-x-6 gap-y-9 md:grid-cols-3 md:gap-x-10 lg:grid-cols-4 lg:gap-y-12">
          {attempt.problems.map((problem, i) => (
            <li key={problem.id}>
              <button type="button" className="slot block w-full rounded-panel text-left" onClick={() => onProblem(problem.id)}>
                <CutOut {...slotOf(problem)} state="done" width={250} height={176} maxScale={0.66} depth={5} align="start" className="max-w-[20rem]" />
                <span className="name mt-4 block hyphens-auto leading-6 [overflow-wrap:anywhere] sm:text-lead">{i + 1}. {problem.title}</span>
                <span className="mt-1 block text-caption text-mute">{AREAS[problem.area]}</span>
                <span className="figures mt-1 block text-caption font-[650]">{outOf(problemPoints(attempt, problem.id), problem.points)}</span>
              </button>
              <Groove value={problemPoints(attempt, problem.id) / problem.points} label={`Punkte: ${problem.title}`} className="mt-2.5 max-w-[12rem]" />
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
