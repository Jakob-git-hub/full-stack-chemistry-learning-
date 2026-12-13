// ---------------------------------------------------------------------------
// Kleine Statistik-Karte (shared across Profile, Badges, LessonHistory)
// ---------------------------------------------------------------------------
export default function StatCard({ label, value, icon }) {
  return (
    <div className="chemvibe-slide p-4 text-center">
      <div className="w-10 h-10 rounded-lg flex items-center justify-center mx-auto mb-3 bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] font-bold text-xl">
        {icon}
      </div>
      <p className="text-2xl font-bold text-[var(--chemvibe-ink)]">{value}</p>
      <p className="text-xs text-[var(--chemvibe-muted)] uppercase tracking-wider mt-1">
        {label}
      </p>
    </div>
  );
}
