import { useCallback, useEffect, useRef, useState } from "react";
import { factsOf, nextProblem, outOf, progressOf, slotOf } from "../../utils/olympiad";
import { dropUnsent, readUnsent } from "../../utils/olympiadAnswers";
import CutOut from "../kit/CutOut";
import { FormError } from "../kit/Fields";
import Groove from "../kit/Groove";
import Icon from "../kit/Icon";
import ExamEntry, { RunningExam } from "./ExamEntry";
import ExamResult from "./ExamResult";
import ExamRun from "./ExamRun";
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

/** Kopf der Übersicht: links, worum es geht, rechts das Fach der nächsten Aufgabe. */
function Hero({ slot, state = "next", children }) {
  return (
    <div className="problem-hero">
      <div className="min-w-0">
        <h1 className={TITLE}>Olympiade</h1>
        <p className="mt-3 max-w-[46ch] text-lead text-mute">
          Übe für die 2. Runde der Chemie-Olympiade: lange Aufgaben mit mehreren Teilen, wie in der Klausur. Punkte und Lösungen siehst du nach der Abgabe.
        </p>
        {children}
      </div>
      {slot && <CutOut {...slot} state={state} width={460} height={340} maxScale={1.25} depth={9} className="problem-hero-slot" />}
    </div>
  );
}

function Guest({ onRegister, onLogin }) {
  return (
    <div className={PAGE}>
      <Hero slot={slotOf({ topics: ["o-aromaten"] })}>
        <p className="mt-8 max-w-[46ch]">Zum Lösen brauchst du einen kostenlosen Account. Darin speichern wir deine Antworten und Punkte.</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" onClick={onRegister}>Account erstellen</button>
          <button type="button" className="btn-quiet w-full sm:w-auto" onClick={onLogin}>Anmelden</button>
        </div>
      </Hero>
    </div>
  );
}

/** Die Aufgabe, mit der es weitergeht. */
function Next({ row: { problem, open, best }, onOpen }) {
  const solved = !open && best !== null;
  return (
    <section aria-labelledby="next-problem" className="mt-9">
      <p className="figures font-[650] text-mute">{open ? "Angefangen" : solved ? `Hier geht noch mehr: ${outOf(best, problem.points)}` : "Als Nächstes"}</p>
      <h2 id="next-problem" className="title mt-1 hyphens-auto [overflow-wrap:anywhere]">{problem.title}</h2>
      <p className="mt-1 text-mute">{factsOf(problem)}</p>
      <button type="button" className="btn btn-lg btn-core mt-6 w-full sm:w-auto" onClick={() => onOpen(problem.id)}>
        {open ? "Weiterlösen" : solved ? "Ergebnis ansehen" : "Aufgabe lösen"}
        <Icon name="arrow-right" />
      </button>
    </section>
  );
}

/** Fach einer Aufgabe. Wer sie abgegeben hat, findet das Modell darin und darunter seine Punkte als Rille. */
function ProblemSlot({ problem, attempts, onOpen }) {
  const { open, best } = progressOf(problem.id, attempts);
  return (
    <li>
      <button type="button" className="slot block w-full rounded-panel text-left" onClick={() => onOpen(problem.id)}>
        <CutOut {...slotOf(problem)} state={best === null ? "later" : "done"} width={250} height={176} maxScale={0.66} depth={5} align="start" className="max-w-[20rem]" />
        <span className="name mt-4 block hyphens-auto leading-6 [overflow-wrap:anywhere] sm:text-lead">{problem.title}</span>
        <span className="mt-1 block text-caption text-mute">{factsOf(problem)}</span>
        <span className={`figures mt-1 block text-caption ${open || best !== null ? "font-[650]" : "text-mute"}`}>{open ? "angefangen" : best === null ? "noch offen" : outOf(best, problem.points)}</span>
      </button>
      {best !== null && <Groove value={best / problem.points} label={`Punkte: ${problem.title}`} className="mt-2.5 max-w-[12rem]" />}
    </li>
  );
}

