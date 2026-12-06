// ---------------------------------------------------------------------------
// Kategorie-Karte für den Skill-Tree mit Fortschrittsanzeige
//
// Premium glass card with magnetic hover and gradient progress bar.
// ---------------------------------------------------------------------------
export default function CategoryCard({ category, lessons, completedCount, onClick }) {
  const total = lessons.length;
  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  return (
    <div
      onClick={onClick}
      className="glass rounded-2xl overflow-hidden cursor-pointer group transition-all duration-300 hover:shadow-hover"
    >
      <div className="p-6 border-b border-white/50 bg-white/20 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-indigo-100 text-indigo-600 font-bold group-hover:bg-indigo-200 transition-colors">
            {category.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h3 className="font-bold text-[var(--chemvibe-ink)] group-hover:text-indigo-600 transition-colors">
              {category}
            </h3>
            <p className="text-xs text-[var(--chemvibe-muted)]">
              {total} Lektionen • {completedCount} abgeschlossen
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/30 text-[var(--chemvibe-muted-soft)] border border-white/20">
          {pct}%
        </span>
      </div>
      <div className="p-5">
        <div className="w-full bg-white/20 rounded-full h-2.5 mb-3 overflow-hidden border border-white/30">
          <div
            className="h-full bg-gradient-to-r from-rose-400 via-amber-400 to-indigo-400 transition-all duration-700"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-[var(--chemvibe-muted-soft)]">
          <span>{pct}%</span>
          <span>{completedCount} / {total}</span>
        </div>
      </div>
    </div>
  );
}
