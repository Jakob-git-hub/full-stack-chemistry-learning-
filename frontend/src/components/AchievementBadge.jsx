// ---------------------------------------------------------------------------
// Einzelnes Achievement-Badge (gesperrt / freigeschaltet)
// ---------------------------------------------------------------------------
import { formatDate } from "../utils/formatUtils";

// SVG-Icons (stroke-basiert, currentColor, themenunabhängig)
const LockIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const FlaskIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M11 3h2l2 4 2.66 7.66A2 2 0 0 1 16.66 16H7.34a2 2 0 0 1-1.66-.99L8.34 7 10.34 3H11z" />
    <path d="M9 17v-1a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1" />
  </svg>
);

const LeafIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M14 3v4c0 3-3 6-3 6s-3-3-3-6V3z" />
    <path d="M10 3v4c0 3-3 6-3 6s-3-3-3-6V3z" />
  </svg>
);

const ZapIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="13 2 3 14 12 14 11 22" />
  </svg>
);

const FireIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M7 20l5-15 5 15" />
    <path d="M12 17a4 4 0 0 0-4-4 4 4 0 0 1-4-4" />
  </svg>
);

const GemIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M7 16V8l5-2 5 2v8l-5 2z" />
    <polyline points="7 8 12 12 17 8" />
    <line x1="12" y1="12" x2="12" y2="18" />
  </svg>
);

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
          <>
            <LockIcon className="w-4 h-4 mr-2" /> {name}
          </>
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
