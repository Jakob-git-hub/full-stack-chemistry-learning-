import { lookOf } from "../utils/achievements";
import CutOut from "./kit/CutOut";
import Groove from "./kit/Groove";

const UNITS = { streak: "Tagen", xp: "XP" };

/** Ein Erfolg: Die Plakette liegt im Fach, oder das Fach wartet noch auf sie. */
export default function AchievementBadge({ achievement }) {
  const { unlocked, progress = 0, maxProgress = 1, criterion } = achievement;
  const { shape, name, description } = lookOf(achievement);
  const counts = !unlocked && maxProgress > 1;
  return (
    <li className="flex flex-col">
      <CutOut
        shape={shape}
        state={unlocked ? "done" : "later"}
        width={220}
        height={196}
        maxScale={0.8}
        align="start"
        className="max-w-[17rem]"
      />
      <h2 className="name mt-5 text-lead leading-6">{name}</h2>
      <p className="mt-1 text-caption text-mute">
        {description}
        {!unlocked && <span className="sr-only"> Noch nicht freigeschaltet.</span>}
      </p>
      {counts && (
        <div className="mt-4">
          <Groove value={progress / maxProgress} minimum={progress > 0 ? 0.06 : 0} label={`Fortschritt: ${name}`} />
          <p className="figures mt-2 text-caption font-[650]">
            {progress} von {maxProgress} {UNITS[criterion?.type] ?? "Lektionen"}
          </p>
        </div>
      )}
    </li>
  );
}
