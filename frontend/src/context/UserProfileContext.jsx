import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { Query, ID, Permission, Role } from "appwrite";
import { databases, APPWRITE_CONFIG, client } from "../services/appwrite";
import {
  createDefaultProfile,
  createProfileDocument,
  mapProfileDocument,
} from "../services/profileData";
import { completeLesson as completeLessonOnServer } from "../services/lessonGenerator";

// ---------------------------------------------------------------------------
// User Profile Context - speichert XP, Streak, Hearts, Level, Erfolge, Lernverlauf
// ---------------------------------------------------------------------------
const UserProfileContext = createContext(null);

const PROFILE_COLLECTION_ID = APPWRITE_CONFIG.PROFILES_COLLECTION_ID;
const DEMO_STORAGE_KEY = "chemvibe_demo_profile";

// Prüfe ob Appwrite konfiguriert ist (Project ID gesetzt)
const isAppwriteConfigured = () =>
  Boolean(client.config.project && client.config.project !== "");

// ---------------------------------------------------------------------------
// Standard-Profil (Demo-Modus / Neuanmeldung)
// ---------------------------------------------------------------------------
const defaultProfile = () => createDefaultProfile(!isAppwriteConfigured());

// ---------------------------------------------------------------------------
// Erfolge / Badges (Definition + Fortschritt berechnet aus Profil)
// ---------------------------------------------------------------------------
const ACHIEVEMENT_DEFINITIONS = [
  {
    id: "first-molecule",
    name: "Erstes Molekül",
    description: "Baue dein erstes Molekül erfolgreich auf.",
    icon: "🧪",
    category: "Chemie",
    criterion: { type: "lessons_completed", threshold: 1 },
  },
  {
    id: "organic-novice",
    name: "Organic Chemistry Novice",
    description: "Schließe 3 Lektionen der Kategorie Organische Chemie ab.",
    icon: "🌿",
    category: "Organische Chemie",
    criterion: { type: "category_completed", category: "Organic Chemistry", threshold: 3 },
  },
  {
    id: "streak-7",
    name: "7-Tage-Streak",
    description: "Halte einen Streak von 7 Tagen aufrecht.",
    icon: "🔥",
    category: "Streak",
    criterion: { type: "streak", threshold: 7 },
  },
  {
    id: "xp-100",
    name: "100 XP",
    description: "Sammle insgesamt 100 XP.",
    icon: "⚡",
    category: "XP",
    criterion: { type: "xp", threshold: 100 },
  },
  {
    id: "perfect-lesson",
    name: "Perfektionist",
    description: "Schließe eine Lektion mit 3 verbleibenden Herzen ab.",
    icon: "💎",
    category: "Herausforderung",
    criterion: { type: "perfect_lesson", threshold: 1 },
  },
];

