import { useEffect, useRef, useState } from "react";
import { isAnswered, isUnreadable, pointsOf } from "../../utils/olympiad";
import { createAnswerSaver } from "../../utils/olympiadAnswers";
import useEvent from "../../utils/useEvent";
import Dialog from "../kit/Dialog";
import { FormError } from "../kit/Fields";
import Icon from "../kit/Icon";
import PartHead from "./PartHead";
import PartInput from "./PartInput";
import PartStrip, { usePart } from "./PartStrip";
import Sheet from "./Sheet";

const STATUS = {
  saving: "Wird gespeichert …",
  saved: "Gespeichert",
  offline: "Keine Verbindung. Deine Antworten liegen in diesem Browser und werden nachgereicht.",
};

/**
 * Eine Aufgabe lösen. Links das Blatt mit den Angaben, rechts eine Teilaufgabe nach der
 * anderen. Über die Leiste ist jede erreichbar, Rückmeldung gibt es erst nach der Abgabe.
 * begun  { attemptId, answers, unsent } aus dem letzten Besuch
 */
export default function Solver({ source, problem, begun, sound, onHandedIn, onReload }) {
  const { parts } = problem.content;
  const { part, index, last, go, column, heading } = usePart(parts);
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

  // Aus der Rückfrage geht es dorthin, wo noch etwas fehlt.
  const keepSolving = () => {
    setAsking(false);
    const missing = gaps[0] ?? unreadable[0];
    if (missing) go(parts.indexOf(missing));
  };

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
        <Sheet problem={problem} titled />
        <div ref={column} className="problem-column">
          <PartStrip
            index={index}
            onGo={go}
            items={parts.map((item) => {
              const done = isAnswered(item, answers[item.id]);
              return { id: item.id, state: done ? "filled" : "open", says: done ? "beantwortet" : "offen" };
            })}
          />
          <section key={part.id} aria-labelledby="part-title" className="part-body">
            <PartHead part={part} note={pointsOf(part.points)} headingRef={heading} />
            <div className="mt-6">
              <PartInput part={part} answer={answers[part.id]} sound={sound} onAnswer={(value) => answer(part.id, value)} />
            </div>
            {part.carry && <p className="mt-4 text-mute">{part.carry}</p>}
          </section>
          <div className="mt-8 grid gap-4">
            <FormError>{error}</FormError>
            {status.kind === "refused" && (
              <div className="flex flex-wrap items-center gap-3">
                <FormError>{status.err?.message}</FormError>
                <button type="button" className="btn btn-foam" onClick={onReload}>Neu laden</button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {last ? (
                <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" disabled={busy} onClick={() => (gaps.length || unreadable.length ? setAsking(true) : handIn())}>
                  {busy ? "Wird abgegeben …" : error ? "Erneut abgeben" : "Aufgabe abgeben"}
                </button>
              ) : (
                <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" onClick={() => go(index + 1)}>
                  Weiter zu {parts[index + 1].id})
                  <Icon name="arrow-right" />
                </button>
              )}
              <p role="status" className={`min-h-[1.25rem] min-w-0 flex-1 basis-56 text-caption ${status.kind === "offline" ? "font-[600]" : "text-mute"}`}>{STATUS[status.kind]}</p>
            </div>
            {last && <p className="max-w-prose text-caption text-mute">Nach der Abgabe siehst du Punkte und Lösungen. Ändern kannst du dann nichts mehr, aber die Aufgabe noch mal lösen.</p>}
          </div>
        </div>
      </div>

      <Dialog open={asking} onClose={() => setAsking(false)} labelledBy="hand-in-title">
        <h2 id="hand-in-title" className="title">Schon abgeben?</h2>
        {gaps.length > 0 && <p className="mt-3">Noch offen: {gaps.map(({ id }) => `${id})`).join(", ")}</p>}
        {unreadable.length > 0 && <p className="mt-3">Nicht lesbar: {unreadable.map(({ id }) => `${id})`).join(", ")}. Dafür gibt es so keine Punkte.</p>}
        <div className="mt-7 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-quiet" onClick={handIn}>Trotzdem abgeben</button>
          <button type="button" data-autofocus className="btn btn-foam" onClick={keepSolving}>Weiter lösen</button>
        </div>
      </Dialog>
    </>
  );
}
