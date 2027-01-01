import { createContext, useContext, useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { Query } from "appwrite";
import { databases, APPWRITE_CONFIG, client } from "../services/appwrite";
import { cleanLessons, createDefaultProfile, mapProfileDocument } from "../services/profileData";
import * as profileApi from "../services/profileApi";
import { clearDemoAttempts, olympiadDemo } from "../services/olympiadDemo";
import { forgetUnsent } from "../utils/olympiadAnswers";
import { completeLesson as completeLessonOnServer } from "../services/lessonGenerator";
import { answeredToday } from "../utils/daily";
import { clearDraft } from "../utils/draft";
import { recordAnswers } from "../utils/practice";
import { categoryKey } from "../utils/labels";
import { isSignedOut, isTemporary } from "../utils/network";
import { dropUnsaved, hasArrived, heartsNow, keepUnsaved, readUnsaved } from "../utils/unsaved";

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

const FRESH_PROGRESS = {
  xp: 0, streak: 0, hearts: 3, level: 1, completedLessons: [], lastLessonDate: null, lastHeartRegen: null, daily: null, practice: {},
};

function getNextStreak(streak, lastLessonDate, today) {
  if (lastLessonDate === today) return streak;

  const yesterday = new Date(`${today}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return lastLessonDate === yesterday.toISOString().slice(0, 10) ? streak + 1 : 1;
}

// Abschluss im Demo-Modus: berechnet XP, Level, Streak, Herzen und den
// Lernverlauf-Eintrag aus dem aktuellen Profil, ohne externe Aufrufe.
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
  const userId = user?.$id;
  const activeUserId = useRef(userId);
  const userGeneration = useRef(0);
  useLayoutEffect(() => {
    activeUserId.current = userId;
    userGeneration.current += 1;
  }, [userId]);
  // Geschafft, aber noch nicht im Account: siehe utils/unsaved.js
  const [unsaved, setUnsaved] = useState([]);
  const loadedFor = useRef(undefined); // wessen Profil dasteht; null für Gäste
  const loads = useRef(0);
  // Was Gäste vor der Anmeldung geschafft haben. Nur im Arbeitsspeicher: Ohne Account
  // speichert die App nichts, nach dem Schließen des Tabs ist es weg.
  const guestLessons = useRef(new Map());
  const [guestCompleted, setGuestCompleted] = useState([]); // dasselbe zum Anzeigen, in der Form von completedLessons

  // -------------------------------------------------------------------------
  // Demo-Modus: Profil aus localStorage laden / speichern
  // -------------------------------------------------------------------------
  const loadDemoProfile = useCallback(() => {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const known = Object.entries(parsed ?? {}).filter(([, value]) => value != null);
        return { ...defaultProfile(), ...Object.fromEntries(known), completedLessons: cleanLessons(parsed?.completedLessons) };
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
  // Nach der Anmeldung: Lektionen aus der Zeit als Gast im Account speichern
  // -------------------------------------------------------------------------
  const adoptGuestLessons = useCallback(async (completed) => {
    const waiting = [...guestLessons.current.values()];
    guestLessons.current.clear();
    setGuestCompleted([]);
    const known = new Set(completed.map((e) => e.lessonId));
    let saved = false;
    for (const lesson of waiting) {
      if (known.has(lesson.lessonId)) continue;
      try {
        await completeLessonOnServer(lesson);
        saved = true;
      } catch (err) {
        // Beim nächsten Laden des Profils noch einmal versuchen.
        guestLessons.current.set(lesson.lessonId, lesson);
        console.warn("Lektion aus der Gastzeit konnte nicht gespeichert werden:", err?.message);
      }
    }
    return saved;
  }, []);

  /** Holt nach, was ohne Netz oder nach Ablauf der Sitzung liegen geblieben ist. */
  const deliverUnsaved = useCallback(async (id, completed) => {
    let saved = false;
    for (const item of readUnsaved(id)) {
      const { lesson } = item;
      try {
        // Noch einmal gemeldet, verlöre ein Abschluss von gestern sein Datum und seine XP.
        if (!hasArrived(item, completed)) {
          await completeLessonOnServer({ ...lesson, heartsRemaining: heartsNow(item) });
          saved = true;
        }
      } catch (err) {
        console.warn("Lektion konnte nicht nachgetragen werden:", err?.message);
        if (isTemporary(err) || isSignedOut(err)) break; // Beim nächsten Laden wieder.
      }
      dropUnsaved(id, lesson.lessonId);
      clearDraft(lesson.lessonId);
    }
    return saved;
  }, []);

  // -------------------------------------------------------------------------
  // Profil laden oder erstellen
  // -------------------------------------------------------------------------
  const loadProfile = useCallback(async () => {
    // Demo mode keeps a local profile even when no account is signed in.
    if (!isAppwriteConfigured()) {
      setProfile(loadDemoProfile());
      setLoading(false);
      return true;
    }

    const load = ++loads.current;
    const current = () => load === loads.current; // sonst hat sich inzwischen jemand ab- oder angemeldet
    if (!user) {
      loadedFor.current = null;
      setProfile(null);
      setUnsaved([]);
      setError(null);
      setLoading(false);
      return true;
    }

    try {
      // Nur beim ersten Mal: Wer mitten in einer Lektion ist, soll vom Auffrischen nichts merken.
      if (loadedFor.current !== user.$id) {
        loadedFor.current = undefined;
        setProfile(null);
        setLoading(true);
      }
      setUnsaved(readUnsaved(user.$id));
      const read = async () => {
        const response = await databases.listDocuments(
          APPWRITE_CONFIG.DATABASE_ID,
          PROFILE_COLLECTION_ID,
          [Query.equal("user_id", user.$id), Query.orderDesc("$createdAt")]
        );
        const doc = response.documents[0] ?? (await profileApi.ensureProfile(user.$id));
        return mapProfileDocument(doc, defaultProfile());
      };
      const loaded = await read();
      if (!current()) return false;
      loadedFor.current = user.$id;
      setProfile(loaded);
      setError(null);
      const adopted = await adoptGuestLessons(loaded.completedLessons);
      const delivered = await deliverUnsaved(user.$id, loaded.completedLessons);
      if (adopted || delivered) {
        const fresh = await read();
        if (current()) setProfile(fresh);
      }
      if (current()) setUnsaved(readUnsaved(user.$id));
      return true;
    } catch (err) {
      console.error("Fehler beim Laden des Profils:", err);
      // Ein schon geladenes Profil bleibt stehen. Gibt es keines, bleibt es leer: Ein Profil
      // mit 0 XP sähe aus, als wäre der ganze Fortschritt weg.
      if (current()) setError(isSignedOut(err) ? "signed-out" : "unreachable");
      return false;
    } finally {
      if (current()) setLoading(false);
    }
  }, [user, loadDemoProfile, adoptGuestLessons, deliverUnsaved]);

  useEffect(() => {
    const timer = setTimeout(() => loadProfile(), 0);
    return () => clearTimeout(timer);
  }, [loadProfile]);

  // -------------------------------------------------------------------------
  // Profil ändern: im Demo-Modus lokal, sonst über das Backend. Die App selbst
  // schreibt nie nach Appwrite, sie übernimmt das gespeicherte Dokument.
  // -------------------------------------------------------------------------
  // Immer vom neuesten Stand aus: Zwei Änderungen im selben Augenblick (falsche Antwort merken,
  // Herz verlieren) sähen sonst beide das alte Profil, und die zweite löschte die erste.
  const latest = useRef(null);
  useEffect(() => {
    latest.current = profile;
  }, [profile]);
  const saveLocal = useCallback((updates) => {
    const next = { ...latest.current, ...(typeof updates === "function" ? updates(latest.current) : updates) };
    latest.current = next;
    saveDemoProfile(next);
    setProfile(next);
  }, [saveDemoProfile]);

  // Antworten können spät kommen: Nach einem Kontowechsel gehören sie nicht mehr zum Profil, das dasteht.
  const mergeSaved = useCallback((doc, pick) => {
    const saved = mapProfileDocument(doc, defaultProfile());
    setProfile((prev) => (
      activeUserId.current === saved.userId && prev?.userId === saved.userId
        ? { ...prev, ...pick(saved) }
        : prev
    ));
  }, []);
  // Ohne practice: Das übernimmt recordPractice. Eine ältere Antwort (Herz verloren) nähme sonst
  // eine gerade gemerkte Übung wieder weg.
  const applyDocument = useCallback(
    (doc) => mergeSaved(doc, (saved) => {
      const rest = { ...saved };
      delete rest.practice;
      return rest;
    }),
    [mergeSaved]
  );

  // -------------------------------------------------------------------------
  // Herz verlieren
  // -------------------------------------------------------------------------
  const lossCount = useRef(0);
  const pendingLosses = useRef(Promise.resolve());
  const loseHeart = useCallback(async () => {
    if (!profile) return;
    if (isAppwriteConfigured() && profile.userId !== userId) return;
    const currentHearts = profile.hearts ?? 3;
    const newHearts = Math.max(0, currentHearts - 1);
    const existingRegenTime = Date.parse(profile.lastHeartRegen);
    const lastHeartRegen =
      currentHearts < 3 && Number.isFinite(existingRegenTime)
        ? profile.lastHeartRegen
        : new Date().toISOString();
    if (!isAppwriteConfigured()) {
      saveLocal({ hearts: newHearts, lastHeartRegen });
      return newHearts;
    }

    // Sofort zeigen, im Hintergrund speichern: Die Aufgabe wartet nicht auf das Backend.
    // Scheitert es, meldet spätestens der Lektionsabschluss den niedrigeren Stand.
    setProfile((prev) => ({ ...prev, hearts: newHearts, lastHeartRegen }));
    const loss = ++lossCount.current;
    const saved = profileApi.loseHeart(userId).then(
      (doc) => {
        // Nur die letzte Antwort zählt, sonst springt der Stand kurz zurück.
        if (loss === lossCount.current) applyDocument(doc);
      },
      (err) => console.warn("Herzverlust konnte nicht gespeichert werden:", err?.message)
    );
    pendingLosses.current = Promise.all([pendingLosses.current, saved]);
    return newHearts;
  }, [profile, userId, saveLocal, applyDocument]);

  // -------------------------------------------------------------------------
  // Herzen regenerieren (alle 30 Min 1 Herz, max 3)
  // -------------------------------------------------------------------------
  const regenerateHearts = useCallback(async () => {
    if (!profile) return;
    const now = Date.now();
    const currentHearts = profile.hearts ?? 3;
    if (currentHearts >= 3 && !profile.lastHeartRegen) return;
    if (isAppwriteConfigured()) {
      applyDocument(await profileApi.refillHearts(userId));
      return;
    }
    if (currentHearts >= 3) {
      saveLocal({ lastHeartRegen: null });
      return;
    }

    const lastRegen = Date.parse(profile.lastHeartRegen);
    if (!Number.isFinite(lastRegen)) {
      saveLocal({ lastHeartRegen: new Date(now).toISOString() });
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
    saveLocal({ hearts: newHearts, lastHeartRegen });
  }, [profile, userId, saveLocal, applyDocument]);

  // -------------------------------------------------------------------------
  // Fortschritt löschen, Einstellungen bleiben
  // -------------------------------------------------------------------------
  const pendingPractice = useRef(Promise.resolve());
  const resetProgress = useCallback(async () => {
    if (!profile) return;
    if (isAppwriteConfigured()) {
      // Sonst schriebe das Backend eine noch laufende Übung erst nach dem Löschen.
      await pendingPractice.current;
      mergeSaved(await profileApi.resetProgress(userId), (saved) => saved);
      dropUnsaved(userId);
      setUnsaved([]);
    } else {
      clearDemoAttempts();
      saveLocal(FRESH_PROGRESS);
    }
    forgetUnsent(isAppwriteConfigured() ? userId : olympiadDemo.owner);
  }, [profile, userId, saveLocal, mergeSaved]);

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
      if (!profile) {
        if (isAppwriteConfigured() && !userId) {
          guestLessons.current.set(lessonId, {
            lessonId, xpReward, score, heartsRemaining, lessonTitle, lessonCategory, timeSpentSeconds: timeSpent,
          });
          setGuestCompleted((list) => [
            ...list.filter((entry) => entry.lessonId !== lessonId),
            { lessonId, title: lessonTitle, category: lessonCategory, completedAt: new Date().toISOString() },
          ]);
        }
        return;
      }

      if (isAppwriteConfigured()) {
        // Sonst zählt das Backend denselben Fehler zweimal: heartsRemaining enthält ihn schon.
        await pendingLosses.current;
        const lesson = { lessonId, xpReward, score, heartsRemaining, lessonTitle, lessonCategory, timeSpentSeconds: timeSpent };
        let result;
        try {
          result = await completeLessonOnServer(lesson);
        } catch (err) {
          if (isTemporary(err) || isSignedOut(err)) {
            keepUnsaved(userId, lesson, profile.completedLessons.find((e) => e.lessonId === lessonId)?.completedAt);
            setUnsaved(readUnsaved(userId));
          }
          throw err;
        }
        dropUnsaved(userId, lessonId);
        if (!(await loadProfile())) {
          // Gespeichert ist es. Nur das Auffrischen ging schief, also die Antwort übernehmen.
          setProfile((prev) => prev && {
            ...prev,
            xp: result.xp ?? prev.xp,
            level: result.level ?? prev.level,
            streak: result.streak ?? prev.streak,
            completedLessons: result.lessonEntry
              ? [...prev.completedLessons.filter((e) => e.lessonId !== lessonId), result.lessonEntry]
              : prev.completedLessons,
          });
        }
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
      saveLocal(updates);

      return { newXp, newLevel, leveledUp, lessonEntry };
    },
    [profile, userId, saveLocal, loadProfile]
  );

  // -------------------------------------------------------------------------
  // Tagesaufgabe beantworten. Nur mit Account: Die Demo hat keine Ankreuzfragen.
  // -------------------------------------------------------------------------
  const answerDaily = useCallback(
    async (answer) => applyDocument(await profileApi.answerDaily(userId, answer)),
    [userId, applyDocument]
  );

  // -------------------------------------------------------------------------
  // Übung: falsche und richtige Antworten merken (utils/practice.js). Mit Account
  // übernimmt die App nur das Feld practice, sonst könnte eine späte Antwort
  // neuere Herzen oder XP überschreiben.
  // -------------------------------------------------------------------------
  const practiceSaves = useRef(0);
  const recordPractice = useCallback(async (answers) => {
    if (!profile) return;
    if (!isAppwriteConfigured()) {
      saveLocal((current) => ({ practice: recordAnswers(current.practice, answers) }));
      return;
    }
    if (profile.userId !== userId || activeUserId.current !== userId) return;
    const save = ++practiceSaves.current;
    const generation = userGeneration.current;
    // Nacheinander: Jede Anfrage schreibt das ganze Feld, zwei zugleich könnten einander überschreiben.
    const saving = pendingPractice.current.then(() => {
      if (activeUserId.current !== userId || userGeneration.current !== generation) return null;
      return profileApi.savePractice(userId, answers);
    });
    pendingPractice.current = Promise.allSettled([pendingPractice.current, saving]);
    const doc = await saving;
    // Nur die letzte Antwort zählt, sonst springt der Stand kurz zurück.
    if (doc && activeUserId.current === userId && userGeneration.current === generation && save === practiceSaves.current) {
      mergeSaved(doc, ({ practice }) => ({ practice }));
    }
  }, [profile, userId, saveLocal, mergeSaved]);

  // -------------------------------------------------------------------------
  // Olympiade-Aufgabe abgegeben: XP und Streak stehen schon fest. Mit Account
  // liefert sie das Backend als Profil, in der Demo rechnet die App.
  // -------------------------------------------------------------------------
  const recordProblem = useCallback(({ profile: saved, xpEarned }) => {
    if (saved) applyDocument(saved);
    if (isAppwriteConfigured() || !profile) return;
    const today = new Date().toISOString().slice(0, 10);
    const xp = (profile.xp || 0) + xpEarned;
    saveLocal({ xp, level: Math.floor(xp / 100) + 1, streak: getNextStreak(profile.streak || 0, profile.lastLessonDate, today), lastLessonDate: today });
  }, [profile, saveLocal, applyDocument]);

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
      const cat = typeof e === "string" ? null : categoryKey(e.category);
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
  // Tagesziel-Fortschritt
  // -------------------------------------------------------------------------
  const getDailyGoalProgress = useCallback(() => {
    if (!profile) return { current: 0, target: 50, pct: 0 };
    const target = profile.dailyGoal || 50;
    const today = new Date().toISOString().slice(0, 10);
    const todayXp = (profile.completedLessons || [])
      .filter((e) => typeof e !== "string" && e.completedAt && e.completedAt.slice(0, 10) === today)
      .reduce((sum, e) => sum + (e.xpEarned || 0), answeredToday(profile.daily)?.xp || 0);
    const pct = target > 0 ? Math.round(Math.min((todayXp / target) * 100, 100)) : 0;
    return { current: todayXp, target, pct };
  }, [profile]);

  // -------------------------------------------------------------------------
  // Einstellungen aktualisieren
  // -------------------------------------------------------------------------
  const updateSettings = useCallback(async (settings) => {
    if (!profile) return;
    const nextSettings = { ...(profile.settings || {}), ...settings };
    if (isAppwriteConfigured()) applyDocument(await profileApi.saveSettings(userId, settings));
    else saveLocal({ settings: nextSettings });
    return nextSettings;
  }, [profile, userId, saveLocal, applyDocument]);

  const value = {
    profile,
    guestCompleted,
    unsaved,
    loading,
    error,
    loseHeart,
    regenerateHearts,
    completeLesson,
    answerDaily,
    recordPractice,
    recordProblem,
    resetProgress,
    isLessonCompleted,
    getLessonResult,
    getAchievements,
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
