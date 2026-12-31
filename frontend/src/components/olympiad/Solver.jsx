import { useEffect, useRef, useState } from "react";
import { isAnswered, isUnreadable } from "../../utils/olympiad";
import { createAnswerSaver } from "../../utils/olympiadAnswers";
import useEvent from "../../utils/useEvent";
import Dialog from "../kit/Dialog";
import { FormError } from "../kit/Fields";
import Icon from "../kit/Icon";
import { usePart } from "./PartStrip";
import Worksheet from "./Worksheet";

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
  const nav = usePart(parts);
  const { index, last, go } = nav;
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
      <Worksheet problem={problem} nav={nav} answers={answers} sound={sound} onAnswer={answer}>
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
      </Worksheet>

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
