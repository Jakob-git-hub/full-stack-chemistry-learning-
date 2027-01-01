import { useEffect, useMemo, useRef, useState } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import { readDraft, writeDraft, clearDraft } from "../utils/draft";
import { isBuild, kindOf, lessonName, taskOf } from "../utils/labels";
import { viewTransition } from "../utils/motion";
import { useReconnect } from "../utils/network";
import { activityName, buildSections, explains, headingOf, onwardLabel } from "../utils/sections";
import { Toast } from "./Connection";
import LessonActivity from "./LessonActivity";
import CutOut from "./kit/CutOut";
import Dialog from "./kit/Dialog";
import Icon from "./kit/Icon";
import Leaflet from "./lesson/Leaflet";
import LessonBar from "./lesson/LessonBar";
import Parts from "./lesson/Parts";

/** Lesen, bevor es losgeht: links das Blatt, rechts das Modell, darunter die Teile. */
function TheoryStep({ lesson, section, index, next, alreadyDone, waiting, onBack, onNext }) {
  // Gezeigt wird, was als Nächstes dran ist, sonst das Thema der Lektion.
  const challenge = next?.challenge ?? taskOf(lesson);
  return (
    <div className="lesson-read mx-auto max-w-page px-5 sm:px-8">
      <div className="paper rounded-panel px-6 py-7 [grid-area:text] sm:px-10 sm:py-10">
        <Leaflet title={headingOf(section, lesson, index)} content={section.content} category={lesson.category} />
      </div>
      <CutOut
        challenge={challenge}
        state="done"
        bare
        letters
        width={720}
        height={520}
        maxScale={1.5}
        className="mx-auto max-w-[17rem] [grid-area:shape] sm:max-w-[24rem] lg:max-w-none"
        style={{ viewTransitionName: "molecule" }}
      />
      {next?.challenge && kindOf(challenge) === "build" && (
        <div className="flex justify-center [grid-area:parts]">
          <Parts challenge={challenge} />
        </div>
      )}
      <div className="lesson-foot [grid-area:foot]">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-lg btn-core grow sm:grow-0" disabled={Boolean(waiting)} onClick={onNext}>
            {waiting?.label ?? onwardLabel(next)}
            {!waiting && <Icon name="arrow-right" />}
          </button>
          {index > 0 && (
            <button type="button" className="btn-quiet" onClick={onBack}>
              <Icon name="arrow-left" />
              Zurück
            </button>
          )}
        </div>
        {alreadyDone && <p className="mt-3 text-caption text-mute">Schon geschafft. Beim Wiederholen bleiben deine XP gleich.</p>}
      </div>
    </div>
  );
}

