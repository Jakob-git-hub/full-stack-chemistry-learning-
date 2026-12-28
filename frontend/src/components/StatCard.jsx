import {
  BookIcon,
  ClockIcon,
  FireIcon,
  HeartIcon,
  TargetIcon,
  ZapIcon,
} from "./Icons";

// ---------------------------------------------------------------------------
// Kleine Statistik-Karte (Profile, LessonHistory)
// ---------------------------------------------------------------------------

const ICON_MAP = {
  book: BookIcon,
  zap: ZapIcon,
  flame: FireIcon,
  heart: HeartIcon,
  target: TargetIcon,
  timer: ClockIcon,
};

export default function StatCard({ label, value, icon }) {
  const Icon = ICON_MAP[icon];

  return (
    <div className="chemvibe-slide p-4 text-center">
      <div className="w-10 h-10 rounded-lg flex items-center justify-center mx-auto mb-3 bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)]">
        {Icon && <Icon className="w-6 h-6" />}
      </div>
      <p className="text-2xl font-bold text-[var(--chemvibe-ink)]">{value}</p>
      <p className="text-xs text-[var(--chemvibe-muted)] uppercase tracking-wider mt-1">
        {label}
      </p>
    </div>
  );
}
