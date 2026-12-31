import { useMemo } from "react";
import {
  categoryKey, categoryLabel, daysAgo, formulaOf, isBuild, lessonKind, lessonName, plural, sortCategories, startLabel, taskOf, teaser,
} from "../utils/labels";
import { sendMolecule } from "../utils/motion";
import { buildSections } from "../utils/sections";
import Icon from "./kit/Icon";
import DailyTask from "./DailyTask";
import LessonSlot from "./LessonSlot";

const entryId = (entry) => (typeof entry === "string" ? entry : entry?.lessonId);

function groupByCategory(lessons) {
  const groups = new Map();
  for (const lesson of lessons) {
    const key = categoryKey(lesson.category);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(lesson);
  }
  return sortCategories([...groups.keys()]).map((key) => ({ key, lessons: groups.get(key) }));
}

/** Was jetzt dran ist: Name, ein Satz, ein Knopf. Das Bild dazu ist das Fach im Pfad darunter. */
function Next({ title, text, action, onStart }) {
  return (
    <section aria-labelledby="next-title" className="pb-2 pt-6 md:pt-10">
      <h1 id="next-title" className="display hyphens-auto [--display:clamp(2rem,6vw,3rem)]">
        {title}
      </h1>
      <p className="mt-2 max-w-[52ch] text-lead text-mute">{text}</p>
      {action && (
        <button type="button" className="btn btn-lg btn-core mt-6 w-full sm:w-auto" onClick={onStart}>
          {action}
          <Icon name="arrow-right" />
        </button>
      )}
    </section>
  );
}

/** Was schon geschafft ist, wenn eine Lektion angefangen liegt. */
function progressOf(draft, lesson) {
  const atoms = draft.atoms.length;
  if (atoms) return `Du hast schon ${plural(atoms, "Atom", "Atome")} gesetzt.`;
  return `Du bist bei Schritt ${(draft.sectionIndex ?? 0) + 1} von ${buildSections(lesson).length}.`;
}

/** Für Gäste das Ende des Pfads: dass es weitergeht und wie. */
function MoreLessons({ onRegister, onLogin }) {
  return (
    <section aria-labelledby="more-title" className="paper mt-14 rounded-panel px-6 py-8 sm:px-10 sm:py-10">
      <h2 id="more-title" className="title">Hier geht es weiter</h2>
      <p className="mt-2 max-w-[56ch] text-lead text-mute">
        Mit einem kostenlosen Account kommen Lektionen zu organischer, anorganischer und physikalischer Chemie und zur Analytik dazu. Dein Fortschritt bleibt gespeichert.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="btn btn-foam w-full sm:w-auto" onClick={onRegister}>Account erstellen</button>
        <button type="button" className="btn-quiet w-full sm:w-auto" onClick={onLogin}>Anmelden</button>
      </div>
    </section>
  );
}

/** Der Stand einer Lektion in einem Wort. */
function statusOf(lesson, state) {
  if (state === "done") return isBuild(lesson) ? "gebaut" : "geschafft";
  if (state === "next") return "als Nächstes";
  return lessonKind(lesson) === "later" ? "Aufgabe folgt" : "";
}

const GRID = "grid grid-cols-2 gap-x-6 gap-y-9 md:grid-cols-3 md:gap-x-10 lg:gap-y-12";

