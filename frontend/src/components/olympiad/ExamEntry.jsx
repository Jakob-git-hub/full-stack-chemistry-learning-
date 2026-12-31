import { useState } from "react";
import { EXAM_MINUTES, EXAM_SIZE, placesFilled } from "../../utils/exam";
import { outOf } from "../../utils/olympiad";
import Dialog from "../kit/Dialog";
import { FormError } from "../kit/Fields";
import Groove from "../kit/Groove";
import Hole from "../kit/Hole";
import Icon from "../kit/Icon";

const day = (value) => new Date(value).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
const clock = (value) => new Date(value).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

/** Die laufende Klausur steht auf der Übersicht ganz vorn. */
export function RunningExam({ exam, onOpen }) {
  const [endsAt] = useState(() => Date.now() + exam.secondsLeft * 1000);
  const over = exam.secondsLeft === 0;
  return (
    <section aria-labelledby="running-exam" className="mt-9">
      <p className="figures font-[650] text-mute">{over ? "Die Zeit ist um" : `Läuft bis ${clock(endsAt)} Uhr`}</p>
      <h2 id="running-exam" className="title mt-1">Deine Probeklausur</h2>
      <button type="button" className="btn btn-lg btn-core mt-6 w-full sm:w-auto" onClick={() => onOpen(exam.id)}>
        {over ? "Klausur auswerten" : "Weiter zur Klausur"}
        <Icon name="arrow-right" />
      </button>
    </section>
  );
}

/** Probeklausur starten. Die acht Löcher zeigen, wie viele Plätze die Sammlung schon füllt. */
export default function ExamEntry({ source, problems, attempts, onOpen }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const filled = placesFilled(problems);
  const missing = EXAM_SIZE - filled;
  const running = attempts.some(({ kind, submittedAt }) => kind === "exam" && !submittedAt);
  const done = attempts.filter(({ kind, submittedAt }) => kind === "exam" && submittedAt);

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const { id } = await source.startExam();
      onOpen(id);
    } catch (err) {
      console.warn("Klausur konnte nicht starten:", err?.message);
      setError(err?.status === 409 ? err.message : "Starten hat nicht geklappt. Versuch es noch einmal.");
      setBusy(false);
    }
  };

  if (running && !done.length) return null;
  return (
    <section aria-labelledby="exam-title" className="exam-entry paper">
      <div className="min-w-0">
        <h2 id="exam-title" className="title">Probeklausur</h2>
        {!running && (
          <>
            <p className="mt-1 text-mute">{EXAM_SIZE} Aufgaben · {EXAM_MINUTES} Minuten</p>
            <p className="mt-4 max-w-[46ch]">Schreib eine ganze Klausur wie in der 2. Runde, mit Uhr, Formelsammlung und Periodensystem.</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-4">
              {missing === 0 ? (
                <button type="button" className="btn btn-foam w-full sm:w-auto" onClick={() => setAsking(true)}>Probeklausur starten</button>
              ) : (
                <>
                  <div className="flex gap-1.5" aria-hidden="true">
                    {Array.from({ length: EXAM_SIZE }, (_, i) => <Hole key={i} ball={i < filled ? "c" : null} className="h-6 w-6" />)}
                  </div>
                  <p className="font-[600]">{missing === 1 ? "Eine Aufgabe fehlt noch." : `${missing} Aufgaben fehlen noch.`}</p>
                </>
              )}
            </div>
          </>
        )}
      </div>
      {done.length > 0 && (
        <div className="min-w-0">
          <h3 className="label text-mute">Deine Klausuren</h3>
          <ul className="mt-1">
            {done.map(({ id, submittedAt, points, maxPoints }) => (
              <li key={id}>
                <button type="button" className="exam-done" onClick={() => onOpen(id)}>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span className="font-[600]">{day(submittedAt)}</span>
                    <span className="figures">{outOf(points, maxPoints)}</span>
                  </span>
                  <Groove value={points / maxPoints} label={`Punkte am ${day(submittedAt)}`} className="mt-2" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog open={asking} onClose={() => !busy && setAsking(false)} labelledBy="start-title">
        <h2 id="start-title" className="title">Bereit für {EXAM_MINUTES} Minuten?</h2>
        <p className="mt-3">Die Uhr läuft ab dem Start ohne Pause, auch wenn du die App schließt. Leg Papier, Stift und Taschenrechner bereit.</p>
        <FormError>{error}</FormError>
        <div className="mt-7 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-quiet" disabled={busy} onClick={() => setAsking(false)}>Später</button>
          <button type="button" data-autofocus className="btn btn-core" disabled={busy} onClick={start}>{busy ? "Wird gestartet …" : "Klausur starten"}</button>
        </div>
      </Dialog>
    </section>
  );
}
