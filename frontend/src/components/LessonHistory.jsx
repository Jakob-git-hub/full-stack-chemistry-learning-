import { useState, useMemo } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import { formatDate } from "../utils/formatUtils";
import StatCard from "./StatCard";

// ---------------------------------------------------------------------------
// Lektionsverlauf: abgeschlossene Lektionen mit Datum, Score, XP, Zeit
// ---------------------------------------------------------------------------
export default function LessonHistory({ allLessons = [], onRetry }) {
  const { profile } = useUserProfile();
  const [filterCategory, setFilterCategory] = useState("all");

  const categories = [
    "all",
    ...new Set(allLessons.map((l) => l.category).filter(Boolean)),
  ];

  // O(1) lesson lookup instead of O(n) `.find` per completed entry (O(n*m) → O(n+m))
  const lessonById = useMemo(
    () => new Map(allLessons.map((l) => [l.id, l])),
    [allLessons]
  );

  const completed = (profile?.completedLessons || [])
    .map((entry) => {
      const lesson = lessonById.get(entry.lessonId);
      return { ...entry, lesson };
    })
    .filter((entry) => entry.lesson)
    .sort((a, b) => (b.completedAt || "").localeCompare(a.completedAt || ""));

  const filtered =
    filterCategory === "all"
      ? completed
      : completed.filter((entry) => entry.lesson.category === filterCategory);

  const totalXp = completed.reduce(
    (sum, e) => sum + (e.xpEarned || 0),
    0
  );
  const avgScore =
    completed.length > 0
      ? Math.round(
          completed.reduce((sum, e) => sum + (e.score || 0), 0) /
            completed.length
        )
      : 0;
  const totalTimeSeconds = completed.reduce(
    (sum, e) => sum + (e.timeSpentSeconds || 0),
    0
  );

  const formatTime = (seconds) => {
    if (!seconds) return "—";
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return minutes > 0
      ? `${minutes} Min${secs > 0 ? ` ${secs} Sek` : ""}`
      : `${secs} Sek`;
  };

  const scoreBadge = (score) => ({
    bg: score >= 80
      ? "bg-[var(--chemvibe-emerald-soft)]"
      : "bg-[var(--chemvibe-amber-soft)]",
    text: score >= 80
      ? "text-[var(--chemvibe-emerald)]"
      : "text-[var(--chemvibe-amber)]",
    border: score >= 80
      ? "border-[var(--chemvibe-emerald-soft)]"
      : "border-[var(--chemvibe-amber-soft)]",
  });

  if (completed.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="w-20 h-20 rounded-full bg-[var(--chemvibe-bg-secondary)] flex items-center justify-center mx-auto mb-6 border border-[var(--chemvibe-border)]">
          <Icon name="book" size={32} className="text-[var(--chemvibe-muted)]" />
        </div>
        <h2 className="text-2xl font-bold text-[var(--chemvibe-ink)] mb-2">
          Noch keine Lektionen abgeschlossen
        </h2>
        <p className="text-[var(--chemvibe-muted)] mb-6">
          Schließe deine erste Lektion ab, um deinen Fortschritt hier zu sehen.
        </p>
        {allLessons.length > 0 && (
          <button
            onClick={() => onRetry && onRetry(allLessons[0])}
            className="px-6 py-3 rounded-xl font-semibold bg-[var(--chemvibe-indigo)] text-white hover:bg-[var(--chemvibe-indigo)]/90 transition"
          >
            Erste Lektion starten
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Statistiken */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Abgeschlossene Lektionen" value={completed.length} icon="book" />
        <StatCard label="Durchschnittlicher Score" value={avgScore} icon="target" />
        <StatCard label="Gesamt-XP" value={totalXp} icon="zap" />
        <StatCard label="Gesamt-Lernzeit" value={formatTime(totalTimeSeconds)} icon="timer" />
      </div>

      {/* Filter */}
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilterCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all ${
              filterCategory === cat
                ? "bg-[var(--chemvibe-indigo)] text-white"
                : "bg-[var(--chemvibe-card)] border border-[var(--chemvibe-border)] text-[var(--chemvibe-ink-secondary)] hover:bg-[var(--chemvibe-bg-secondary)] hover:text-[var(--chemvibe-ink)]"
            }`}
          >
            {cat === "all" ? "Alle" : cat}
          </button>
        ))}
      </div>

      {/* Liste */}
      <div className="space-y-4">
        {filtered.map((entry) => {
          const lesson = entry.lesson;
          const badge = scoreBadge(entry.score);
          return (
            <div
              key={entry.lessonId}
              className="bg-[var(--chemvibe-card)] rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] shadow-[var(--chemvibe-shadow)] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${badge.bg} ${badge.text} ${badge.border}`}
                  >
                    {entry.score} Punkte
                  </span>
                  <span className="text-xs text-[var(--chemvibe-muted)]">
                    {formatDate(entry.completedAt)}
                  </span>
                </div>
                <h3 className="font-bold text-[var(--chemvibe-ink)]">{lesson.title}</h3>
                <p className="text-sm text-[var(--chemvibe-ink-secondary)]">
                  {lesson.category} • +{entry.xpEarned} XP •{" "}
                  <Icon name="heart" size={12} className="mr-1" />{" "}
                  {entry.heartsRemaining} Leben •{" "}
                  <Icon name="timer" size={12} className="mr-1" />{" "}
                  {formatTime(entry.timeSpentSeconds)}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-[var(--chemvibe-muted)]">
                  Abgeschlossen
                </span>
                <button
                  onClick={() => onRetry && onRetry(lesson)}
                  className="px-4 py-2 rounded-xl font-semibold bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] border border-[var(--chemvibe-indigo-soft)] hover:bg-[var(--chemvibe-indigo)] hover:text-white transition"
                >
                  Wiederholen
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && completed.length > 0 && (
        <div className="text-center py-10">
          <p className="text-[var(--chemvibe-muted)] text-sm">
            Keine Lektionen in dieser Kategorie gefunden.
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline SVG Icon (replaces emojis / arrow chars)
// ---------------------------------------------------------------------------
const ICONS = {
  book: `<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 17v-3a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3M16 21v-3a2 2 0 0 0-2-2h-6a2 2 0 0 0-2 2v3M22 3v18H2V3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  target: `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`,
  zap: `<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  timer: `<path d="M12 6v6l4 2M12 18V12M12 6l-4 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  heart: `<path d="M4.318 6.318a4.5 4.5 0 0 0 0 6.364L12 20.364l7.682-7.682a4.5 4.5 0 0 0-6.364-6.364L12 13.636l-1.318-1.318a4.5 4.5 0 0 0-6.364 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
};

function Icon({ name, size = 16, className }) {
  const d = ICONS[name];
  if (!d) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      dangerouslySetInnerHTML={{ __html: d }}
    />
  );
}