function ProblemList({ source, onOpen, onExam }) {
  const load = useCallback(async () => {
    const [problems, attempts] = await Promise.all([source.problems(), source.attempts()]);
    return { problems, attempts };
  }, [source]);
  const { data, failed, reload } = useLoaded(load);
  const next = data && nextProblem(data.problems, data.attempts);
  const exam = data?.attempts.find(({ kind, submittedAt }) => kind === "exam" && !submittedAt);
  // Läuft eine Klausur, steht sie vorn und die nächste Aufgabe bei den übrigen.
  const others = next ? data.problems.filter(({ id }) => exam || id !== next.problem.id) : [];
  const solved = data?.problems.filter(({ id }) => progressOf(id, data.attempts).best !== null).length;
  return (
    <div className={PAGE}>
      <Hero slot={next && slotOf(next.problem)} state={next?.best === null || next?.open ? "next" : "done"}>
        {failed && <Failure text="Die Aufgaben konnten nicht geladen werden." onRetry={reload} />}
        {!data && !failed && <p className="late mt-8 text-mute" role="status">Aufgaben werden geladen …</p>}
        {data && !next && <p className="mt-8">Die ersten Aufgaben sind in Arbeit. Schau bald wieder vorbei.</p>}
        {exam && <RunningExam exam={exam} onOpen={onExam} />}
        {next && !exam && <Next row={next} onOpen={onOpen} />}
        {next && !exam && <p className="mt-5 max-w-[46ch] text-caption text-mute">Ab der Hälfte der automatisch bewerteten Punkte gibt es einmalig 50 XP je Aufgabe.</p>}
      </Hero>
      {data?.problems.length > 0 && <ExamEntry source={source} problems={data.problems} attempts={data.attempts} onOpen={onExam} />}
      {others.length > 0 && (
        <section aria-labelledby="more-problems" className="mt-14">
          <div className="flex items-baseline justify-between gap-6">
            <h2 id="more-problems" className="title">{exam ? "Einzelne Aufgaben" : "Weitere Aufgaben"}</h2>
            <p className="figures shrink-0 text-mute">{solved} von {data.problems.length} gelöst</p>
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-9 md:grid-cols-3 md:gap-x-10 lg:grid-cols-4 lg:gap-y-12">
            {others.map((problem) => <ProblemSlot key={problem.id} problem={problem} attempts={data.attempts} onOpen={onOpen} />)}
          </ul>
        </section>
      )}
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

/** Eine laufende Klausur mit allem, was gespeichert ist oder noch in diesem Browser liegt, sonst ihre Auswertung. */
async function loadExam(source, id) {
  const exam = await source.exam(id);
  const unsent = {};
  exam.problemIds.forEach((problemId) => {
    const place = `exam/${problemId}`;
    const draft = readUnsent(source.owner, place);
    if (draft && (exam.submittedAt || draft.attemptId !== id)) dropUnsent(source.owner, place);
    else if (draft) unsent[problemId] = draft.parts;
  });
  if (exam.submittedAt) return { attempt: await source.submit(id) };
  const answers = Object.fromEntries(exam.problemIds.map((problemId) => [problemId, { ...exam.answers[problemId], ...unsent[problemId] }]));
  return { begun: { exam, endsAt: Date.now() + exam.secondsLeft * 1000, answers, unsent } };
}

function ExamPage({ source, id, problemId, sound, lessons, onBack, onExam, onExamProblem, onLesson, onHandedIn, onRunning }) {
  const load = useCallback(() => loadExam(source, id), [source, id]);
  const { data, failed, reload } = useLoaded(load);
  const [handedIn, setHandedIn] = useState(null);
  const attempt = handedIn ?? data?.attempt;
  const running = Boolean(data && !attempt);
  useEffect(() => {
    onRunning?.(running);
    return () => onRunning?.(false);
  }, [running, onRunning]);

  if (running) {
    return (
      <div className={`${PAGE} exam`}>
        <ExamRun
          source={source}
          begun={data.begun}
          sound={sound}
          onLeave={onBack}
          onCancelled={onBack}
          onReload={reload}
          onHandedIn={(done) => {
            data.begun.exam.problemIds.forEach((problem) => dropUnsent(source.owner, `exam/${problem}`));
            setHandedIn(done);
            onHandedIn(done);
          }}
        />
      </div>
    );
  }
  const problem = attempt?.problems.find((item) => item.id === problemId);
  return (
    <div className={PAGE}>
      <button type="button" className="btn-quiet -ml-3" onClick={problem ? () => onExam(id) : onBack}>
        <Icon name="arrow-left" />
        {problem ? "Zur Auswertung" : "Zur Übersicht"}
      </button>
      {failed && <Failure text={failed.status === 404 ? "Diese Klausur gibt es nicht mehr." : "Die Klausur konnte nicht geladen werden."} onRetry={reload} />}
      {!data && !failed && <p className="late mt-8 text-mute" role="status">Klausur wird geladen …</p>}
      {problem && (
        <Review
          key={problem.id}
          source={source}
          problem={problem}
          attempt={{ ...attempt, xpEarned: 0 }}
          fresh
          onRated={({ result, points }) => setHandedIn((last) => ({ ...(last ?? attempt), result, points }))}
          onBack={() => onExam(id)}
          backLabel="Zur Auswertung"
        />
      )}
      {attempt && !problem && <ExamResult attempt={attempt} fresh={Boolean(handedIn)} lessons={lessons} onLesson={onLesson} onProblem={(next) => onExamProblem(id, next)} />}
    </div>
  );
}

/**
 * Olympiade: die Aufgabensammlung und eine Aufgabe daraus (problemId).
 * Mit examId eine Probeklausur, nach der Abgabe auch eine Aufgabe darin.
 * source  olympiadFor(userId), olympiadDemo oder null für Gäste
 */
export default function Olympiad({ source, problemId, examId, sound = false, lessons = [], onOpen, onExam, onExamProblem, onLesson, onRunning, onBack, onHandedIn, onRegister, onLogin }) {
  if (!source) return <Guest onRegister={onRegister} onLogin={onLogin} />;
  if (examId) {
    return (
      <ExamPage
        key={examId}
        source={source}
        id={examId}
        problemId={problemId}
        sound={sound}
        lessons={lessons}
        onBack={onBack}
        onExam={onExam}
        onExamProblem={onExamProblem}
        onLesson={onLesson}
        onHandedIn={onHandedIn}
        onRunning={onRunning}
      />
    );
  }
  if (!problemId) return <ProblemList source={source} onOpen={onOpen} onExam={onExam} />;
  return <ProblemPage key={problemId} source={source} id={problemId} sound={sound} onBack={onBack} onHandedIn={onHandedIn} />;
}
