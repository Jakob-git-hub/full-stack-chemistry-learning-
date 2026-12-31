import { useEffect, useMemo, useRef, useState } from "react";
import { timeLeft } from "../../utils/exam";
import { isAnswered, isUnreadable } from "../../utils/olympiad";
import { createAnswerSaver, isRefusal } from "../../utils/olympiadAnswers";
import useEvent from "../../utils/useEvent";
import Dialog from "../kit/Dialog";
import { FormError } from "../kit/Fields";
import Icon from "../kit/Icon";
import Tabs from "../kit/Tabs";
import PeriodicTable from "../reference/PeriodicTable";
import Formulas from "./Formulas";
import { Keys, usePart } from "./PartStrip";
import Worksheet from "./Worksheet";

const RETRY_AFTER = 15000;
const WARN_AT = [30, 10, 5, 1]; // Minuten vor Schluss
const TOOLS = [
  { id: "formulas", label: "Formeln" },
  { id: "elements", label: <><span className="min-[360px]:hidden">PSE</span><span className="max-[359px]:hidden">Periodensystem</span></> },
];
const STATUS = {
  offline: "Keine Verbindung. Deine Antworten liegen in diesem Browser und werden nachgereicht.",
  saving: "Wird gespeichert …",
  saved: "Gespeichert",
};

/** Was in einer Aufgabe noch fehlt. Selbst bewertete Teile löst man auf Papier. */
const gapsIn = ({ content }, answers) => content.parts.filter((part) => part.type !== "self" && !isAnswered(part, answers[part.id]));
const letters = (parts) => parts.map(({ id }) => `${id})`).join(", ");

function Clock({ deadline, onExpire }) {
  const [now, setNow] = useState(Date.now);
  const expire = useEvent(onExpire);
  const left = deadline - now;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const over = left <= 0;
  useEffect(() => {
    if (over) expire();
  }, [over, expire]);
  const warning = WARN_AT.filter((minutes) => left <= minutes * 60000).at(-1);
  return (
    <>
      <p role="timer" className="figures whitespace-nowrap font-[700] sm:text-lead">
        <span className="sr-only">Noch </span>
        {timeLeft(left)}
      </p>
      <p role="status" className="sr-only">{warning && !over ? `Noch ${warning} ${warning === 1 ? "Minute" : "Minuten"}` : ""}</p>
    </>
  );
}

