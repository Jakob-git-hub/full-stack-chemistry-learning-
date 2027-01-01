import { useEffect, useRef, useState } from "react";
import { solutionOf } from "../../utils/daily";
import { lessonName, plural } from "../../utils/labels";
import Choices from "../lesson/Choices";
import Groove from "../kit/Groove";
import Icon from "../kit/Icon";

/**
 * Eine Übungsrunde. Jede Antwort geht sofort an onRecord, der Knopf wartet nicht.
 * questions  [{ lesson, section, challenge, marked }], beim Start festgelegt
 * onRecord   speichert [{ lessonId, section, correct }] und scheitert mit einem Fehler, wenn das nicht geht
 * onLesson   öffnet eine Lektion, in der es Fehler gab
 * onAgain    startet eine neue Runde
 * onBack     zurück zum Lernpfad
 */
export default function Practice({ questions, onRecord, onLesson, onAgain, onBack }) {
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState("");
  const [verdict, setVerdict] = useState(null); // "right" oder "wrong", sobald die Frage beantwortet ist
  const [results, setResults] = useState([]); // je beantworteter Frage: richtig?
  const [open, setOpen] = useState(0); // Antworten, die noch nicht gespeichert sind
  const [busy, setBusy] = useState(false); // eine Speicherung läuft gerade
  const [rescued, setRescued] = useState(false); // nach einem Fehler ist alles nachgeholt
  const unsaved = useRef([]);
  const sending = useRef(false);
  const failed = useRef(false);
  const answering = useRef(false); // eine Frage wird nur einmal gemerkt
  const heading = useRef(null);
  const retry = useRef(null);

  const finished = step >= questions.length;
  const question = questions[step];
  const solution = question ? solutionOf(question.challenge) : undefined;

  // Immer nur eine Anfrage: Zwei gleichzeitige könnten im Backend einander überschreiben.
  // Was währenddessen dazukommt, geht danach zusammen mit dem raus, was noch offen ist.
  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    while (unsaved.current.length) {
      const sent = unsaved.current;
      try {
        await onRecord(sent.map(({ lessonId, section, correct }) => ({ lessonId, section, correct })));
        unsaved.current = unsaved.current.slice(sent.length);
      } catch (err) {
        console.warn("Übung konnte nicht gespeichert werden:", err?.message);
        failed.current = true;
        if (unsaved.current.length === sent.length) break; // nichts Neues: der nächste Versuch kommt mit der nächsten Antwort
      }
    }
    if (failed.current && !unsaved.current.length) {
      setRescued(true);
      failed.current = false;
    }
    sending.current = false;
    setBusy(false);
    setOpen(unsaved.current.length);
  };

  const check = () => {
    if (answering.current || !choice) return;
    answering.current = true;
    const correct = choice === solution;
    unsaved.current = [...unsaved.current, { lessonId: question.lesson.id, section: question.section, correct }];
    setOpen(unsaved.current.length);
    setResults((last) => [...last, correct]);
    setVerdict(correct ? "right" : "wrong");
    send();
  };

  const next = () => {
    answering.current = false;
    setChoice("");
    setVerdict(null);
    setStep((last) => last + 1);
  };

  // Ein Doppelklick gilt nur einmal: Der zweite Klick träfe sonst schon „Nächste Frage“.
  const press = (event) => {
    if (event.detail >= 2) return;
    if (verdict) next();
    else check();
  };

  // Eine gehaltene Eingabetaste klickt immer weiter und überspränge sonst die Erklärung.
  const holdStill = (event) => {
    if (event.repeat && event.key === "Enter") event.preventDefault();
  };

  // Die Frage oder das Ergebnis liest der Screen Reader zuerst.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  // Scheitert das letzte Speichern, liegt der Fokus auf „Erneut speichern“.
  useEffect(() => {
    if (finished && open > 0 && !busy) retry.current?.focus({ preventScroll: true });
  }, [finished, open, busy]);

  // „Erneut speichern“ ist nach dem Nachholen weg, der Fokus geht zurück zum Ergebnis.
  useEffect(() => {
    if (finished && rescued) heading.current?.focus({ preventScroll: true });
  }, [finished, rescued]);

  // Nur solange Fragen übrig sind: Nach der letzten gibt es keine Frage mehr.
  const asking = () => {
    const right = question.challenge.options.find(({ id }) => id === solution);
    const correct = verdict === "right";
    const label = verdict ? (step === questions.length - 1 ? "Zum Ergebnis" : "Nächste Frage") : "Antwort prüfen";
    const done = step + (verdict ? 1 : 0);
    return (
      <>
        <div className="mx-auto max-w-page px-5 pt-6 sm:px-8">
          <button type="button" className="btn-quiet -ml-3" onClick={onBack}>
            <Icon name="arrow-left" />
            Zum Lernpfad
          </button>
          <div className="mt-4 max-w-prose">
            <p className="figures font-[650] text-mute">Üben · Frage {step + 1} von {questions.length}</p>
            <Groove value={done / questions.length} label="Fortschritt der Runde" className="mt-2" />
          </div>
        </div>
        <div className="lesson-task mx-auto max-w-page px-5 sm:px-8">
          <h1 ref={heading} tabIndex={-1} className="display max-w-[24ch] hyphens-auto outline-none [--display:clamp(1.75rem,4vw,3.25rem)]">
            {question.challenge.question}
          </h1>
          <div>
            <div className="max-w-prose">
              <Choices
                options={question.challenge.options}
                value={choice}
                verdict={verdict}
                solution={verdict ? solution : undefined}
                rows
                onChoose={(id) => {
                  if (!verdict) setChoice(id);
                }}
              />
            </div>
            {/* Über dem Knopf: Der klebt auf dem Telefon unten und würde sonst samt Erklärung die Antworten verdecken. */}
            {/* Die Meldung steht schon leer da, sonst lesen manche Screen Reader sie nicht vor. */}
            <div role="status" className={`max-w-prose ${verdict ? "mt-6" : ""}`}>
              {verdict && (
                <>
                  <p className={`verdict text-lead font-[650] ${correct ? "" : "text-bad"}`}>
                    {correct ? (question.marked ? "Richtig! Die Frage ist nicht mehr markiert." : "Richtig!") : `Leider nicht. Richtig ist: ${right.text}`}
                  </p>
                  {question.challenge.explanation && <p className="mt-2">{question.challenge.explanation}</p>}
                  <p className="mt-3 text-mute">
                    Aus „{lessonName(question.lesson)}“{correct ? "." : ". Die Frage kommt beim nächsten Üben zuerst."}
                  </p>
                </>
              )}
            </div>
            <div className="lesson-foot mt-6">
              <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" disabled={!verdict && !choice} onClick={press} onKeyDown={holdStill}>
                <span key={label}>{label}</span>
                {verdict && <Icon name="arrow-right" />}
              </button>
            </div>
          </div>
        </div>
      </>
    );
  };

  const correctCount = results.filter(Boolean).length;
  const wrongCount = results.length - correctCount;
  // Jede Lektion einmal, in der Reihenfolge der ersten falschen Antwort.
  const mistakes = [...new Map(questions.filter((_, index) => !results[index]).map(({ lesson }) => [lesson.id, lesson])).values()];

  const ending = (
    <div className="lesson-task mx-auto max-w-page px-5 sm:px-8">
      <div>
        <h1 ref={heading} tabIndex={-1} className="display max-w-[24ch] hyphens-auto outline-none [--display:clamp(1.75rem,4vw,3.25rem)]">
          {correctCount} von {questions.length} richtig
        </h1>
        <p className="mt-3 max-w-prose text-lead">
          {wrongCount ? `Falsch beantwortet: ${plural(wrongCount, "Frage", "Fragen")}.` : "Keine Antwort war falsch."}
        </p>
      </div>
      <div>
        {mistakes.length > 0 && (
          <section aria-labelledby="mistakes-title">
            <h2 id="mistakes-title" className="font-[650]">Lektionen mit Fehlern</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {mistakes.map((lesson) => (
                <li key={lesson.id}>
                  <button type="button" className="btn-quiet" onClick={() => onLesson(lesson)}>
                    {lessonName(lesson)}
                    <Icon name="arrow-right" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {busy && <p role="status" className="mt-8 text-mute">Antworten werden gespeichert …</p>}
        {open > 0 && !busy && (
          <p role="alert" className="mt-8 text-bad">
            {open === 1 ? "Eine Antwort ist noch nicht gespeichert." : `${open} Antworten sind noch nicht gespeichert.`}
          </p>
        )}
        {rescued && open === 0 && !busy && <p role="status" className="sr-only">Alle Antworten sind gespeichert.</p>}
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
          {open > 0 && !busy && (
            <button ref={retry} type="button" className="btn btn-lg btn-core w-full sm:w-auto" onClick={() => send()}>
              Erneut speichern
            </button>
          )}
          <button type="button" className={`btn btn-lg ${open ? "btn-foam" : "btn-core"} w-full sm:w-auto`} onClick={onBack}>
            Zum Lernpfad
          </button>
          {open === 0 && !busy && (
            <button type="button" className="btn btn-foam w-full sm:w-auto" onClick={onAgain}>
              Noch eine Runde
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return finished ? ending : asking();
}
