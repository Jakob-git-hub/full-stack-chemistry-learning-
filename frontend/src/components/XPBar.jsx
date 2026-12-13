// ---------------------------------------------------------------------------
// XP-Bar: Fortschritt zum nächsten Level (100 XP pro Level)
// ---------------------------------------------------------------------------
export default function XPBar({ level, xp }) {
  const xpForNextLevel = (level * 100) - xp;
  const levelPct = xpForNextLevel <= 0 ? 100 : Math.round(((xp % 100) / 100) * 100);

  return (
    <div className="space-y-3">
      <div className="flex justify-between text-sm font-semibold text-[var(--chemvibe-ink-secondary)] mb-1">
        <span>Level {level}</span>
        <span>{xpForNextLevel} XP bis Level {level + 1}</span>
      </div>
      <div className="w-full bg-[var(--chemvibe-bg-secondary)] rounded-full h-2.5 overflow-hidden border border-[var(--chemvibe-border)]">
        <div
          className="h-full bg-gradient-to-r from-[var(--chemvibe-rose)] via-[var(--chemvibe-amber)] to-[var(--chemvibe-indigo)] transition-all duration-1000"
          style={{ width: `${levelPct}%` }}
        />
      </div>
      <p className="text-xs text-[var(--chemvibe-muted)]">{levelPct}% zum nächsten Level</p>
    </div>
  );
}
