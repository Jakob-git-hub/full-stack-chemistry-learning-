// ---------------------------------------------------------------------------
// Einzelnes Achievement-Badge (gesperrt / freigeschaltet)
// ---------------------------------------------------------------------------
import { formatDate } from "../utils/formatUtils";
import {
  FireIcon,
  FlaskIcon,
  GemIcon,
  LeafIcon,
  LockIcon,
  ZapIcon,
} from "./Icons";

// Emoji → SVG Icon Mapping (achievement.icon). Unbekannte Icons werden als-is gerendert.
const ACHIEVEMENT_ICON_MAP = {
  "🧪": FlaskIcon,
  "🌿": LeafIcon,
  "🔥": FireIcon,
  "⚡": ZapIcon,
  "💎": GemIcon,
};

export default function AchievementBadge({ achievement, unlockedAt }) {
  const {
    unlocked,
    progress,
    maxProgress,
    icon,
    name,
    description,
    category,
  } = achievement;
  const pct = maxProgress > 0 ? Math.round((progress / maxProgress) * 100) : 0;
  const Icon = ACHIEVEMENT_ICON_MAP[icon];

  return (
    <div
      className={`chemvibe-slide p-5 transition-all duration-300 group hover:shadow-[var(--chemvibe-shadow-hover)] ${
        unlocked
          ? "border-[var(--chemvibe-emerald-soft)]"
          : "bg-[var(--chemvibe-bg-secondary)] border-[var(--chemvibe-border)] grayscale opacity-80 hover:grayscale-0 hover:opacity-100"
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div
          className={`w-12 h-12 rounded-lg flex items-center justify-center ${
            unlocked ? "bg-[var(--chemvibe-emerald-soft)]" : "bg-[var(--chemvibe-glass)]"
          }`}
        >
          {Icon ? <Icon className={`w-6 h-6 ${unlocked ? "text-[var(--chemvibe-emerald)]" : "text-[var(--chemvibe-muted-soft)]"}`} /> : icon}
        </div>
        <span
          className={`text-xs font-semibold uppercase tracking-wider ${
            unlocked ? "text-[var(--chemvibe-emerald)]" : "text-[var(--chemvibe-muted-soft)]"
          }`}
        >
          {category}
        </span>
      </div>

      <h3 className={`font-bold text-lg mb-1 ${
        unlocked ? "text-[var(--chemvibe-ink)]" : "text-[var(--chemvibe-muted-soft)]"
      }`}>
        {unlocked ? name : (
          <span className="flex items-center gap-2">
            <LockIcon className="w-4 h-4" /> {name}
          </span>
        )}
      </h3>
      <p className={`text-sm mb-4 leading-relaxed ${
        unlocked ? "text-[var(--chemvibe-ink-secondary)]" : "text-[var(--chemvibe-muted-soft)]"
      }`}>
        {description}
      </p>
      {unlocked && unlockedAt && (
        <p className="mt-1 text-xs text-[var(--chemvibe-emerald)]">
          Freigeschaltet am {formatDate(unlockedAt)}
        </p>
      )}

      {/* Fortschrittsbalken */}
      <div className="w-full bg-[var(--chemvibe-bg-secondary)] rounded-full h-2.5 mb-2 overflow-hidden border border-[var(--chemvibe-border)]">
        <div
          className={`h-full ${
            unlocked ? "bg-[var(--chemvibe-emerald)]" : "bg-[var(--chemvibe-bg-secondary)]"
          } transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-[var(--chemvibe-muted-soft)]">
        <span>{progress} / {maxProgress}</span>
        <span>{pct}%</span>
      </div>

      {!unlocked && (
        <p className="mt-2 text-xs text-[var(--chemvibe-muted-soft)] italic">
          Noch nicht freigeschaltet.
        </p>
      )}
    </div>
  );
}
