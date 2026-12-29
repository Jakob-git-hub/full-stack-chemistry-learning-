import { count } from "../../utils/labels";
import { levelProgress } from "../../utils/level";
import Groove from "../kit/Groove";

/** Level und der Weg zum nächsten. */
export default function LevelProgress({ level, xp, children }) {
  const { left, value } = levelProgress(xp, level);
  return (
    <div className="level">
      <h1 className="display [--display:clamp(2.5rem,6vw,4rem)]">Level {level}</h1>
      <Groove value={value} label={`Fortschritt in Level ${level}`} className="mt-5" />
      <p className="name mt-3 text-lead">
        {xp > 0 && "Noch "}
        {left} XP bis Level {count(level + 1)}
      </p>
      {children}
    </div>
  );
}
