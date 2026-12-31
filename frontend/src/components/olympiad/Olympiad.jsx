import { useCallback, useEffect, useRef, useState } from "react";
import { factsOf, outOf, progressOf } from "../../utils/olympiad";
import { dropUnsent, readUnsent } from "../../utils/olympiadAnswers";
import { FormError } from "../kit/Fields";
import Icon from "../kit/Icon";
import Review from "./Review";
import Solver from "./Solver";

const PAGE = "mx-auto max-w-page px-5 pb-20 pt-2 sm:px-8";
const TITLE = "display hyphens-auto [--display:clamp(2rem,6vw,3rem)]";

/** Lädt beim ersten Zeigen und auf Wunsch noch einmal. Antworten auf überholte Anfragen zählen nicht. */
function useLoaded(load) {
  const [state, setState] = useState({ data: null, failed: null });
  const turn = useRef(0);
  const reload = useCallback(async () => {
    const current = ++turn.current;
    setState({ data: null, failed: null });
    try {
      const data = await load();
      if (current === turn.current) setState({ data, failed: null });
    } catch (err) {
      console.warn("Olympiade-Daten konnten nicht geladen werden:", err?.message);
      if (current === turn.current) setState({ data: null, failed: err });
    }
  }, [load]);
  useEffect(() => {
    const timer = setTimeout(reload, 0);
    return () => {
      clearTimeout(timer);
      turn.current += 1;
    };
  }, [reload]);
  return { ...state, reload };
}

function Failure({ text, onRetry }) {
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
      <FormError>{text}</FormError>
      <button type="button" className="btn btn-foam" onClick={onRetry}>
        <Icon name="repeat" />
        Erneut laden
      </button>
    </div>
  );
}

function Intro({ children }) {
  return (
    <header className="pt-4 md:pt-8">
      <h1 className={TITLE}>Olympiade</h1>
      <p className="mt-2 max-w-[56ch] text-lead text-mute">
        Übe für die 2. Runde der Chemie-Olympiade: lange Aufgaben mit mehreren Teilen, wie in der Klausur. Punkte und Lösungen siehst du nach der Abgabe.
      </p>
      {children}
    </header>
  );
}

function Guest({ onRegister, onLogin }) {
  return (
    <div className={PAGE}>
      <Intro>
        <p className="mt-4 max-w-[56ch]">Zum Lösen brauchst du einen kostenlosen Account. Darin speichern wir deine Antworten und Punkte.</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" onClick={onRegister}>Account erstellen</button>
          <button type="button" className="btn-quiet w-full sm:w-auto" onClick={onLogin}>Anmelden</button>
        </div>
      </Intro>
    </div>
  );
}

function statusOf(problem, attempts) {
  const { open, best } = progressOf(problem.id, attempts);
  if (open) return "angefangen";
  return best === null ? "noch offen" : outOf(best, problem.points);
}