export default function LessonInProgress({
  lesson,
  alreadyDone = false,
  error = null,
  onBuilt,
  onComplete,
  onPause,
  onResume,
  onLookup,
  onBack,
}) {
  const { profile, loseHeart, recordPractice } = useUserProfile();
  const hearts = profile?.hearts ?? 3;

  const sections = useMemo(() => buildSections(lesson), [lesson]);
  const [draft, setDraft] = useState(() => readDraft(lesson?.id));
  const [index, setIndex] = useState(() => {
    if (!draft) return 0;
    const kept = sections[draft.sectionIndex];
    if (kept && (kept.type === "challenge" || !draft.atoms.length)) return draft.sectionIndex;
    return Math.max(0, sections.findIndex((section) => section.type === "challenge"));
  });
  const [draftAt] = useState(index);
  const section = sections[index];
  const reading = section && section.type !== "challenge";

  const [paused, setPaused] = useState(false);
  const [manual, setManual] = useState(false);
  const [saving, setSaving] = useState(false);

  // Der Server braucht manchmal länger: Dann sagt der Knopf, dass er arbeitet.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!saving) return undefined;
    const id = setTimeout(() => setSlow(true), 400);
    return () => {
      clearTimeout(id);
      setSlow(false);
    };
  }, [saving]);
  const waiting = slow ? { label: "Speichere …", busy: true } : null;

  // Die Rille wächst nur. Rückgängig machen nimmt Atome weg, keinen Fortschritt.
  const [reached, setReached] = useState(0);
  const advance = (share, at = index) =>
    setReached((last) => Math.max(last, sections.length ? (at + share) / sections.length : 0));
  const value = Math.max(reached, sections.length ? (index + 0.2) / sections.length : 0);

  // --- Schritte -----------------------------------------------------------
  const step = useRef(null);
  /** Wer mittendrin geht, macht beim selben Schritt weiter. Am Anfang gibt es nichts zu merken. */
  const keepStep = (at) => {
    if (at > 0) writeDraft({ lessonId: lesson.id, sectionIndex: at, atoms: [], bonds: [], savedAt: Date.now() });
    else clearDraft(lesson.id);
  };
  const goTo = (target) => {
    if (target > index) advance(1);
    keepStep(target);
    setDraft(null);
    viewTransition(() => {
      setIndex(target);
      setSolved(null);
      document.documentElement.scrollTop = 0;
    });
  };
  const seen = useRef(index);
  useEffect(() => {
    if (seen.current === index) return;
    seen.current = index;
    step.current?.focus({ preventScroll: true });
  }, [index]);

  // --- Pause --------------------------------------------------------------
  const pause = () => {
    setPaused(true);
    onPause?.();
  };
  const resume = () => {
    setPaused(false);
    onResume?.();
  };

  // --- Entwurf ------------------------------------------------------------
  const keep = ({ atoms, bonds }) => {
    if (atoms.some((atom) => !atom.locked) || bonds.length) {
      writeDraft({ lessonId: lesson.id, sectionIndex: index, atoms, bonds, savedAt: Date.now() });
    } else {
      keepStep(index);
    }
  };

  const keepWork = (work) => writeDraft({ lessonId: lesson.id, sectionIndex: index, atoms: [], bonds: [], work, savedAt: Date.now() });

  // Nach der letzten Aufgabe geht es zum Ergebnis, sonst zum nächsten Schritt.
  // Steht unter der Lösung eine Erklärung, geht es erst auf Knopfdruck weiter.
  const next = sections[index + 1];
  const [solved, setSolved] = useState(() => (draft?.work?.solved ? [30] : null)); // was die gelöste Aufgabe gemeldet hat
  const finish = async (xpReward, score, heartsRemaining) => {
    if (saving) return;
    setSaving(true);
    await onComplete?.(xpReward, score, heartsRemaining);
    setSaving(false);
  };
  const retry = async () => {
    setSaving(true);
    await error.retry();
    setSaving(false);
  };
  useReconnect(() => {
    if (error && !error.signIn && !saving) retry();
  });
  const complete = (...result) => {
    advance(1);
    if (next || explains(section)) {
      setSolved(result);
      return undefined;
    }
    return finish(...result);
  };

  // Eine falsche Quizantwort kommt in die Übung (utils/practice.js). Scheitert das, geht die Lektion trotzdem weiter.
  const markWrong = async (task) => {
    if (kindOf(task.challenge) !== "quiz") return;
    // buildSections zählt neu: die Stelle steht in lesson.sections, nicht in sections.
    const place = lesson.sections?.length ? lesson.sections.findIndex((item) => item.challenge === task.challenge) : null;
    if (place === -1) return; // steht nicht in den Abschnitten, also nicht in der Übung
    try {
      await recordPractice?.([{ lessonId: lesson.id, section: place, correct: false }]);
    } catch (err) {
      console.warn("Übung konnte nicht gespeichert werden:", err?.message);
    }
  };

  const theory = sections.filter((item) => item.type !== "challenge");
  const readManual = theory.length ? () => setManual(true) : undefined;

  return (
    <div className="flex min-h-dvh flex-col">
      <LessonBar value={saving ? 1 : value} hearts={hearts} onBack={onBack} onPause={pause} onLookup={onLookup} />

      <div ref={step} tabIndex={-1} className="flex-1 outline-none focus-visible:outline-none">
        {section && (
          <p className="sr-only" aria-live="polite">
            Schritt {index + 1} von {sections.length}: {activityName(section)}
          </p>
        )}
        {!section && (
          <div className="mx-auto max-w-page px-5 pt-16 sm:px-8">
            <h1 className="title">Hier fehlt noch der Inhalt</h1>
            <p className="mt-2 text-lead text-mute">Zu „{lesson?.title || "dieser Lektion"}“ gibt es weder Text noch Aufgabe.</p>
            <button type="button" className="btn btn-lg btn-core mt-8" onClick={onBack}>
              Andere Lektion wählen
            </button>
          </div>
        )}
        {reading && (
          <TheoryStep
            lesson={lesson}
            section={section}
            index={index}
            next={next}
            alreadyDone={alreadyDone}
            waiting={waiting}
            onBack={() => goTo(index - 1)}
            onNext={() => (next ? goTo(index + 1) : complete(30))}
          />
        )}
        {section && !reading && (
          <LessonActivity
            key={index}
            challenge={section.challenge}
            name={isBuild(lesson) && lessonName(lesson) !== lesson.title ? lessonName(lesson) : undefined}
            onward={waiting ?? (solved ? { label: onwardLabel(next), go: () => (next ? goTo(index + 1) : finish(...solved)) } : null)}
            onLeave={onBack}
            title={lesson.title}
            draft={index === draftAt && draft?.atoms.length ? draft : null}
            work={index === draftAt ? draft?.work : undefined}
            onWork={keepWork}
            sound={profile?.settings?.sound ?? true}
            onReadManual={readManual}
            help={
              readManual && (
                <button type="button" className="btn-quiet" onClick={readManual}>
                  Anleitung lesen
                </button>
              )
            }
            onLoseHeart={() => {
              markWrong(section);
              return loseHeart();
            }}
            onProgress={(share) => advance(share < 1 ? share * 0.94 : 1)}
            onChange={(state) => {
              keep(state);
              if (draft) setDraft(null);
            }}
            onBuilt={onBuilt}
            onComplete={complete}
          />
        )}
      </div>

      {error && (
        <Toast
          onClose={{ label: "Zum Lernpfad", go: onBack }}
          action={error.signIn ? { label: "Anmelden", main: true, go: error.signIn } : { label: "Erneut speichern", main: true, go: retry }}
        >
          {error.message}
        </Toast>
      )}

      <Dialog open={paused} onClose={resume} labelledBy="pause-title" className="max-w-md p-6 sm:p-8">
        <h2 id="pause-title" className="title">Lektion pausiert</h2>
        <p className="mt-2 text-lead text-mute">Die Uhr steht, dein Stand bleibt.</p>
        <div className="mt-8 flex flex-wrap items-center gap-2">
          <button type="button" data-autofocus className="btn btn-lg btn-core grow" onClick={resume}>
            Weiterlernen
          </button>
          <button type="button" className="btn-quiet grow" onClick={onBack}>
            Zum Lernpfad
          </button>
        </div>
      </Dialog>

      <Dialog open={manual} onClose={() => setManual(false)} label="Anleitung" className="max-w-xl px-6 py-7 sm:px-10 sm:py-10">
        <button type="button" className="btn-quiet absolute right-3 top-3" aria-label="Schließen" onClick={() => setManual(false)}>
          <Icon name="close" />
        </button>
        <Leaflet title={lesson?.title} content={theory.map((item) => item.content).join("\n\n")} />
      </Dialog>
    </div>
  );
}
