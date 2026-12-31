import { useEffect, useRef, useState } from "react";
import { isAnswered, isUnreadable, pointsOf } from "../../utils/olympiad";
import { createAnswerSaver } from "../../utils/olympiadAnswers";
import useEvent from "../../utils/useEvent";
import Dialog from "../kit/Dialog";
import { FormError } from "../kit/Fields";
import Icon from "../kit/Icon";
import PartInput from "./PartInput";

const STATUS = {
  saving: "Wird gespeichert …",
  saved: "Gespeichert",
  offline: "Keine Verbindung. Deine Antworten liegen in diesem Browser und werden nachgereicht.",
};

const jumpTo = (id) => {
  const part = document.getElementById(`part-${id}`);
  part?.scrollIntoView({ block: "start" });
  part?.focus({ preventScroll: true });
};

/**
 * Eine Aufgabe lösen. Alle Teilaufgaben sind frei erreichbar, Rückmeldung gibt es erst nach der Abgabe.
 * begun  { attemptId, answers, unsent } aus dem letzten Besuch
 */
export default function Solver({ source, problem, begun, sound, onHandedIn, onReload }) {
  const { intro, parts } = problem.content;
  const [answers, setAnswers] = useState(begun.answers);
  const [status, setStatus] = useState({});
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saver = useRef(null);

  const start = useEvent(() => createAnswerSaver({
    source,
    problemId: problem.id,
    attemptId: begun.attemptId,
    unsent: begun.unsent,
    onStatus: (kind, err) => setStatus({ kind, err }),
  }));
  useEffect(() => {
    const current = start();
    saver.current = current;
    return () => current.close();
  }, [start]);

  const answer = (id, value) => {
    if (busy) return;
    setAnswers((last) => ({ ...last, [id]: value }));
    saver.current.set(id, value);
  };

  const gaps = parts.filter((part) => part.type !== "self" && !isAnswered(part, answers[part.id]));
  const unreadable = parts.filter((part) => isUnreadable(part, answers[part.id]));

  const handIn = async () => {
    setAsking(false);
    setBusy(true);
    setError("");
    try {
      onHandedIn(await source.submit(await saver.current.settle()));
    } catch (err) {
      console.warn("Abgabe hat nicht geklappt:", err?.message);
      setError("Abgeben hat nicht geklappt. Deine Antworten sind noch da.");
      setBusy(false);
    }
  };

  return (
    <>
      <div className="problem-grid">
        <div className="problem-intro">
          <p className="max-w-prose whitespace-pre-line text-lead">{intro}</p>
        </div>
        <div className="min-w-0">
          <nav aria-label="Teilaufgaben" className="problem-nav">
            {parts.map((part) => {
              const done = isAnswered(part, answers[part.id]);
              return (
                <button key={part.id} type="button" className="btn-quiet" aria-label={`Teilaufgabe ${part.id}${done ? ", beantwortet" : ""}`} onClick={() => jumpTo(part.id)}>
                  {part.id})
                  {done && <Icon name="check" size={16} strokeWidth={3} className="-ml-1 text-ok" />}
                </button>
              );
            })}
          </nav>
          <p role="status" className={`min-h-[1.25rem] text-caption ${status.kind === "offline" ? "font-[600]" : "text-mute"}`}>{STATUS[status.kind]}</p>
          {status.kind === "refused" && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <FormError>{status.err?.message}</FormError>
              <button type="button" className="btn-quiet" onClick={onReload}>Neu laden</button>
            </div>
          )}
          {parts.map((part) => (
            <section key={part.id} id={`part-${part.id}`} tabIndex={-1} aria-labelledby={`part-${part.id}-title`} className="problem-part">
              <div className="flex items-baseline justify-between gap-4">
                <h2 id={`part-${part.id}-title`} className="title">{part.id})</h2>
                <p className="figures text-mute">{pointsOf(part.points)}</p>
              </div>
              <p className="mt-2 max-w-prose whitespace-pre-line">{part.prompt}</p>
              <div className="mt-5">
                <PartInput part={part} answer={answers[part.id]} sound={sound} onAnswer={(value) => answer(part.id, value)} />
              </div>
              {part.carry && <p className="mt-4 text-mute">{part.carry}</p>}
            </section>
          ))}
          <div className="problem-part grid justify-items-start gap-4">
            <FormError>{error}</FormError>
            <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" disabled={busy} onClick={() => (gaps.length || unreadable.length ? setAsking(true) : handIn())}>
              {busy ? "Wird abgegeben …" : error ? "Erneut abgeben" : "Abgeben"}
            </button>
            <p className="text-caption text-mute">Danach siehst du Punkte und Lösungen. Ändern kannst du dann nichts mehr, aber die Aufgabe noch mal lösen.</p>
          </div>
        </div>
      </div>

      <Dialog open={asking} onClose={() => setAsking(false)} labelledBy="hand-in-title">
        <h2 id="hand-in-title" className="title">Schon abgeben?</h2>
        {gaps.length > 0 && <p className="mt-3">Noch offen: {gaps.map(({ id }) => `${id})`).join(", ")}</p>}
        {unreadable.length > 0 && <p className="mt-3">Nicht lesbar: {unreadable.map(({ id }) => `${id})`).join(", ")}. Dafür gibt es so keine Punkte.</p>}
        <div className="mt-7 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-quiet" onClick={handIn}>Trotzdem abgeben</button>
          <button type="button" data-autofocus className="btn btn-foam" onClick={() => setAsking(false)}>Weiter lösen</button>
        </div>
      </Dialog>
    </>
  );
}
