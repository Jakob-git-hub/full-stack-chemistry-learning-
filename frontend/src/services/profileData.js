export function createDefaultProfile(demoMode) {
  return {
    xp: 0,
    streak: 0,
    hearts: 3,
    level: 1,
    lastHeartRegen: null,
    lastLessonDate: null,
    completedLessons: [],
    streakFreeze: 0,
    dailyGoal: 50,
    daily: null,
    practice: {},
    settings: {
      sound: true,
      notifications: true,
      language: "de",
      demoMode,
    },
  };
}

function parseJsonAttribute(value, fallback) {
  if (value == null) return fallback;
  if (typeof value !== "string") return value; // already parsed (z.B. Legacy/Demo)
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

/** Lernverlauf ohne Einträge, mit denen niemand etwas anfangen kann. */
export const cleanLessons = (list) =>
  (Array.isArray(list) ? list : []).filter((entry) => (typeof entry === "string" ? entry : entry?.lessonId));

export function mapProfileDocument(doc, defaults) {
  const parsedCompleted = parseJsonAttribute(doc.completed_lessons, []);
  const completedLessons = cleanLessons(parsedCompleted).map((entry) => {
    if (typeof entry === "string") {
      return {
        lessonId: entry,
        completedAt: doc.$createdAt || new Date().toISOString(),
      };
    }
    return entry;
  });
  const daily = parseJsonAttribute(doc.daily, null); // Antwort auf die Tagesaufgabe, siehe utils/daily.js
  const parsedSettings = parseJsonAttribute(doc.settings, defaults.settings);
  const practice = parseJsonAttribute(doc.practice, {}); // Übungen, siehe utils/practice.js

  return {
    id: doc.$id,
    userId: doc.user_id,
    xp: doc.xp ?? 0,
    streak: doc.streak ?? 0,
    hearts: doc.hearts ?? defaults.hearts,
    level: doc.level ?? defaults.level,
    lastHeartRegen: doc.last_heart_regen || null,
    lastLessonDate: doc.last_lesson_date || null,
    streakFreeze: doc.streak_freeze ?? defaults.streakFreeze,
    dailyGoal: doc.daily_goal ?? defaults.dailyGoal,
    daily: daily && typeof daily === "object" ? daily : null,
    practice: practice && typeof practice === "object" && !Array.isArray(practice) ? practice : {},
    completedLessons,
    settings: parsedSettings && typeof parsedSettings === "object" ? { ...defaults.settings, ...parsedSettings } : defaults.settings,
  };
}
