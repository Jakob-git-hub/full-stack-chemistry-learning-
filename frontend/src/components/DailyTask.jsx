import { useEffect, useRef, useState } from "react";
import { DAILY_XP, solutionOf } from "../utils/daily";
import Choices from "./lesson/Choices";

/**
 * Die Frage des Tages auf dem Lernpfad: ein Versuch, kein Herz.
 * task      aus dailyTask(); answer steht darin, sobald heute geantwortet ist
 * onAnswer  speichert die Antwort und scheitert mit einem Fehler, wenn das nicht geht
 */
export default function DailyTask({ task, onAnswer }) {
  const { lesson, section, challenge, answer } = task;
  const [choice, setChoice] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [fresh, setFresh] = useState(false); // eben beantwortet, nicht beim Öffnen schon fertig
  const verdict = useRef(null);

  const solution = solutionOf(challenge);
  const right = challenge.options.find(({ id }) => id === solution);

  // Der Knopf ist weg, sobald geantwortet ist: Der Fokus geht zur Rückmeldung.
  useEffect(() => {
    if (fresh && answer) verdict.current?.focus({ preventScroll: true });
  }, [fresh, answer]);

  const check = async () => {
    if (!choice || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      await onAnswer({ lessonId: lesson.id, section, optionId: choice });
      setFresh(true);
    } catch (err) {
      console.warn("Tagesaufgabe konnte nicht gespeichert werden:", err?.message);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="daily-title" className="paper mt-10 rounded-panel px-5 py-7 sm:px-10 sm:py-9">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="daily-title" className="title">Tagesaufgabe</h2>
        <p className="text-mute">{answer ? "für heute erledigt" : `ein Versuch · ${DAILY_XP} XP`}</p>
      </div>
      <p className="mt-3 max-w-prose text-lead">{challenge.question}</p>
      <div className="mt-5">
        <Choices
          options={challenge.options}
          value={answer?.optionId ?? choice}
          verdict={answer ? (answer.correct ? "right" : fresh ? "wrong" : null) : null}
          solution={answer ? solution : undefined}
          rows
          onChoose={(id) => {
            setChoice(id);
            setFailed(false);
          }}
        />
      </div>
      {answer ? (
        <div ref={verdict} tabIndex={-1} role="status" className="mt-6 max-w-prose outline-none focus-visible:outline-none">
          <p className="text-lead font-[650]">{answer.correct ? `Richtig! +${answer.xp} XP` : `Leider nicht. Richtig ist: ${right.text}`}</p>
          {challenge.explanation && <p className="mt-2">{challenge.explanation}</p>}
          <p className="mt-3 text-mute">Aus „{lesson.title}“. Morgen gibt es die nächste.</p>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="button" className="btn btn-foam w-full sm:w-auto" disabled={!choice || saving} onClick={check}>
            {saving ? "Prüfe …" : failed ? "Erneut versuchen" : "Antwort prüfen"}
          </button>
          {failed && (
            <p role="alert" className="text-bad">
              Deine Antwort konnte nicht gespeichert werden.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
