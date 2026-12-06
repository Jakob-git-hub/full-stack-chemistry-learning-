// ---------------------------------------------------------------------------
// Einzelnes Achievement-Badge (gesperrt / freigeschaltet)
// ---------------------------------------------------------------------------
import { formatDate } from "../utils/formatUtils";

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

  return (
    <div
      className={`w-full rounded-2xl p-5 border transition-all duration-300 group hover:shadow-hover ${
        unlocked
          ? "glass border-emerald-200"
          : "bg-white/30 border-white/20 grayscale opacity-80 hover:grayscale-0 hover:opacity-100"
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div
          className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl ${
            unlocked ? "bg-emerald-50 text-emerald-600" : "bg-white/20 text-[var(--chemvibe-muted-soft)]"
          }`}
        >
          {icon}
        </div>
        <span
          className={`text-xs font-semibold uppercase tracking-wider ${
            unlocked ? "text-emerald-600" : "text-[var(--chemvibe-muted-soft)]"
          }`}
        >
          {category}
        </span>
      </div>

      <h3 className={`font-bold text-lg mb-1 ${
        unlocked ? "text-[var(--chemvibe-ink)]" : "text-[var(--chemvibe-muted-soft)]"
      }`}>
        {unlocked ? name : `🔒 ${name}`}
      </h3>
      <p className={`text-sm mb-4 leading-relaxed ${
        unlocked ? "text-[var(--chemvibe-ink-secondary)]" : "text-[var(--chemvibe-muted-soft)]"
      }`}>
        {description}
      </p>
      {unlocked && unlockedAt && (
        <p className="mt-1 text-xs text-emerald-500">
          Freigeschaltet am {formatDate(unlockedAt)}
        </p>
      )}

      {/* Fortschrittsbalken */}
      <div className="w-full bg-white/20 rounded-full h-2.5 mb-2 overflow-hidden border border-white/30">
        <div
          className={`h-full ${
            unlocked ? "bg-emerald-500" : "bg-white/20"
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
