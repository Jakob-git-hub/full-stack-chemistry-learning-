import { useEffect, useState } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import { lookOf } from "../utils/achievements";
import { displaySize, formulaOf, isBuild, lessonName, plural, startLabel, taskOf } from "../utils/labels";
import CutOut from "./kit/CutOut";
import Groove from "./kit/Groove";
import Icon from "./kit/Icon";
import RollingNumber from "./kit/RollingNumber";
import MoleculeStage from "./result/MoleculeStage";

// Angekündigte Erfolge, über Neuaufbauten der Ansicht hinweg: einmal pro Sitzung.
const announced = new Set();

const STREAKS = {
  3: "Drei Tage am Stück!", 7: "Eine Woche am Stück!", 14: "Zwei Wochen am Stück!", 30: "Ein Monat am Stück!",
  60: "Zwei Monate am Stück!", 100: "Hundert Tage am Stück!",
};

const duration = (seconds) =>
  seconds < 60 ? `${Math.max(1, seconds)} Sek.` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} Min.`;

/** XP und Level. Bei einem Aufstieg läuft die Rille erst voll und beginnt dann neu. */
function LevelUp({ xp, level, gained, leveledUp, landed }) {
  const inLevel = xp % 100;
  const before = (((xp - gained) % 100) + 100) % 100;
  const [stage, setStage] = useState(0); // 0 altes Level, 1 neue leere Rille, 2 neuer Stand
  useEffect(() => {
    if (!landed || !leveledUp) return undefined;
    const ids = [setTimeout(() => setStage(1), 460), setTimeout(() => setStage(2), 520)];
    return () => ids.forEach(clearTimeout);
  }, [landed, leveledUp]);

  let value = landed ? inLevel : before;
  if (leveledUp && landed) value = [100, 0, inLevel][stage];
  const left = 100 - (landed ? inLevel : before);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="title">{gained > 0 ? `+${gained} XP` : `Level ${level}`}</p>
        <p className="figures text-mute">
          {leveledUp && landed ? (
            <span className="name text-lead text-ink">Level {level} erreicht!</span>
          ) : (
            <>
              <RollingNumber text={String(left)} /> XP bis Level {level + (leveledUp ? 0 : 1)}
            </>
          )}
        </p>
      </div>
      <Groove key={stage > 0 ? "new" : "old"} value={value / 100} minimum={0.04} label={`Fortschritt in Level ${level}`} className="mt-3" />
    </div>
  );
}

function Fact({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-1">
      <dt className="text-mute">{label}</dt>
      <dd className="figures text-right font-[650]">{children}</dd>
    </div>
  );
}

function Share({ text }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const id = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(id);
  }, [copied]);
  const share = () => {
    if (navigator.share) return navigator.share({ title: "ChemVibe – Lektion abgeschlossen", text })?.catch?.(() => {});
    return navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {});
  };
  return (
    <>
      <button type="button" className="btn-quiet" onClick={share}>
        <Icon name={copied ? "check" : "share"} />
        {copied ? "Ergebnis kopiert" : "Ergebnis teilen"}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Ergebnis in die Zwischenablage kopiert!" : ""}
      </span>
    </>
  );
}

export default function LessonResult({
  lesson,
  xpReward = 30,
  score = 100,
  heartsRemaining = 3,
  timeSpent = null,
  repeated = false,
  leveledUp = false,
  built = null,
  knownBadges = [],
  nextLesson,
  onNextLesson,
  onReviewMistakes,
  onRegister,
  onBackToSkillTree,
}) {
  const { profile, getAchievements } = useUserProfile();
  const [landed, setLanded] = useState(false);
  const challenge = taskOf(lesson);
  const name = lessonName(lesson);
  const build = isBuild(lesson);
  const headline = build ? `${name} sitzt.` : "Das sitzt.";
  const { xp = 0, level = 1, streak = 0 } = profile ?? {};
  // Ohne Account wird nichts gespeichert, also auch nichts versprochen.
  const guest = !profile;
  const sound = profile?.settings?.sound ?? true;

  // Nur, was mit dieser Lektion dazukam. Steht vor dem ersten Bild fest, damit
  // die Bühne ihren Platz kennt und später nichts verrutscht.
  const [badges] = useState(() =>
    (getAchievements?.() ?? []).filter(({ id, unlocked }) => unlocked && !announced.has(id) && !knownBadges.includes(id))
  );
  useEffect(() => badges.forEach(({ id }) => announced.add(id)), [badges]);

  const forward = nextLesson === null ? null : { label: nextLesson && isBuild(nextLesson) ? startLabel(nextLesson) : "Nächste Lektion", go: onNextLesson };
  const mistakes = score < 100 || heartsRemaining < 3;

  return (
    <div className={`result mx-auto max-w-page px-5 sm:px-8 ${badges.length ? "has-badges" : ""}`}>
      <div className="result-text [container-type:inline-size] [grid-area:text]">
        <h1 className="display hyphens-auto" style={{ "--display": displaySize(headline, build ? 6 : 4.5) }}>
          <span className="sr-only">Lektion abgeschlossen: </span>
          {build ? (
            <>
              {name} <span className={`beat ${landed ? "is-on" : ""}`}>sitzt.</span>
            </>
          ) : (
            headline
          )}
        </h1>
        {build ? (
          <p className="mt-2 text-title font-[650]">{formulaOf(lesson)}</p>
        ) : (
          <p className="mt-3 text-lead text-mute">{lesson?.title}</p>
        )}
        {challenge?.explanation && <p className="mt-4 max-w-prose text-lead">{challenge.explanation}</p>}
      </div>

      <div className="[grid-area:stage]">
        <MoleculeStage challenge={challenge} name={name} built={built} sound={sound} landed={landed} onLand={() => setLanded(true)} />
      </div>

      <div className="result-facts [grid-area:facts]">
        {guest ? (
          <div>
            <p className="text-lead">Ohne Account wird dein Fortschritt nicht gespeichert.</p>
            <button type="button" className="btn btn-foam mt-4" onClick={onRegister}>
              Account erstellen
            </button>
          </div>
        ) : (
          <LevelUp xp={xp} level={level} gained={repeated ? 0 : xpReward} leveledUp={leveledUp} landed={landed} />
        )}
        {repeated && <p className="mt-3 text-caption text-mute">Schon vorher geschafft, deine XP bleiben gleich.</p>}
        <dl className="mt-6">
          {timeSpent !== null && <Fact label="Zeit">{duration(timeSpent)}</Fact>}
          {!guest && <Fact label="Herzen">{heartsRemaining} von 3</Fact>}
          {!guest && <Fact label="Streak">{STREAKS[streak] && !repeated ? STREAKS[streak] : plural(streak, "Tag", "Tage")}</Fact>}
        </dl>
      </div>

      {badges.length > 0 && (
        <section aria-labelledby="new-badges" className={`late-in [grid-area:badges] ${landed ? "is-on" : ""}`}>
          <h2 id="new-badges" className="name text-lead">Neue Erfolge freigeschaltet</h2>
          <ul className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
            {badges.map((badge) => {
              const look = lookOf(badge);
              return (
                <li key={badge.id} className="flex items-center gap-4">
                  <div className="w-[72px] shrink-0">
                    <CutOut shape={look.shape} state="done" width={72} height={72} maxScale={0.25} depth={4} align="start" />
                  </div>
                  <div>
                    <p className="font-[650]">{look.name}</p>
                    <p className="max-w-[26ch] text-caption text-mute">{look.description}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="result-more -ml-3 flex flex-wrap text-caption text-mute [grid-area:more]">
        {forward && (
          <button type="button" className="btn-quiet text-body text-ink" onClick={onBackToSkillTree}>
            Zum Lernpfad
          </button>
        )}
        {mistakes && (
          <button type="button" className="btn-quiet" onClick={onReviewMistakes}>
            Lektion wiederholen
          </button>
        )}
        <Share
          text={`Ich habe „${lesson?.title}“ in ChemVibe abgeschlossen!${guest ? "" : ` ${xp} XP, Level ${level}${streak > 1 ? `, ${streak} Tage in Folge` : ""}.`}`}
        />
      </div>

      <div className="lesson-foot [grid-area:foot]">
        {/* Der Knopf liegt da, wo eben noch „Überprüfen“ war: Ein Doppelklick darf ihn nicht treffen. */}
        <button
          type="button"
          className="btn btn-lg btn-core w-full"
          onClick={(event) => event.detail < 2 && (forward ? forward.go() : onBackToSkillTree())}
        >
          {forward?.label ?? "Zum Lernpfad"}
          <Icon name="arrow-right" />
        </button>
        {nextLesson && !isBuild(nextLesson) && <p className="mt-2 text-caption text-mute">{nextLesson.title}</p>}
      </div>
    </div>
  );
}