function getNextStreak(streak, lastLessonDate, today) {
  if (lastLessonDate === today) return streak;

  const yesterday = new Date(`${today}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return lastLessonDate === yesterday.toISOString().slice(0, 10) ? streak + 1 : 1;
}

// Lokale Abschluss-Logik (Demo-Modus und Fallback bei nicht erreichbarem
// Backend): berechnet XP, Level, Streak, Herzen und den Lernverlauf-Eintrag
// aus dem aktuellen Profil, ohne externe Aufrufe. Wird sowohl im Demo-Zweig
// (mit Persistierung nach localStorage) als auch im Appwrite-Zweig (nur
// lokaler State) verwendet, damit die UI im Offline-Fall den Abschluss
// sofort widerspiegelt.
function computeLocalCompletion(
  profile,
  { lessonId, xpReward, score, heartsRemaining, lessonTitle, lessonCategory, timeSpent }
) {
  const completed = Array.isArray(profile?.completedLessons)
    ? profile.completedLessons
    : [];
  const entryId = (e) => (typeof e === "string" ? e : e?.lessonId);
  const already = completed.some((e) => entryId(e) === lessonId);
  const entry = {
    lessonId,
    title: lessonTitle,
    category: lessonCategory,
    completedAt: new Date().toISOString(),
    score,
    xpEarned: xpReward,
    heartsRemaining,
    timeSpentSeconds: timeSpent,
  };
  const updatedCompleted = already
    ? completed.map((e) => (entryId(e) === lessonId ? entry : e))
    : [...completed, entry];

  const replaced = completed.find((e) => entryId(e) === lessonId);
  const replacedXp =
    replaced && typeof replaced !== "string" ? Number(replaced.xpEarned) || 0 : 0;

  const prevXp = (profile?.xp || 0) - replacedXp;
  const prevLevel = Math.floor(prevXp / 100) + 1;
  const newXp = prevXp + xpReward;
  const newLevel = Math.floor(newXp / 100) + 1;
  const leveledUp = newLevel > prevLevel;

  const today = new Date().toISOString().slice(0, 10);
  const newStreak = getNextStreak(
    profile?.streak || 0,
    profile?.lastLessonDate,
    today
  );

  return {
    updates: {
      completedLessons: updatedCompleted,
      xp: newXp,
      level: newLevel,
      streak: newStreak,
      lastLessonDate: today,
      hearts: heartsRemaining,
    },
    lessonEntry: entry,
    newXp,
    newLevel,
    leveledUp,
  };
}

export function UserProfileProvider({ children, user }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // -------------------------------------------------------------------------
  // Demo-Modus: Profil aus localStorage laden / speichern
  // -------------------------------------------------------------------------
  const loadDemoProfile = useCallback(() => {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...defaultProfile(), ...parsed };
      }
    } catch (err) {
      console.warn("Konnte Demo-Profil nicht aus localStorage lesen:", err);
    }
    return defaultProfile();
  }, []);

  const saveDemoProfile = useCallback((p) => {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(p));
    } catch (err) {
      console.warn("Konnte Demo-Profil nicht in localStorage speichern:", err);
    }
  }, []);

  // -------------------------------------------------------------------------
  // Profil laden oder erstellen
  // -------------------------------------------------------------------------
  const loadProfile = useCallback(async () => {
    // Demo mode keeps a local profile even when no account is signed in.
    if (!isAppwriteConfigured()) {
      setProfile(loadDemoProfile());
      setLoading(false);
      return;
    }

    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const response = await databases.listDocuments(
        APPWRITE_CONFIG.DATABASE_ID,
        PROFILE_COLLECTION_ID,
        [Query.equal("user_id", user.$id), Query.orderDesc("$createdAt")]
      );

      if (response.documents.length > 0) {
        setProfile(mapProfileDocument(response.documents[0], defaultProfile()));
      } else {
        const newProfile = await databases.createDocument(
          APPWRITE_CONFIG.DATABASE_ID,
          PROFILE_COLLECTION_ID,
          ID.unique(),
          createProfileDocument(user.$id),
          [
            Permission.read(Role.user(user.$id)),
            Permission.update(Role.user(user.$id)),
            Permission.delete(Role.user(user.$id)),
          ]
        );
        setProfile({
          ...defaultProfile(),
          id: newProfile.$id,
          userId: newProfile.user_id,
        });
      }
      setError(null);
    } catch (err) {
      console.error("Fehler beim Laden des Profils:", err);
      setError("Profil konnte nicht geladen werden");
      // Letzten bekannten Zustand beibehalten statt auf Defaults zurückzusetzen,
      // damit Fortschritt (XP, Herzen, Streak, abgeschlossene Lektionen) bei
      // einem vorübergehenden Appwrite-Fehler nicht verloren geht.
      setProfile((prev) =>
        prev ??
        (isAppwriteConfigured() ? defaultProfile() : loadDemoProfile())
      );
    } finally {
      setLoading(false);
    }
  }, [user, loadDemoProfile]);

  useEffect(() => {
    const timer = setTimeout(() => loadProfile(), 0);
    return () => clearTimeout(timer);
  }, [loadProfile]);

  // -------------------------------------------------------------------------
  // Profil aktualisieren (Appwrite oder localStorage)
  // -------------------------------------------------------------------------
  const updateProfile = useCallback(async (updates) => {
    if (!profile) return null;

    const next = { ...profile, ...updates };

    // Demo-Modus: lokal speichern
    if (!isAppwriteConfigured()) {
      saveDemoProfile(next);
      setProfile(next);
      return next;
    }

    if (!profile.id) return null;

    try {
      const mapped = {};
      for (const [key, value] of Object.entries(updates)) {
        const dbKey =
          key === "completedLessons" ? "completed_lessons"
          : key === "lastHeartRegen" ? "last_heart_regen"
          : key === "lastLessonDate" ? "last_lesson_date"
          : key === "streakFreeze" ? "streak_freeze"
          : key === "dailyGoal" ? "daily_goal"
          : key === "settings" ? "settings"
          : key;
        // Text-Attribute in Appwrite: JSON serialisieren
        if (key === "completedLessons") mapped[dbKey] = JSON.stringify(value ?? []);
        else if (key === "settings") mapped[dbKey] = JSON.stringify(value ?? {});
        else mapped[dbKey] = value;
      }
      const updated = await databases.updateDocument(
        APPWRITE_CONFIG.DATABASE_ID,
        PROFILE_COLLECTION_ID,
        profile.id,
        mapped
      );
      setProfile((prev) => ({ ...prev, ...updates }));
      return updated;
    } catch (err) {
      console.error("Fehler beim Aktualisieren des Profils:", err);
      setError("Profil konnte nicht aktualisiert werden");
      throw err;
    }
  }, [profile, saveDemoProfile]);

  // -------------------------------------------------------------------------
  // XP hinzufügen + Level berechnen (Level = floor(XP / 100) + 1)
  // -------------------------------------------------------------------------
  const addXp = useCallback(async (amount) => {
    if (!profile) return;
    const newXp = (profile.xp || 0) + amount;
    const newLevel = Math.floor(newXp / 100) + 1;
    const leveledUp = newLevel > (profile.level || 1);
    await updateProfile({ xp: newXp, level: newLevel });
    return { newXp, newLevel, leveledUp };
  }, [profile, updateProfile]);

  // -------------------------------------------------------------------------
  // Streak erhöhen (einmal pro Kalendertag)
  // -------------------------------------------------------------------------
  const incrementStreak = useCallback(async () => {
    if (!profile) return;
    const today = new Date().toISOString().slice(0, 10);
    if (profile.lastLessonDate === today) {
      return; // Bereits heute erhöht
    }
    const newStreak = getNextStreak(profile.streak || 0, profile.lastLessonDate, today);
    await updateProfile({ streak: newStreak, lastLessonDate: today });
    return newStreak;
  }, [profile, updateProfile]);

  // -------------------------------------------------------------------------
  // Herz verlieren
  // -------------------------------------------------------------------------
  const loseHeart = useCallback(async () => {
    if (!profile) return;
    const currentHearts = profile.hearts ?? 3;
    const newHearts = Math.max(0, currentHearts - 1);
    const existingRegenTime = Date.parse(profile.lastHeartRegen);
    const lastHeartRegen =
      currentHearts < 3 && Number.isFinite(existingRegenTime)
        ? profile.lastHeartRegen
        : new Date().toISOString();
    await updateProfile({ hearts: newHearts, lastHeartRegen });
    return newHearts;
  }, [profile, updateProfile]);

  // -------------------------------------------------------------------------
  // Herzen regenerieren (alle 30 Min 1 Herz, max 3)
  // -------------------------------------------------------------------------
  const regenerateHearts = useCallback(async () => {
    if (!profile) return;
    const now = Date.now();
    const currentHearts = profile.hearts ?? 3;
    if (currentHearts >= 3) {
      if (profile.lastHeartRegen) {
        await updateProfile({ lastHeartRegen: null });
      }
      return;
    }

    const lastRegen = Date.parse(profile.lastHeartRegen);
    if (!Number.isFinite(lastRegen)) {
      await updateProfile({ lastHeartRegen: new Date(now).toISOString() });
      return;
    }

    const regenInterval = 30 * 60 * 1000;
    const heartsToAdd = Math.floor((now - lastRegen) / regenInterval);
    if (heartsToAdd <= 0) return;

    const newHearts = Math.min(3, currentHearts + heartsToAdd);
    const lastHeartRegen =
      newHearts >= 3
        ? null
        : new Date(lastRegen + heartsToAdd * regenInterval).toISOString();
    await updateProfile({ hearts: newHearts, lastHeartRegen });
  }, [profile, updateProfile]);

  // -------------------------------------------------------------------------
  // Lektion als abgeschlossen markieren (Objekt-Format mit Score/XP/Hearts)
  // -------------------------------------------------------------------------
  const completeLesson = useCallback(
    async (
      lessonId,
      xpReward = 30,
      score = 100,
      heartsRemaining = 3,
      lessonTitle = "",
      lessonCategory = "",
      timeSpent = null
    ) => {
      if (!profile) return;

      if (isAppwriteConfigured()) {
        const result = await completeLessonOnServer({
          lessonId,
          xpReward,
          score,
          heartsRemaining,
          lessonTitle,
          lessonCategory,
          timeSpentSeconds: timeSpent,
        });
        if (result?.offline) {
          // Backend war nicht erreichbar: Abschluss nur lokal spiegeln, damit
          // die UI XP/Level/Streak/Herzen/Lernverlauf zeigt. Es wird bewusst
          // NICHT nach Appwrite geschrieben – das Backend ist die Quelle der
          // Wahrheit; der lokale Stand wird beim nächsten erfolgreichen
          // loadProfile() überschrieben.
          const local = computeLocalCompletion(profile, {
            lessonId,
            xpReward,
            score,
            heartsRemaining,
            lessonTitle,
            lessonCategory,
            timeSpent,
          });
          setProfile((prev) => {
            const next = { ...(prev || profile), ...local.updates };
            // Offline-Fortschritt in localStorage sichern, damit er einen
            // Reload übersteht, solange das Backend nicht erreichbar ist
            // (Issue #127).
            try {
              localStorage.setItem(
                "chemvibe_offline_profile",
                JSON.stringify(next)
              );
            } catch (err) {
              console.warn("Konnte Offline-Fortschritt nicht speichern:", err);
            }
            return next;
          });
          // Wenn Appwrite konfiguriert ist (Backend aber nicht erreichbar),
          // den Fortschritt direkt in Appwrite schreiben, damit er über
          // Login/Logout hinweg persistiert bleibt (Issue #127).
          if (isAppwriteConfigured() && profile.id) {
            try {
              await updateProfile({
                completedLessons: local.updates.completedLessons,
                xp: local.updates.xp,
                level: local.updates.level,
                streak: local.updates.streak,
                lastLessonDate: local.updates.lastLessonDate,
                hearts: local.updates.hearts,
              });
            } catch (err) {
              console.warn(
                "Konnte Offline-Fortschritt nicht in Appwrite speichern:",
                err
              );
            }
          }
          return {
            newXp: local.newXp,
            newLevel: local.newLevel,
            leveledUp: local.leveledUp,
            lessonEntry: result.lessonEntry ?? local.lessonEntry,
            offline: true,
          };
        }
        // Herzen mit dem Server-Ergebnis synchronisieren, damit die UI sofort
        // den aktuellen Herzstand anzeigt und nichts beim Reload verloren geht.
        if (result?.lessonEntry?.heartsRemaining != null) {
          await updateProfile({ hearts: result.lessonEntry.heartsRemaining });
        }
        await loadProfile();
        return {
          newXp: result.xp,
          newLevel: result.level,
          leveledUp: result.leveledUp,
          lessonEntry: result.lessonEntry,
        };
      }

      // Ein einziger lokaler Schreibvorgang mit allen Feldern auf einmal
      // (vermeidet mehrere Zwischenzustände und spiegelt XP/Level/Streak/
      // Herzen/Lernverlauf ins Demo-Profil).
      const { updates, lessonEntry, newXp, newLevel, leveledUp } =
        computeLocalCompletion(profile, {
          lessonId,
          xpReward,
          score,
          heartsRemaining,
          lessonTitle,
          lessonCategory,
          timeSpent,
        });
      await updateProfile(updates);

      return { newXp, newLevel, leveledUp, lessonEntry };
    },
    [profile, updateProfile, loadProfile]
  );

  // -------------------------------------------------------------------------
  // Prüfen ob Lektion abgeschlossen (rückwärtskompatibel zu String-Array)
  // -------------------------------------------------------------------------
  const isLessonCompleted = useCallback((lessonId) => {
    if (!profile) return false;
    return (profile.completedLessons || []).some(
      (e) => (typeof e === "string" ? e : e.lessonId) === lessonId
    );
  }, [profile]);

  // -------------------------------------------------------------------------
  // Ergebnis einer abgeschlossenen Lektion abrufen
  // -------------------------------------------------------------------------
  const getLessonResult = useCallback((lessonId) => {
    if (!profile) return null;
    return (profile.completedLessons || []).find(
      (e) => (typeof e === "string" ? e : e.lessonId) === lessonId
    );
  }, [profile]);

  // -------------------------------------------------------------------------
  // Alle Erfolge mit Fortschritt berechnen
  // -------------------------------------------------------------------------
  const getAchievements = useCallback(() => {
    if (!profile) return [];
    const completed = profile.completedLessons || [];
    const completedCount = completed.length;
    const xp = profile.xp || 0;
    const streak = profile.streak || 0;

    const categoryCounts = {};
    let perfectLessons = 0;
    completed.forEach((e) => {
      const cat = typeof e === "string" ? null : e.category;
      if (cat) categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
      if (typeof e !== "string" && (e.heartsRemaining || 0) >= 3) perfectLessons++;
    });

    return ACHIEVEMENT_DEFINITIONS.map((def) => {
      let progress = 0;
      let maxProgress = def.criterion.threshold;
      let unlocked = false;

      switch (def.criterion.type) {
        case "lessons_completed":
          progress = Math.min(completedCount, def.criterion.threshold);
          unlocked = completedCount >= def.criterion.threshold;
          break;
        case "category_completed":
          progress = Math.min(categoryCounts[def.criterion.category] || 0, def.criterion.threshold);
          unlocked = (categoryCounts[def.criterion.category] || 0) >= def.criterion.threshold;
          break;
        case "streak":
          progress = Math.min(streak, def.criterion.threshold);
          unlocked = streak >= def.criterion.threshold;
          break;
        case "xp":
          progress = Math.min(xp, def.criterion.threshold);
          unlocked = xp >= def.criterion.threshold;
          break;
        case "perfect_lesson":
          progress = Math.min(perfectLessons, def.criterion.threshold);
          unlocked = perfectLessons >= def.criterion.threshold;
          break;
        default:
          progress = 0;
          unlocked = false;
      }

      return {
        ...def,
        unlocked,
        progress,
        maxProgress,
      };
    });
  }, [profile]);

  // -------------------------------------------------------------------------
  // Streak Freeze aktivieren (schützt Streak bei verpasstem Tag)
  // -------------------------------------------------------------------------
  const activateStreakFreeze = useCallback(async () => {
    if (!profile) return;
    if ((profile.streakFreeze || 0) > 0) {
      await updateProfile({ streakFreeze: (profile.streakFreeze || 0) - 1 });
    }
  }, [profile, updateProfile]);

  // -------------------------------------------------------------------------
  // Tagesziel-Fortschritt
  // -------------------------------------------------------------------------
  const getDailyGoalProgress = useCallback(() => {
    if (!profile) return { current: 0, target: 50, pct: 0 };
    const target = profile.dailyGoal || 50;
    const today = new Date().toISOString().slice(0, 10);
    const todayXp = (profile.completedLessons || [])
      .filter((e) => typeof e !== "string" && e.completedAt && e.completedAt.slice(0, 10) === today)
      .reduce((sum, e) => sum + (e.xpEarned || 0), 0);
    const pct = target > 0 ? Math.round(Math.min((todayXp / target) * 100, 100)) : 0;
    return { current: todayXp, target, pct };
  }, [profile]);

  // -------------------------------------------------------------------------
  // Einstellungen aktualisieren
  // -------------------------------------------------------------------------
  const updateSettings = useCallback(async (settings) => {
    if (!profile) return;
    const nextSettings = { ...(profile.settings || {}), ...settings };
    await updateProfile({ settings: nextSettings });
    return nextSettings;
  }, [profile, updateProfile]);

  const value = {
    profile,
    loading,
    error,
    addXp,
    incrementStreak,
    loseHeart,
    regenerateHearts,
    completeLesson,
    updateProfile,
    isLessonCompleted,
    getLessonResult,
    getAchievements,
    activateStreakFreeze,
    getDailyGoalProgress,
    updateSettings,
    refresh: loadProfile,
  };

  return (
    <UserProfileContext.Provider value={value}>
      {children}
    </UserProfileContext.Provider>
  );
}

export function useUserProfile() {
  const context = useContext(UserProfileContext);
  if (!context) {
    throw new Error("useUserProfile muss innerhalb eines UserProfileProvider verwendet werden");
  }
  return context;
}
