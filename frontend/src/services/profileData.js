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
    completed_lessons: profile.completedLessons,
    streak_freeze: profile.streakFreeze,
    daily_goal: profile.dailyGoal,
    is_admin: profile.isAdmin,
    settings: profile.settings,
  };
}

export function mapProfileDocument(doc, defaults) {
  const rawCompleted = doc.completed_lessons || [];
  const completedLessons = rawCompleted.map((entry) => {
    if (typeof entry === "string") {
      return {
        lessonId: entry,
        completedAt: doc.$createdAt || new Date().toISOString(),
      };
    }
    return entry;
  });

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
    settings: doc.settings || defaults.settings,
  };
}