function ProblemList({ source, onOpen }) {
  const load = useCallback(async () => {
    const [problems, attempts] = await Promise.all([source.problems(), source.attempts()]);
    return { problems, attempts };
  }, [source]);
  const { data, failed, reload } = useLoaded(load);
  return (
    <div className={PAGE}>
      <Intro />
      <section aria-labelledby="practice-title" className="mt-10 max-w-3xl">
        <h2 id="practice-title" className="title">Einzeln üben</h2>
        <p className="mt-1 text-mute">Ab der Hälfte der automatisch bewerteten Punkte gibt es einmalig 50 XP je Aufgabe.</p>
        {failed && <Failure text="Die Aufgaben konnten nicht geladen werden." onRetry={reload} />}
        {!data && !failed && <p className="late mt-8 text-mute" role="status">Aufgaben werden geladen …</p>}
        {data?.problems.length === 0 && <p className="mt-8">Die ersten Aufgaben sind in Arbeit. Schau bald wieder vorbei.</p>}
        {data?.problems.length > 0 && (
          <ul className="mt-6 border-b border-ink/10">
            {data.problems.map((problem) => (
              <li key={problem.id} className="border-t border-ink/10">
                <button type="button" className="problem-row" onClick={() => onOpen(problem.id)}>
                  <span className="min-w-0 grow">
                    <span className="name block text-lead [overflow-wrap:anywhere]">{problem.title}</span>
                    <span className="block text-caption text-mute">{factsOf(problem)}</span>
                    <span className="figures mt-1 block font-[650]">{statusOf(problem, data.attempts)}</span>
                  </span>
                  <Icon name="arrow-right" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Wo man bei einer Aufgabe steht: mittendrin, abgegeben oder ganz am Anfang. */
async function loadProblem(source, id) {
  const [problem, attempts] = await Promise.all([source.problem(id), source.attempts()]);
  const { open, last } = progressOf(id, attempts);
  const draft = readUnsent(source.owner, id);
  // Liegen gebliebene Antworten gehören zum offenen Versuch oder zu einem, der noch gar nicht begonnen hat.
  const usable = draft && (draft.attemptId === null || draft.attemptId === open?.id);
  if (draft && !usable) dropUnsent(source.owner, id);
  const unsent = usable ? draft.parts : {};
  if (open) {
    const attempt = await source.start(id);
    return { problem, begun: { attemptId: attempt.id, answers: { ...attempt.answers[id], ...unsent }, unsent } };
  }
  if (usable) return { problem, begun: { attemptId: null, answers: unsent, unsent } };
  if (last) return { problem, attempt: await source.submit(last.id) };
  return { problem, begun: { attemptId: null, answers: {}, unsent: {} } };
}

function ProblemPage({ source, id, sound, onBack, onHandedIn }) {
  const load = useCallback(() => loadProblem(source, id), [source, id]);
  const { data, failed, reload } = useLoaded(load);
  const [later, setLater] = useState(null); // was nach dem Laden kam: abgegeben oder noch mal begonnen
  const { problem } = data ?? {};
  const now = later ?? data;
  return (
    <div className={PAGE}>
      <button type="button" className="btn-quiet -ml-3" onClick={onBack}>
        <Icon name="arrow-left" />
        Alle Aufgaben
      </button>
      {failed && <Failure text={failed.status === 404 ? "Diese Aufgabe gibt es nicht mehr." : "Die Aufgabe konnte nicht geladen werden."} onRetry={reload} />}
      {!data && !failed && <p className="late mt-8 text-mute" role="status">Aufgabe wird geladen …</p>}
      {data && (
        <>
          <header className="mb-8 mt-2">
            <h1 className="display hyphens-auto [--display:clamp(1.75rem,5vw,2.5rem)]">{problem.title}</h1>
            <p className="mt-2 text-mute">{factsOf(problem)}</p>
          </header>
          {now.attempt ? (
            <Review
              key={now.attempt.id}
              source={source}
              problem={problem}
              attempt={now.attempt}
              fresh={Boolean(later)}
              onBack={onBack}
              onAgain={() => {
                setLater({ begun: { attemptId: null, answers: {}, unsent: {} } });
                document.documentElement.scrollTop = 0;
              }}
            />
          ) : (
            <Solver
              source={source}
              problem={problem}
              begun={now.begun}
              sound={sound}
              onReload={() => {
                setLater(null);
                reload();
              }}
              onHandedIn={(attempt) => {
                setLater({ attempt });
                onHandedIn(attempt);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

/**
 * Olympiade: die Aufgabensammlung und eine Aufgabe daraus (problemId).
 * source  olympiadFor(userId), olympiadDemo oder null für Gäste
 */
export default function Olympiad({ source, problemId, sound = false, onOpen, onBack, onHandedIn, onRegister, onLogin }) {
  if (!source) return <Guest onRegister={onRegister} onLogin={onLogin} />;
  if (!problemId) return <ProblemList source={source} onOpen={onOpen} />;
  return <ProblemPage key={problemId} source={source} id={problemId} sound={sound} onBack={onBack} onHandedIn={onHandedIn} />;
}
