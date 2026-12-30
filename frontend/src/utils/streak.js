// ---------------------------------------------------------------------------
// Streak und Lerntage. Gezählt wird in UTC-Tagen, genau wie beim Speichern
// (siehe getNextStreak in UserProfileContext).
// ---------------------------------------------------------------------------
const DAY = 86400000;
export const dayKey = (time) => new Date(time).toISOString().slice(0, 10);

/**
 * Der Streak, der jetzt noch gilt. Gespeichert wird er nur beim Abschluss einer
 * Lektion; wer gestern und heute nichts gelernt hat, hat ihn schon verloren.
 */
export function streakOf(profile, now = Date.now()) {
  const { streak = 0, lastLessonDate } = profile ?? {};
  if (!lastLessonDate) return streak;
  return lastLessonDate.slice(0, 10) >= dayKey(now - DAY) ? streak : 0;
}

/** Die letzten sieben Tage, heute zuletzt: [{ key, name, short, learned, today }] */
export function weekOf(profile, now = Date.now()) {
  const learned = new Set(
    (profile?.completedLessons ?? []).map((entry) => entry?.completedAt?.slice?.(0, 10)).filter(Boolean)
  );
  const last = Date.parse(profile?.lastLessonDate ?? "");
  if (Number.isFinite(last)) {
    for (let i = 0; i < Math.min(profile.streak ?? 0, 60); i++) learned.add(dayKey(last - i * DAY));
  }
  return Array.from({ length: 7 }, (_, i) => {
    const time = now - (6 - i) * DAY;
    const key = dayKey(time);
    const format = (weekday) => new Date(time).toLocaleDateString("de-DE", { weekday, timeZone: "UTC" });
    return { key, name: format("long"), short: format("short"), learned: learned.has(key), today: i === 6 };
  });
}
