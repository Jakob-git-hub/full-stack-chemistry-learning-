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
    isAdmin: false,
    settings: {
      sound: true,
      notifications: true,
      language: "de",
      demoMode,
    },
  };
}

export function createProfileDocument(userId, demoMode = false) {
  const profile = createDefaultProfile(demoMode);
  return {
    user_id: userId,
    xp: profile.xp,
    streak: profile.streak,
    hearts: profile.hearts,
    level: profile.level,
    // Text-Attribute in Appwrite: JSON serialisieren (siehe mapProfileDocument)
    completed_lessons: JSON.stringify(profile.completedLessons),
    streak_freeze: profile.streakFreeze,
    daily_goal: profile.dailyGoal,
    is_admin: profile.isAdmin,
    settings: JSON.stringify(profile.settings),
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

export function mapProfileDocument(doc, defaults) {
  const parsedCompleted = parseJsonAttribute(doc.completed_lessons, []);
  const rawCompleted = Array.isArray(parsedCompleted) ? parsedCompleted : [];
  const completedLessons = rawCompleted.map((entry) => {
    if (typeof entry === "string") {
      return {
        lessonId: entry,
        completedAt: doc.$createdAt || new Date().toISOString(),
      };
    }
    return entry;
  });
  const parsedSettings = parseJsonAttribute(doc.settings, defaults.settings);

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
    completedLessons,
    isAdmin: doc.is_admin ?? defaults.isAdmin,
    settings: parsedSettings && typeof parsedSettings === "object" ? { ...defaults.settings, ...parsedSettings } : defaults.settings,
  };
}