function ExamProblem({ problem, answers, sound, arrive, onAnswer, children }) {
  const { parts } = problem.content;
  const [start] = useState(() => Math.max(0, parts.findIndex((part) => !isAnswered(part, answers[part.id]))));
  const nav = usePart(parts, start);
  const heading = useRef(null);
  useEffect(() => {
    if (!arrive) return;
    document.documentElement.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [arrive]);
  return (
    <Worksheet problem={problem} nav={nav} answers={answers} sound={sound} headingRef={heading} onAnswer={onAnswer}>
      {children(nav)}
    </Worksheet>
  );
}

/**
 * Eine laufende Probeklausur. Es gilt die Uhr des Servers: Ist hier die Zeit um, fragt
 * die App dort nach und gibt dann ab, was gespeichert ist.
 * begun  { exam, endsAt, answers, unsent } je Aufgabe
 */
export default function ExamRun({ source, begun, sound, onHandedIn, onLeave, onCancelled, onReload }) {
  const { exam } = begun;
  const { problems } = exam;
  const [answers, setAnswers] = useState(begun.answers);
  const [current, setCurrent] = useState(() => Math.max(0, problems.findIndex((problem) => gapsIn(problem, begun.answers[problem.id]).length)));
  const [moved, setMoved] = useState(false);
  const [deadline, setDeadline] = useState(begun.endsAt);
  const [status, setStatus] = useState({});
  const [dialog, setDialog] = useState(null); // tools | leave | cancel | hand-in
  const [tool, setTool] = useState("formulas");
  const [element, setElement] = useState(6);
  const [phase, setPhase] = useState("writing"); // writing | handing-in | time-up
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0); // neue Versuche, nach dem Ende abzugeben
  const savers = useRef(new Map());
  const alive = useRef(true);
  const retry = useRef(0);

  const open = useEvent(() => new Map(problems.map(({ id }) => [id, createAnswerSaver({
    source,
    problemId: id,
    place: `exam/${id}`,
    attemptId: exam.id,
    unsent: begun.unsent[id],
    onStatus: (kind, err) => setStatus((last) => ({ ...last, [id]: { kind, err } })),
  })])));
  useEffect(() => {
    const mine = open();
    savers.current = mine;
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(retry.current);
      mine.forEach((saver) => saver.close());
    };
  }, [open]);

  const problem = problems[current];
  const change = (part, value) => {
    if (phase !== "writing") return;
    setAnswers((last) => ({ ...last, [problem.id]: { ...last[problem.id], [part]: value } }));
    savers.current.get(problem.id).set(part, value);
  };
  const goTo = (index) => {
    setDialog(null);
    setMoved(true);
    setCurrent(index);
  };

  /** Sichert alles und gibt ab. Nach dem Ende zählt nicht mehr, was der Server ablehnt. */
  const handIn = async (late) => {
    const settled = await Promise.allSettled([...savers.current.values()].map((saver) => saver.settle()));
    const failed = settled.find(({ status: outcome, reason }) => outcome === "rejected" && !(late && isRefusal(reason)));
    if (failed) throw failed.reason;
    return source.submit(exam.id);
  };

  const finish = async () => {
    setDialog(null);
    setPhase("handing-in");
    setError("");
    try {
      onHandedIn(await handIn(false));
    } catch (err) {
      console.warn("Abgabe hat nicht geklappt:", err?.message);
      if (!alive.current) return;
      setError("Abgeben hat nicht geklappt. Deine Antworten sind noch da.");
      setPhase("writing");
    }
  };

  const expire = useEvent(async () => {
    clearTimeout(retry.current);
    setDialog(null);
    setPhase("time-up");
    setError("");
    try {
      const { secondsLeft = 0 } = await source.exam(exam.id);
      if (!alive.current) return;
      if (secondsLeft > 1) {
        // Die Uhr dieses Geräts wurde verstellt oder geht vor.
        setDeadline(Date.now() + secondsLeft * 1000);
        setPhase("writing");
        return;
      }
      onHandedIn(await handIn(true));
    } catch (err) {
      console.warn("Abgabe nach dem Ende hat nicht geklappt:", err?.message);
      if (!alive.current) return;
      if (err?.status === 404) return onReload();
      setError("Abgeben hat noch nicht geklappt. Wir versuchen es weiter, sobald du wieder Verbindung hast.");
      retry.current = setTimeout(() => setTries((n) => n + 1), RETRY_AFTER);
    }
  });

  useEffect(() => {
    if (tries) expire();
  }, [tries, expire]);

  const cancel = async () => {
    setError("");
    try {
      await source.cancelExam(exam.id);
      onCancelled();
    } catch (err) {
      console.warn("Abbrechen hat nicht geklappt:", err?.message);
      setError("Abbrechen hat nicht geklappt. Versuch es noch einmal.");
    }
  };

  const missing = useMemo(
    () => problems.map((item, i) => ({ item, i, gaps: gapsIn(item, answers[item.id]), unreadable: item.content.parts.filter((part) => isUnreadable(part, answers[item.id][part.id])) })),
    [problems, answers]
  );
  const incomplete = missing.filter(({ gaps, unreadable }) => gaps.length || unreadable.length);
  const states = Object.values(status);
  const refused = states.find(({ kind }) => kind === "refused");
  const saving = ["offline", "saving", "saved"].find((kind) => states.some((state) => state.kind === kind));

  if (phase === "time-up") {
    return (
      <div className="exam-over">
        <h1 className="display [--display:clamp(2rem,6vw,3rem)]">Die Zeit ist um</h1>
        <p role="status" className="mt-3 text-lead text-mute">{error || "Deine Klausur wird abgegeben …"}</p>
        {error && <button type="button" className="btn btn-lg btn-core mt-7" onClick={expire}>Jetzt abgeben</button>}
      </div>
    );
  }

  return (
    <>
      <div className="exam-bar">
        <button type="button" className="btn-quiet exam-leave" onClick={() => setDialog("leave")}>
          <Icon name="arrow-left" />
          <span className="max-sm:sr-only">Verlassen</span>
        </button>
        <Clock deadline={deadline} onExpire={expire} />
        <button type="button" className="btn btn-foam exam-tools" aria-haspopup="dialog" onClick={() => setDialog("tools")}>
          <Icon name="book" />
          <span>Formeln<span className="max-lg:hidden"> und Periodensystem</span></span>
        </button>
      </div>
      <div className="exam-problems">
        <Keys
          label="Aufgaben"
          each="Aufgabe"
          index={current}
          onGo={goTo}
          items={missing.map(({ item, i, gaps }) => {
            const total = item.content.parts.filter(({ type }) => type !== "self").length;
            return { id: i + 1, state: gaps.length ? "open" : "filled", says: gaps.length ? `${total - gaps.length} von ${total} Teilen beantwortet` : "beantwortet" };
          })}
        />
      </div>

      <ExamProblem key={problem.id} problem={problem} answers={answers[problem.id]} sound={sound} arrive={moved} onAnswer={change}>
        {({ index, last, go }) => (
          <div className="mt-8 grid gap-4">
            <FormError>{!dialog && error}</FormError>
            {refused && (
              <div className="flex flex-wrap items-center gap-3">
                <FormError>{refused.err?.message}</FormError>
                <button type="button" className="btn btn-foam" onClick={onReload}>Neu laden</button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              {last && current === problems.length - 1 ? null : (
                <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" onClick={() => (last ? goTo(current + 1) : go(index + 1))}>
                  {last ? `Zu Aufgabe ${current + 2}` : `Weiter zu ${problem.content.parts[index + 1].id})`}
                  <Icon name="arrow-right" />
                </button>
              )}
              <button
                type="button"
                className={last && current === problems.length - 1 ? "btn btn-lg btn-core w-full sm:w-auto" : "btn-quiet w-full sm:w-auto"}
                disabled={phase !== "writing"}
                onClick={() => setDialog("hand-in")}
              >
                {phase === "writing" ? "Klausur abgeben" : "Wird abgegeben …"}
              </button>
            </div>
            <p role="status" className={`min-h-[1.25rem] text-caption ${saving === "offline" ? "font-[600]" : "text-mute"}`}>{STATUS[saving]}</p>
          </div>
        )}
      </ExamProblem>

      <Dialog open={dialog === "tools"} onClose={() => setDialog(null)} label="Formeln und Periodensystem" className="exam-dialog">
        <div className="exam-dialog-head">
          <Tabs tabs={TOOLS} value={tool} onChange={setTool} label="Hilfsmittel" panelId="exam-tools" />
          <button type="button" className="btn-quiet -mr-2" aria-label="Schließen" onClick={() => setDialog(null)}>
            <Icon name="close" />
          </button>
        </div>
        <div key={tool} role="tabpanel" id="exam-tools" aria-labelledby={`exam-tools-${tool}`} tabIndex={0} className="exam-dialog-body reference">
          {tool === "formulas" ? <Formulas /> : <PeriodicTable selected={element} onSelect={setElement} />}
        </div>
      </Dialog>

      <Dialog open={dialog === "leave"} onClose={() => setDialog(null)} labelledBy="leave-title">
        <h2 id="leave-title" className="title">Klausur verlassen?</h2>
        <p className="mt-3">Die Uhr läuft weiter. Du kannst zurückkommen, solange noch Zeit ist. Danach zählt, was gespeichert ist.</p>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <button type="button" className="btn-quiet -ml-3 mr-auto" onClick={() => setDialog("cancel")}>Klausur abbrechen</button>
          <button type="button" className="btn-quiet" onClick={onLeave}>Verlassen</button>
          <button type="button" data-autofocus className="btn btn-foam" onClick={() => setDialog(null)}>Weiterschreiben</button>
        </div>
      </Dialog>

      <Dialog open={dialog === "cancel"} onClose={() => setDialog(null)} labelledBy="cancel-title">
        <h2 id="cancel-title" className="title">Klausur wirklich abbrechen?</h2>
        <p className="mt-3">Deine Antworten werden gelöscht, und es gibt keine Auswertung. Das lässt sich nicht zurücknehmen.</p>
        <FormError>{error}</FormError>
        <div className="mt-7 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-quiet text-bad" onClick={cancel}>Antworten löschen</button>
          <button type="button" data-autofocus className="btn btn-foam" onClick={() => setDialog(null)}>Weiterschreiben</button>
        </div>
      </Dialog>

      <Dialog open={dialog === "hand-in"} onClose={() => setDialog(null)} labelledBy="hand-in-title">
        <h2 id="hand-in-title" className="title">Klausur abgeben?</h2>
        {incomplete.length > 0 ? (
          <ul className="mt-3 grid gap-1">
            {incomplete.map(({ item, i, gaps, unreadable }) => (
              <li key={item.id}>
                <button type="button" className="btn-quiet -mx-3 whitespace-normal text-left" onClick={() => goTo(i)}>
                  <span>
                    <span className="font-[650]">Aufgabe {i + 1}:</span>{" "}
                    {[gaps.length > 0 && `offen ${letters(gaps)}`, unreadable.length > 0 && `nicht lesbar ${letters(unreadable)}`].filter(Boolean).join(", ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">Alles ist beantwortet. Nach der Abgabe kannst du nichts mehr ändern.</p>
        )}
        <div className="mt-7 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-quiet" onClick={() => setDialog(null)}>Weiterschreiben</button>
          <button type="button" data-autofocus className="btn btn-foam" onClick={finish}>{incomplete.length ? "Trotzdem abgeben" : "Klausur abgeben"}</button>
        </div>
      </Dialog>
    </>
  );
}