export default function LearningPath({
  lessons,
  completed = [],
  loading = false,
  failed = false,
  draft = null,
  arrivedId = null,
  daily = null,
  intro = true,
  onStart,
  onDaily,
  onRetry,
  onRegister,
  onLogin,
}) {
  const doneIds = useMemo(() => new Set(completed.map(entryId)), [completed]);
  const groups = useMemo(() => groupByCategory(lessons), [lessons]);
  const drafted = draft && lessons.find((lesson) => lesson.id === draft.lessonId && !doneIds.has(lesson.id));
  // Was sich noch nicht lösen lässt, darf den Weg nicht blockieren.
  const playable = (lesson) => lessonKind(lesson) !== "later";
  const next = drafted ?? groups.flatMap((group) => group.lessons).find((lesson) => !doneIds.has(lesson.id) && playable(lesson));

  // Alles gebaut: die Lektion vorschlagen, die am längsten zurückliegt.
  const oldest = useMemo(() => {
    if (next || loading) return null;
    const dated = completed
      .filter((entry) => entry?.completedAt && lessons.some((lesson) => lesson.id === entry.lessonId))
      .sort((a, b) => new Date(a.completedAt) - new Date(b.completedAt));
    const lesson = lessons.find((item) => item.id === dated[0]?.lessonId) ?? lessons[0];
    return lesson ? { lesson, when: daysAgo(dated[0]?.completedAt) } : null;
  }, [next, loading, completed, lessons]);

  const wide = groups.some((group) => group.lessons.length > 3);
  // Beim Start wandert das Molekül aus seinem Fach in die Lektion.
  const start = (lesson) => {
    sendMolecule(document.getElementById(`slot-${lesson.id}`));
    onStart(lesson);
  };

  return (
    <div className="mx-auto max-w-page px-5 pb-12 sm:px-8">
      {intro && next && (
        <Next
          title={lessonName(next)}
          text={drafted ? progressOf(draft, next) : teaser(next.theory, lessonName(next)) || taskOf(next)?.question}
          action={drafted ? (draft.atoms.length ? "Weiterbauen" : "Weiterlernen") : startLabel(next)}
          onStart={() => start(next)}
        />
      )}
      {intro && !next && failed && (
        <Next title="Hier fehlen noch Lektionen" text="Sie ließen sich nicht laden. Prüfe deine Verbindung." action="Erneut laden" onStart={onRetry} />
      )}
      {intro && !next && onRegister && (
        <Next
          title="Der Anfang sitzt"
          text="Alle Lektionen ohne Account sind geschafft. Mit einem kostenlosen Account geht es weiter."
          action="Account erstellen"
          onStart={onRegister}
        />
      )}
      {intro && !next && !failed && !onRegister && oldest && (
        <Next
          title="Alles gebaut"
          text={`Am längsten her ist ${lessonName(oldest.lesson)}${oldest.when ? `, ${oldest.when}` : ""}. Sitzt es noch?`}
          action={isBuild(oldest.lesson) ? `${lessonName(oldest.lesson)} noch mal bauen` : `${lessonName(oldest.lesson)} wiederholen`}
          onStart={() => start(oldest.lesson)}
        />
      )}
      {!next && !oldest && (
        <p className="late py-16 text-lead text-mute" role="status" aria-busy="true">Lektionen werden geladen …</p>
      )}

      {daily && <DailyTask key={`${daily.day}-${daily.lesson.id}-${daily.section}`} task={daily} onAnswer={onDaily} />}

      {groups.map(({ key, lessons: items }) => {
        const count = items.filter((lesson) => doneIds.has(lesson.id)).length;
        return (
          <section key={key} aria-label={categoryLabel(key)} className="mt-12">
            <div className="mb-5 flex items-baseline justify-between gap-6">
              <h2 className="title min-w-0">{categoryLabel(key)}</h2>
              <p className="figures shrink-0 text-mute">
                {count} von {items.filter((lesson) => playable(lesson) || doneIds.has(lesson.id)).length}
              </p>
            </div>
            <ul className={`${GRID} ${wide ? "lg:grid-cols-4" : ""}`}>
              {items.map((lesson) => {
                const state = doneIds.has(lesson.id) ? "done" : lesson === next ? "next" : "later";
                return (
                  <LessonSlot
                    key={lesson.id}
                    lesson={lesson}
                    state={state}
                    note={[formulaOf(lesson), statusOf(lesson, state)].filter(Boolean).join(" · ")}
                    arrived={lesson.id === arrivedId}
                    onStart={start}
                  />
                );
              })}
            </ul>
          </section>
        );
      })}

      {onRegister && next && <MoreLessons onRegister={onRegister} onLogin={onLogin} />}

      {failed && (
        <div role="status" className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-3">
          <p>Weitere Lektionen konnten nicht geladen werden.</p>
          <button type="button" className="btn btn-foam" onClick={onRetry}>
            <Icon name="repeat" />
            Erneut laden
          </button>
        </div>
      )}
    </div>
  );
}
