import { useMemo, useState } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import { formatDate } from "../utils/formatUtils";
import { categoryKey, categoryLabel, count, lessonName, plural, sortCategories, taskOf } from "../utils/labels";
import CutOut from "./kit/CutOut";
import Icon from "./kit/Icon";

const FIRST = 12;

/** "45 Sek.", "3:20 Min.", "1:05 Std." */
function duration(seconds) {
  if (!seconds) return "–";
  if (seconds < 60) return `${seconds} Sek.`;
  const [big, small, unit] =
    seconds < 3600 ? [Math.floor(seconds / 60), seconds % 60, "Min."] : [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), "Std."];
  return `${big}:${String(small).padStart(2, "0")} ${unit}`;
}

/** Lernzeit im Satz: "14 Minuten", "3 Stunden 16 Minuten" */
function spoken(seconds) {
  const all = Math.max(1, Math.round(seconds / 60));
  const [hours, minutes] = [Math.floor(all / 60), all % 60];
  return [hours > 0 && plural(hours, "Stunde", "Stunden"), minutes > 0 && plural(minutes, "Minute", "Minuten")].filter(Boolean).join(" ");
}

function Entry({ entry, onRetry }) {
  const { lesson } = entry;
  const name = lessonName(lesson ?? entry);
  return (
    <li className="history-row">
      <div className="w-[72px] [grid-area:shape]">
        <CutOut challenge={taskOf(lesson)} state="done" width={72} height={52} maxScale={0.2} depth={3} align="start" />
      </div>
      <h2 className="name min-w-0 hyphens-auto [grid-area:name] [overflow-wrap:anywhere]">{name}</h2>
      <p className="figures whitespace-nowrap text-caption text-mute [grid-area:date] md:text-right md:text-body">
        {formatDate(entry.completedAt)}
        {entry.xpEarned > 0 && <span className="md:hidden"> · {entry.xpEarned} XP</span>}
      </p>
      <p className="figures hidden text-right md:block">
        <span className="sr-only">Zeit: </span>
        {duration(entry.timeSpentSeconds)}
      </p>
      <p className="figures hidden text-right md:block">
        <span className="sr-only">Herzen: </span>
        {entry.heartsRemaining ?? "–"}
      </p>
      <p className="figures hidden text-right font-[650] md:block">
        {entry.xpEarned > 0 ? entry.xpEarned : "–"}
        <span className="sr-only"> XP</span>
      </p>
      <div className="text-right [grid-area:action]">
        {lesson && (
          <button type="button" className="btn-quiet -mr-3" onClick={() => onRetry?.(lesson)} aria-label={`Wiederholen: ${lesson.title}`}>
            <Icon name="repeat" />
            <span className="hidden md:inline">Wiederholen</span>
          </button>
        )}
      </div>
    </li>
  );
}

export default function LessonHistory({ allLessons = [], onRetry }) {
  const { profile } = useUserProfile();
  const [category, setCategory] = useState("all");
  const [all, setAll] = useState(false);

  // Auch Lektionen, die es im Lernpfad nicht mehr gibt, bleiben im Verlauf stehen.
  const entries = useMemo(() => {
    const byId = new Map(allLessons.map((lesson) => [lesson.id, lesson]));
    return (profile?.completedLessons ?? [])
      .map((entry) => (typeof entry === "string" ? { lessonId: entry } : entry))
      .map((entry) => ({ ...entry, lesson: byId.get(entry.lessonId) }))
      .filter((entry) => entry.lesson || entry.title)
      .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  }, [allLessons, profile]);

  const categoryOf = (entry) => categoryKey(entry.lesson?.category ?? entry.category);
  const categories = sortCategories([...new Set(entries.map(categoryOf).filter(Boolean))]);
  const shown = category === "all" ? entries : entries.filter((entry) => categoryOf(entry) === category);
  const visible = all ? shown : shown.slice(0, FIRST);
  const seconds = entries.reduce((sum, entry) => sum + (entry.timeSpentSeconds || 0), 0);
  // Nicht aus den Einträgen: Wer eine Lektion wiederholt, bekommt dort 0 XP eingetragen, behält aber seine.
  const xp = profile?.xp ?? 0;

  if (entries.length === 0) {
    const first = allLessons[0];
    return (
      <div className="grid items-center gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <h1 className="display [--display:clamp(2.25rem,4vw,3rem)]">Noch nichts gebaut</h1>
          <p className="mt-3 max-w-[36ch] text-lead text-mute">Hier steht bald jede Lektion, die du geschafft hast.</p>
          {first && (
            <button type="button" className="btn btn-lg btn-core mt-6" onClick={() => onRetry?.(first)}>
              Erste Lektion starten
              <Icon name="arrow-right" />
            </button>
          )}
        </div>
        {first && <CutOut challenge={taskOf(first)} state="next" width={480} height={320} maxScale={1.1} depth={12} className="max-w-md" />}
      </div>
    );
  }

  return (
    <>
      <h1 className="display [--display:clamp(2.25rem,4vw,3rem)]">{plural(entries.length, "Lektion", "Lektionen")} geschafft</h1>
      <p className="mt-3 text-lead text-mute">
        {count(xp)} XP{seconds > 0 && ` in ${spoken(seconds)}`}
      </p>

      {categories.length > 1 && (
        <div role="group" aria-label="Nach Bereich filtern" className="chips mt-8">
          {["all", ...categories].map((key) => (
            <button key={key} type="button" aria-pressed={category === key} className="chip" onClick={() => setCategory(key)}>
              {key === "all" ? "Alle" : categoryLabel(key)}
            </button>
          ))}
        </div>
      )}

      <div className="mt-8">
        <div aria-hidden="true" className="history-head">
          <span className="col-span-2">Lektion</span>
          <span className="text-right">Geschafft am</span>
          <span className="text-right">Zeit</span>
          <span className="text-right">Herzen</span>
          <span className="text-right">XP</span>
        </div>
        <ul>
          {visible.map((entry) => (
            <Entry key={entry.lessonId} entry={entry} onRetry={onRetry} />
          ))}
        </ul>
      </div>
      {visible.length < shown.length && (
        <button type="button" className="btn btn-foam mt-6" onClick={() => setAll(true)}>
          Alle {shown.length} zeigen
        </button>
      )}
    </>
  );
}
