import { useMemo, useState } from "react";
import { CURRICULUM_CHAPTERS } from "../data/curriculum";
import { daysAgo, formulaOf, isBuild, lessonKind, lessonName, plural, startLabel, taskOf, teaser } from "../utils/labels";
import { findLessons } from "../utils/lessonSearch";
import { sendMolecule } from "../utils/motion";
import { buildChapters, goalsOf } from "../utils/path";
import { buildSections } from "../utils/sections";
import CutOut from "./kit/CutOut";
import Groove from "./kit/Groove";
import Icon from "./kit/Icon";
import DailyTask from "./DailyTask";
import LessonSlot from "./LessonSlot";
import PathSearch from "./PathSearch";
import PracticeCard from "./practice/PracticeCard";

/** Bis hierhin passt der Pfad auf einen Blick, darüber klappen die Kapitel zu. */
const SHORT_PATH = 12;

const entryId = (entry) => (typeof entry === "string" ? entry : entry?.lessonId);

/** Was jetzt dran ist: Name, ein Satz, ein Knopf. Das Bild dazu ist das Fach im Pfad darunter. */
function Next({ place, title, text, goals = [], action, onStart }) {
  return (
    <section aria-labelledby="next-title" className="pb-2 pt-6 md:pt-10">
      {place && <p className="mb-2 font-[650] text-mute">{place}</p>}
      <h1 id="next-title" className="display hyphens-auto [--display:clamp(2rem,6vw,3rem)]">
        {title}
      </h1>
      <p className="mt-2 max-w-[52ch] text-lead text-mute">{text}</p>
      {goals.length > 0 && (
        <div className="mt-5 max-w-[60ch]">
          <h2 className="font-[650]">Das kannst du danach</h2>
          <ul className="mt-1.5 grid gap-1">
            {goals.map((goal) => (
              <li key={goal} className="flex gap-2.5">
                <Icon name="check" size={18} className="mt-[3px] text-mute" />
                <span className="min-w-0">{goal}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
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

/** Für Gäste das Ende des Pfads: was noch kommt. Die Knöpfe entfallen, wenn der Account schon oben auf der Seite steht. */
function MoreLessons({ shown, buttons, onRegister, onLogin }) {
  const more = CURRICULUM_CHAPTERS.filter(({ key }) => !shown.has(key));
  return (
    <section aria-labelledby="more-title" className="paper mt-14 rounded-panel px-6 py-8 sm:px-10 sm:py-10">
      <h2 id="more-title" className="title">Hier geht es weiter</h2>
      <p className="mt-2 max-w-[56ch] text-lead text-mute">
        Mit einem kostenlosen Account kommen {more.length} Kapitel dazu, und dein Fortschritt bleibt gespeichert.
      </p>
      <ul className="mt-6 grid gap-x-10 gap-y-4 sm:grid-cols-2">
        {more.map(({ key, title, about }) => (
          <li key={key}>
            <p className="name">{title}</p>
            <p className="text-mute">{about}</p>
          </li>
        ))}
      </ul>
      {buttons && (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className="btn btn-foam w-full sm:w-auto" onClick={onRegister}>Account erstellen</button>
          <button type="button" className="btn-quiet w-full sm:w-auto" onClick={onLogin}>Anmelden</button>
        </div>
      )}
    </section>
  );
}

/** Der Stand einer Lektion in einem Wort. */
function statusOf(lesson, state) {
  if (state === "done") return isBuild(lesson) ? "gebaut" : "geschafft";
  if (state === "next") return "als Nächstes";
  return lessonKind(lesson) === "later" ? "Aufgabe folgt" : "";
}

/** Kopf eines Kapitels: worum es geht und wie weit man ist. Im langen Pfad klappt er das Kapitel auf und zu. */
function ChapterHead({ chapter, done, total, open, foldable, panelId, onToggle }) {
  const complete = total > 0 && done === total;
  const count = (
    <span className="figures flex shrink-0 items-center gap-1.5 text-mute">
      {complete && <Icon name="check" size={18} className="text-ok" />}
      {done} von {total}
    </span>
  );
  if (!foldable) {
    return (
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <h3 className="title hyphens-auto">{chapter.title}</h3>
          {chapter.about && <p className="mt-1 text-mute">{chapter.about}</p>}
        </div>
        {count}
      </div>
    );
  }
  return (
    <h3>
      <button type="button" className="chapter-head" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={onToggle}>
        {/* Auf dem Telefon braucht der Name die Breite: ohne Bild, der Stand darunter. */}
        <span className="hidden w-[88px] shrink-0 sm:block">
          <CutOut challenge={taskOf(chapter.lessons[0])} state={complete ? "done" : "later"} width={88} height={64} maxScale={0.25} depth={4} />
        </span>
        <span className="flex min-w-0 grow flex-col gap-x-6 gap-y-1.5 sm:flex-row sm:items-center sm:justify-between">
          <span className="min-w-0">
            <span className="title block hyphens-auto max-sm:text-[1.25rem]">{chapter.title}</span>
            {chapter.about && <span className="mt-1 block text-mute">{chapter.about}</span>}
          </span>
          {count}
        </span>
        <Icon name="chevron" className={`text-mute transition-[rotate] duration-200 ${open ? "" : "-rotate-90"}`} />
      </button>
    </h3>
  );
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
  practice = null,
  intro = true,
  onStart,
  onDaily,
  onPractice,
  onRetry,
  onRegister,
  onLogin,
}) {
  const doneIds = useMemo(() => new Set(completed.map(entryId)), [completed]);
  const chapters = useMemo(() => buildChapters(lessons), [lessons]);
  const drafted = draft && lessons.find((lesson) => lesson.id === draft.lessonId && !doneIds.has(lesson.id));
  // Was sich noch nicht lösen lässt, darf den Weg nicht blockieren.
  const playable = (lesson) => lessonKind(lesson) !== "later";
  const next = drafted ?? chapters.flatMap((chapter) => chapter.lessons).find((lesson) => !doneIds.has(lesson.id) && playable(lesson));

  // Alles gebaut: die Lektion vorschlagen, die am längsten zurückliegt.
  const oldest = useMemo(() => {
    if (next || loading) return null;
    const dated = completed
      .filter((entry) => entry?.completedAt && lessons.some((lesson) => lesson.id === entry.lessonId))
      .sort((a, b) => new Date(a.completedAt) - new Date(b.completedAt));
    const lesson = lessons.find((item) => item.id === dated[0]?.lessonId) ?? lessons[0];
    return lesson ? { lesson, when: daysAgo(dated[0]?.completedAt) } : null;
  }, [next, loading, completed, lessons]);

  // Offen ist das Kapitel, in dem es weitergeht, und das, aus dem man gerade kommt. Der Rest auf Wunsch.
  const foldable = lessons.length > SHORT_PATH;
  const [cameFrom] = useState(arrivedId);
  const [toggled, setToggled] = useState({});
  const holds = (chapter, id) => chapter.lessons.some((lesson) => lesson.id === id);
  const current = next ?? oldest?.lesson;
  const isOpen = (chapter) => !foldable || (toggled[chapter.key] ?? (holds(chapter, current?.id) || holds(chapter, cameFrom)));
  // Die Suche gibt es nur im langen Pfad. Die Kapitel bleiben mit ihrem Stand im State, auch während gesucht wird.
  const [query, setQuery] = useState("");
  const hits = useMemo(() => (foldable ? findLessons(query, lessons) : null), [foldable, query, lessons]);

  const countOf = (items) => ({
    done: items.filter((lesson) => doneIds.has(lesson.id)).length,
    total: items.filter((lesson) => playable(lesson) || doneIds.has(lesson.id)).length,
  });
  const overall = countOf(lessons);
  const place = () => {
    const chapter = chapters.find((item) => holds(item, next.id));
    return `${chapter.title} · Lektion ${chapter.lessons.indexOf(next) + 1} von ${chapter.lessons.length}`;
  };

  const wide = chapters.some((chapter) => chapter.lessons.length > 3);
  // Beim Start wandert das Molekül aus seinem Fach in die Lektion.
  const start = (lesson) => {
    sendMolecule(document.getElementById(`slot-${lesson.id}`));
    onStart(lesson);
  };
  // Kapitel und Treffer teilen Stand und Fach, nur die Notiz unterscheidet sich.
  const stateOf = (lesson) => (doneIds.has(lesson.id) ? "done" : lesson.id === next?.id ? "next" : "later");
  const slotFor = (lesson, where) => {
    const state = stateOf(lesson);
    return (
      <LessonSlot
        key={lesson.id}
        lesson={lesson}
        state={state}
        note={[where, statusOf(lesson, state)].filter(Boolean).join(" · ")}
        arrived={lesson.id === arrivedId}
        onStart={start}
      />
    );
  };

  return (
    <div className="mx-auto max-w-page px-5 pb-12 sm:px-8">
      {intro && next && (
        <Next
          place={foldable ? place() : null}
          title={lessonName(next)}
          goals={drafted ? [] : goalsOf(next)}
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
      {practice && <PracticeCard total={practice.total} wrong={practice.wrong} onStart={onPractice} />}

      <div className="mt-14">
        <h2 className="sr-only">Lernpfad</h2>
        {foldable && (
          <div className="mb-8">
            <p className="figures mb-2.5 text-lead font-[650]">
              {overall.done} von {overall.total} Lektionen geschafft
            </p>
            <Groove value={overall.done / overall.total} label="Fortschritt im Lernpfad" minimum={overall.done ? 0.02 : 0} />
            <PathSearch query={query} count={hits ? hits.length : null} onChange={setQuery} />
          </div>
        )}
        {hits && hits.length > 0 && (
          <ul className={`${GRID} ${wide ? "lg:grid-cols-4" : ""} pb-12`}>
            {hits.map(({ lesson, chapter }) => slotFor(lesson, chapter))}
          </ul>
        )}
        {hits && hits.length === 0 && (
          <p key={query} className="py-12 text-lead text-mute">
            Zu „{query.trim()}“ gibt es keine Lektion. Such nach einem Namen, einer Formel oder einem Thema.
          </p>
        )}
        {!hits && chapters.map((chapter) => {
          const open = isOpen(chapter);
          const panelId = `chapter-${chapter.key.replace(/\W+/g, "-")}`;
          return (
            <section key={chapter.key} aria-label={chapter.title} className={foldable ? "border-t border-ink/10" : "mt-12"}>
              <ChapterHead
                chapter={chapter}
                {...countOf(chapter.lessons)}
                open={open}
                foldable={foldable}
                panelId={panelId}
                onToggle={() => setToggled((last) => ({ ...last, [chapter.key]: !open }))}
              />
              {open && (
                <ul id={panelId} className={`${GRID} ${wide ? "lg:grid-cols-4" : ""} ${foldable ? "pb-12 pt-5" : "mt-5"} ${toggled[chapter.key] ? "chapter-open" : ""}`}>
                  {chapter.lessons.map((lesson) => slotFor(lesson, formulaOf(lesson)))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {onRegister && <MoreLessons shown={new Set(chapters.map(({ key }) => key))} buttons={Boolean(next)} onRegister={onRegister} onLogin={onLogin} />}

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
