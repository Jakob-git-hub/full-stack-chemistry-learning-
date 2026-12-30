import { useMemo } from "react";
import {
  categoryKey, categoryLabel, daysAgo, formulaOf, isBuild, lessonKind, lessonName, plural, sortCategories, startLabel, taskOf, teaser,
} from "../utils/labels";
import { sendMolecule } from "../utils/motion";
import Icon from "./kit/Icon";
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
  intro = true,
  onStart,
  onRetry,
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
          text={drafted ? `Du hast schon ${plural(draft.atoms?.length ?? 0, "Atom", "Atome")} gesetzt.` : teaser(next.theory, lessonName(next)) || taskOf(next)?.question}
          action={drafted ? "Weiterbauen" : startLabel(next)}
          onStart={() => start(next)}
        />
      )}
      {intro && !next && oldest && (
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
