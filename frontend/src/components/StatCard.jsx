// ---------------------------------------------------------------------------
// Kleine Statistik-Karte (shared across Profile, Badges, LessonHistory)
// ---------------------------------------------------------------------------
export default function StatCard({ label, value, icon }) {
  return (
    <div className="p-4 rounded-2xl bg-white border border-gray-200 text-center">
      <span className="text-2xl mb-2 block">{icon}</span>
      <p className="text-2xl font-bold text-gray-800">{value}</p>
      <p className="text-xs text-gray-500 uppercase tracking-wider">{label}</p>
    </div>
  );
}
