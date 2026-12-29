import { HEART_MINUTES, MAX_HEARTS, useMinutesToHeart } from "../../utils/hearts";
import { count, daysAgo, plural } from "../../utils/labels";
import { streakOf, weekOf } from "../../utils/streak";
import CutOut from "../kit/CutOut";
import Groove from "../kit/Groove";
import Hole from "../kit/Hole";
import Icon from "../kit/Icon";
import LessonSlot from "../LessonSlot";
import LevelProgress from "./LevelProgress";

/** Eine Zeile Stand: Name, Bild, Wert. Auf dem Handy rutscht das Bild darunter. */
function Row({ label, value, note, height, children }) {
  return (
    <div className="stat" style={{ "--figure": `${height}px` }}>
      <dt className="stat-text name [grid-area:label]">{label}</dt>
      <dd className="stat-text figures font-[650] [grid-area:value]">{value}</dd>
      <dd className="[grid-area:figure]">
        {children}
        {note && <p className="mt-2 text-caption text-mute">{note}</p>}
      </dd>
    </div>
  );
}

function Week({ week }) {
  return (
    <ol className="flex max-w-[22rem] justify-between gap-1">
      {week.map((day) => (
        <li key={day.key} className="grid w-9 justify-items-center gap-2">
          <Hole ball={day.learned && "c"} core={day.today && !day.learned} className="h-9 w-9" />
          <span aria-hidden="true" className={`text-caption ${day.today ? "font-[650]" : "text-mute"}`}>
            {day.short}
          </span>
          <span className="sr-only">
            {day.today ? "Heute" : day.name}: {day.learned ? "gelernt" : "nicht gelernt"}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Hearts({ count }) {
  return (
    <div className="flex gap-3">
      {Array.from({ length: MAX_HEARTS }, (_, i) => (
        <div key={i} className="w-11">
          <CutOut shape="heart" state={i < count ? "done" : "later"} width={44} height={42} maxScale={0.17} depth={3} />
        </div>
      ))}
    </div>
  );
}

const streakNote = (streak, today) => {
  if (today) return null;
  return streak > 0 ? `Mit einer Lektion heute werden es ${count(streak + 1)}.` : "Er beginnt mit deiner nächsten Lektion.";
};

export default function Overview({ profile, name, lessons, dailyGoal, onStart, onLearn, onHistory }) {
  const { xp = 0, level = 1, hearts = MAX_HEARTS } = profile;
  const streak = streakOf(profile);
  const week = weekOf(profile);
  const minutes = useMinutesToHeart(profile);

  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const recent = (profile.completedLessons ?? [])
    .filter((entry) => entry?.completedAt && byId.has(entry.lessonId))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
    .slice(0, 4);
  const reached = dailyGoal.current >= dailyGoal.target;

  return (
    <>
      <div className="overview">
        <LevelProgress level={level} xp={xp}>
          {(name || xp > 0) && (
            <p className="mt-1 text-mute">{[name, xp > 0 && `${count(xp)} XP gesammelt`].filter(Boolean).join(" · ")}</p>
          )}
          <button type="button" className="btn btn-lg btn-core mt-6 w-full sm:w-auto" onClick={onLearn}>
            {xp > 0 ? "Weiterlernen" : "Erstes Molekül bauen"}
            <Icon name="arrow-right" />
          </button>
        </LevelProgress>
        <dl className="stats">
          <Row
            label="Tagesziel"
            value={reached ? "geschafft" : `${dailyGoal.current} von ${dailyGoal.target} XP`}
            note={reached ? `${count(dailyGoal.current)} XP heute` : null}
            height={24}
          >
            <Groove
              value={dailyGoal.pct / 100}
              minimum={dailyGoal.current > 0 ? 0.05 : 0}
              label="Tagesziel"
              className="mt-[5px]"
            />
          </Row>
          <Row label="Streak" value={plural(streak, "Tag", "Tage")} note={streakNote(streak, week[6].learned)} height={36}>
            <Week week={week} />
          </Row>
          <Row
            label="Herzen"
            value={`${hearts} von ${MAX_HEARTS}`}
            note={minutes ? `Nächstes Herz in ${minutes} Min.` : `Verlorene Herzen kommen nach ${HEART_MINUTES} Minuten wieder.`}
            height={42}
          >
            <Hearts count={hearts} />
          </Row>
        </dl>
      </div>

      {recent.length > 0 && (
        <section aria-labelledby="recent" className="mt-16 md:mt-20">
          <div className="mb-6 flex items-baseline justify-between gap-6 md:mb-8">
            <h2 id="recent" className="title">Zuletzt gelernt</h2>
            <button type="button" className="btn-quiet -mr-3" onClick={onHistory}>
              Verlauf
              <Icon name="arrow-right" />
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-9 md:grid-cols-4 md:gap-x-10">
            {recent.map((entry) => (
              <LessonSlot
                key={entry.lessonId}
                lesson={byId.get(entry.lessonId)}
                state="done"
                note={daysAgo(entry.completedAt)}
                onStart={onStart}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
