// ---------------------------------------------------------------------------
// Kleine Statistik-Karte (shared across Profile, Badges, LessonHistory)
// ---------------------------------------------------------------------------
export default function StatCard({ label, value, icon }) {
  return (
    <div className="glass rounded-2xl p-5 text-center group hover:shadow-hover transition-all duration-300">
      <div className="w-10 h-10 rounded-xl flex items-center justify-center mx-auto mb-3 bg-indigo-50 text-indigo-600 font-bold text-xl group-hover:bg-indigo-100 transition-colors">
        {icon}
      </div>
      <p className="text-2xl font-bold text-[var(--chemvibe-ink)]">{value}</p>
      <p className="text-xs text-[var(--chemvibe-muted)] uppercase tracking-wider mt-1">
        {label}
      </p>
    </div>
  );
}
