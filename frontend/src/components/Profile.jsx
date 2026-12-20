import { useState, useCallback, useEffect, useMemo } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import LessonHistory from "./LessonHistory";
import AchievementBadge from "./AchievementBadge";
import XPBar from "./XPBar";
import LoadingScreen from "./LoadingScreen";
import { formatDate } from "../utils/formatUtils";
import StatCard from "./StatCard";

// ---------------------------------------------------------------------------
// Profil-Bereich (Übersicht, Verlauf, Erfolge, Einstellungen)
// ---------------------------------------------------------------------------
export default function Profile({ allLessons = [], onRetryLesson, onBack, initialTab }) {
  const {
    profile,
    loading,
    getAchievements,
    getDailyGoalProgress,
    regenerateHearts,
    updateSettings,
    updateProfile,
  } = useUserProfile();

  const [tab, setTab] = useState(initialTab || "overview");
  const [settings, setSettings] = useState({
    sound: true,
    notifications: true,
    language: "de",
    demoMode: true,
    theme: "warm",
  });
  const [resetConfirm, setResetConfirm] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (profile) {
      const id = requestAnimationFrame(() => {
        setSettings((prev) => ({ ...prev, ...(profile.settings || {}) }));
      });
      return () => cancelAnimationFrame(id);
    }
  }, [profile]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleToggleDemo = useCallback(async () => {
    await updateSettings({ demoMode: !settings.demoMode });
    setSettings((prev) => ({ ...prev, demoMode: !prev.demoMode }));
  }, [settings.demoMode, updateSettings]);

  const handleSettingChange = useCallback((key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    updateSettings({ [key]: value });
  }, [updateSettings]);

  const handleExport = useCallback(() => {
    const data = {
      app: "ChemVibe",
      exportedAt: new Date().toISOString(),
      profile: { ...profile, settings },
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chemvibe-profil-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast({ message: "Profil wurde exportiert", type: "success" });
  }, [profile, settings]);

  const handleReset = useCallback(async () => {
    if (!profile) return;
    await updateProfile({
      xp: 0,
      streak: 0,
      hearts: 3,
      level: 1,
      completedLessons: [],
    });
    setResetConfirm(false);
    setToast({ message: "Fortschritt wurde zurückgesetzt", type: "success" });
  }, [profile, updateProfile]);

  // Memoisiert: Erfolge werden nur neu berechnet, wenn sich das Profil ändert.
  // Muss vor allen fruehen Rueckgaben stehen (Regeln der Hooks).
  const achievements = useMemo(() => getAchievements(), [getAchievements]);

  if (loading) {
    return <LoadingScreen message="Lade Profil..." />;
  }

  if (!profile) return null;

  const xp = profile.xp ?? 0;
  const level = profile.level ?? 1;
  const streak = profile.streak ?? 0;
  const hearts = profile.hearts ?? 3;
  const completedLessons = profile.completedLessons ?? [];
  const completedCount = completedLessons.length;
  const totalXpEarned = completedLessons.reduce(
    (sum, e) => sum + (typeof e === "string" ? 0 : e.xpEarned || 0),
    0
  );
  const dailyGoal = getDailyGoalProgress();

  const initials = (profile.userId || "U")
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "U";

  const recentActivity = completedLessons
    .filter((e) => typeof e !== "string" && e.completedAt)
    .sort((a, b) => (b.completedAt || "").localeCompare(a.completedAt || ""))
    .slice(0, 5);

  const getUnlockDate = (achievement) => {
    const completed = completedLessons
      .filter((e) => typeof e !== "string" && e.completedAt)
      .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
    if (completed.length === 0 || !achievement.criterion) return null;
    const { type, threshold } = achievement.criterion;
    switch (type) {
      case "lessons_completed":
        return completed[threshold - 1]?.completedAt || null;
      case "category_completed": {
        const cat = completed.filter(
          (e) => e.category === achievement.criterion.category
        );
        return cat[threshold - 1]?.completedAt || null;
      }
      case "perfect_lesson": {
        const perfect = completed.filter((e) => (e.heartsRemaining || 0) >= 3);
        return perfect[0]?.completedAt || null;
      }
      case "xp": {
        let sum = 0;
        for (const entry of completed) {
          sum += entry.xpEarned || 0;
          if (sum >= threshold) return entry.completedAt;
        }
        return null;
      }
      case "streak":
        return profile.lastLessonDate || null;
      default:
        return null;
    }
  };

  const tabs = [
    { id: "overview", label: "Übersicht", icon: "user" },
    { id: "history", label: "Verlauf", icon: "history" },
    { id: "badges", label: "Erfolge", icon: "badge" },
    { id: "settings", label: "Einstellungen", icon: "settings" },
  ];

  const heartsRegenMinutes = 30;

  // -------------------------------------------------------------------------
  // Design-Thema (warme Pastell-Farbtöne)
  // -------------------------------------------------------------------------
  const THEME_ACCENTS = {
    warm: "amber",
    rose: "rose",
    indigo: "indigo",
    emerald: "emerald",
  };
  const accent = THEME_ACCENTS[settings.theme] || "amber";
  const theme = {
    gradient: `bg-gradient-to-br from-[var(--chemvibe-${accent})] to-[var(--chemvibe-${accent}-soft)]`,
    button: `bg-[var(--chemvibe-${accent})] text-white border-[var(--chemvibe-${accent})]`,
    tab: `bg-[var(--chemvibe-${accent})] text-white`,
  };

  return (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-2.5 rounded-xl border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)] shadow-[var(--chemvibe-shadow)]">
          {toast.type === "success" && (
            <span className="text-[var(--chemvibe-emerald)]"><Icon name="check" size={16} /></span>
          )}
          {toast.type === "error" && (
            <span className="text-[var(--chemvibe-rose)]"><Icon name="alert" size={16} /></span>
          )}
          <p className="text-sm font-medium">{toast.message}</p>
        </div>
      )}
      <header className="bg-[var(--chemvibe-card)] backdrop-blur border-b border-[var(--chemvibe-border)] sticky top-0 z-40 shadow-[var(--chemvibe-shadow)]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-xl bg-[var(--chemvibe-bg-secondary)] hover:bg-[var(--chemvibe-muted-soft)] flex items-center justify-center text-[var(--chemvibe-ink-secondary)]"
            title="Zurück zum Lernpfad"
          >
            <Icon name="arrow-left" size={18} />
          </button>
          <div className="flex items-center gap-2">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-lg ${theme.gradient}`}>
              {initials}
            </div>
            <div>
              <h1 className="font-bold text-sm text-[var(--chemvibe-ink)]">ChemVibe</h1>
              <p className="text-xs text-[var(--chemvibe-muted)]">Profil & Fortschritt</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[var(--chemvibe-rose)] font-bold text-sm flex items-center gap-1">
              <Icon name="heart" size={14} /> {hearts}
            </span>
            <span className="text-[var(--chemvibe-amber)] font-bold text-sm flex items-center gap-1">
              <Icon name="zap" size={14} /> {xp}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10 sm:px-4 sm:py-16">
        {/* Tab-Navigation */}
        <div className="flex overflow-x-auto gap-1 border-b border-[var(--chemvibe-border)] mb-8 pb-2 -mx-6 sm:-mx-0 scrollbar-hide">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-shrink-0 flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium transition-all ${
                tab === t.id
                  ? theme.tab
                  : "text-[var(--chemvibe-muted)] hover:bg-[var(--chemvibe-bg-secondary)] hover:text-[var(--chemvibe-ink)]"
              }`}
            >
              <Icon name={t.icon} size={16} />
              {t.label}
            </button>
          ))}
        </div>

        {/* ============ ÜBERSICHT ============ */}
        {tab === "overview" && (
          <div className="space-y-8">
            {/* Profil-Karte */}
            <div className="bg-[var(--chemvibe-card)] rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] p-6 sm:p-8 shadow-[var(--chemvibe-shadow)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 mb-8">
                <div className="flex flex-col items-center gap-4">
                  <div className={`w-16 h-16 rounded-[var(--chemvibe-radius-lg)] flex items-center justify-center text-white font-bold text-2xl ${theme.gradient}`}>
                    {initials}
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-[var(--chemvibe-ink)]">{profile.userId || "ChemVibe-Nutzer"}</h2>
                    <p className="text-[var(--chemvibe-indigo)] font-semibold text-sm">Level {level}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-right hidden sm:block">
                  <div className="text-center">
                    <p className="text-xs text-[var(--chemvibe-muted-soft)] uppercase tracking-wider">XP</p>
                    <p className="text-2xl font-bold text-[var(--chemvibe-ink)]">{xp}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-[var(--chemvibe-muted-soft)] uppercase tracking-wider">Streak</p>
                    <p className="text-2xl font-bold text-[var(--chemvibe-amber)] flex items-center justify-end gap-1">
                      <Icon name="flame" size={22} /> {streak}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-[var(--chemvibe-muted-soft)] uppercase tracking-wider">Leben</p>
                    <p className="text-2xl font-bold text-[var(--chemvibe-rose)] flex items-center justify-end gap-1">
                      <Icon name="heart" size={22} /> {hearts}
                    </p>
                  </div>
                </div>
              </div>

              {/* XP-Bar */}
              <XPBar level={level} xp={xp} />

              {/* Tagesziel */}
              <div className="mt-6 p-5 rounded-[var(--chemvibe-radius-lg)] bg-[var(--chemvibe-amber-soft)] border border-[var(--chemvibe-amber-soft)]">
                <div className="flex items-center gap-3 mb-3">
                  <Icon name="target" size={24} className="text-[var(--chemvibe-amber)]" />
                  <h3 className="font-bold text-[var(--chemvibe-ink)]">Tagesziel</h3>
                </div>
                <div className="w-full bg-[var(--chemvibe-bg-secondary)] rounded-full h-2.5 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[var(--chemvibe-amber)] to-[var(--chemvibe-rose)] transition-all duration-1000"
                    style={{ width: `${dailyGoal.pct}%` }}
                  ></div>
                </div>
                <div className="flex justify-between text-xs text-[var(--chemvibe-muted)] mt-1">
                  <span>{dailyGoal.current} / {dailyGoal.target} XP heute</span>
                  <span>{dailyGoal.pct}%</span>
                </div>
              </div>

              {/* Kurz-Statistiken */}
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <StatCard label="Abgeschlossene Lektionen" value={completedCount} icon="book" />
                <StatCard label="Gesamt-XP" value={totalXpEarned} icon="zap" />
                <StatCard label="Aktueller Streak" value={streak} icon="flame" />
                <StatCard label="Verbleibende Leben" value={hearts} icon="heart" />
              </div>

              {/* Letzte Aktivität */}
              <div className="mt-8">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-[var(--chemvibe-ink)]">Letzte Aktivität</h3>
                  <button
                    onClick={() => setTab("history")}
                    className="text-xs font-semibold text-[var(--chemvibe-indigo)] hover:text-[var(--chemvibe-indigo)]/90"
                  >
                    Verlauf anzeigen
                    <Icon name="arrow-right" size={12} className="ml-1" />
                  </button>
                </div>
                {recentActivity.length === 0 ? (
                  <div className="bg-[var(--chemvibe-bg-secondary)] rounded-[var(--chemvibe-radius-lg)] p-8 text-center border border-[var(--chemvibe-border)]">
                    <Icon name="book" size={40} className="mx-auto mb-3 text-[var(--chemvibe-muted)]" />
                    <p className="text-[var(--chemvibe-muted)] text-sm">
                      Noch keine Aktivitäten. Schließe deine erste Lektion ab!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentActivity.map((entry) => {
                      const scoreColor =
                        entry.score >= 80
                          ? {
                              bg: "bg-[var(--chemvibe-emerald-soft)]",
                              text: "text-[var(--chemvibe-emerald)]",
                              border: "border-[var(--chemvibe-emerald-soft)]",
                            }
                          : {
                              bg: "bg-[var(--chemvibe-amber-soft)]",
                              text: "text-[var(--chemvibe-amber)]",
                              border: "border-[var(--chemvibe-amber-soft)]",
                            };
                      return (
                        <div
                          key={entry.lessonId}
                          className="flex items-center justify-between gap-4 px-4 py-3 rounded-[var(--chemvibe-radius-lg)] bg-[var(--chemvibe-card)] border border-[var(--chemvibe-border)] shadow-[var(--chemvibe-shadow)]"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-[var(--chemvibe-ink)] truncate">
                              {entry.title || "Lektion"}
                            </p>
                            <p className="text-xs text-[var(--chemvibe-muted)] truncate">
                              {entry.category || "—"} • {formatDate(entry.completedAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${scoreColor.bg} ${scoreColor.text} ${scoreColor.border}`}
                            >
                              {entry.score} Punkte
                            </span>
                            <span className="text-xs font-bold text-[var(--chemvibe-indigo)]">
                              +{entry.xpEarned} XP
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Herzen-Regen-Timer */}
            <div className="bg-[var(--chemvibe-card)] rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] shadow-[var(--chemvibe-shadow)] p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-4">
                <Icon name="timer" size={20} className="text-[var(--chemvibe-muted)]" />
                <h3 className="font-bold text-[var(--chemvibe-ink)]">Leben regenerieren</h3>
              </div>
              <p className="text-[var(--chemvibe-ink-secondary)] mb-4">
                Deine Leben regenerieren sich automatisch alle {heartsRegenMinutes} Minuten (max. 3).
              </p>
              <button
                onClick={regenerateHearts}
                className="px-5 py-2.5 rounded-xl font-semibold bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] border border-[var(--chemvibe-indigo-soft)] hover:bg-[var(--chemvibe-indigo)] hover:text-white transition"
              >
                <Icon name="refresh" size={16} className="mr-2" /> Jetzt prüfen
              </button>
              {hearts < 3 && (
                <p className="mt-3 text-xs text-[var(--chemvibe-muted)] italic">
                  Tipp: Nach {heartsRegenMinutes} Minuten ohne Lektion erhältst du ein neues Leben.
                </p>
              )}
            </div>
          </div>
        )}

        {/* ============ VERLAUF ============ */}
        {tab === "history" && (
          <LessonHistory allLessons={allLessons} onRetry={onRetryLesson} />
        )}

        {/* ============ ERFOLGE ============ */}
        {tab === "badges" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-[var(--chemvibe-ink)]">Erfolge & Badges</h2>
                <p className="text-[var(--chemvibe-muted)]">
                  Sammle Erfolge für deine Lernfortschritte.
                </p>
              </div>
              <div className="flex items-center gap-2 bg-[var(--chemvibe-indigo-soft)] px-4 py-2 rounded-xl border border-[var(--chemvibe-indigo-soft)]">
                <span className="text-[var(--chemvibe-indigo)] font-bold">
                  {achievements.filter((a) => a.unlocked).length}
                </span>
                <span className="text-[var(--chemvibe-muted)] text-sm">/ {achievements.length}</span>
                <span className="text-xs text-[var(--chemvibe-muted)]">freigeschaltet</span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {achievements.map((achievement) => (
                <AchievementBadge
                  key={achievement.id}
                  achievement={achievement}
                  unlockedAt={getUnlockDate(achievement)}
                />
              ))}
            </div>
            {achievements.length === 0 && (
              <div className="text-center py-20">
                <p className="text-[var(--chemvibe-muted)]">Keine Erfolge verfügbar.</p>
              </div>
            )}
          </div>
        )}

        {/* ============ EINSTELLUNGEN ============ */}
        {tab === "settings" && (
          <div className="space-y-8">
            <div className="bg-[var(--chemvibe-card)] rounded-[var(--chemvibe-radius-lg)] shadow-[var(--chemvibe-shadow-hover)] border border-[var(--chemvibe-border)] p-6 sm:p-8">
              <h2 className="text-2xl font-bold text-[var(--chemvibe-ink)] mb-6">Einstellungen</h2>

              {/* Appwrite / Demo-Modus */}
              <div className="p-5 sm:p-6 rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-bg-secondary)] mb-6">
                <h3 className="font-bold text-[var(--chemvibe-ink)] mb-2">Appwrite-Verbindung</h3>
                <p className="text-sm text-[var(--chemvibe-ink-secondary)] mb-3">
                  Demo-Modus ist {settings.demoMode ? "aktiv" : "inaktiv"}. Im Demo-Modus werden
                  Fortschritte lokal im Browser gespeichert.
                </p>
                <button
                  onClick={handleToggleDemo}
                  className={`px-5 py-2.5 rounded-xl font-semibold transition-all ${settings.demoMode ? "bg-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)] border border-[var(--chemvibe-rose-soft)] hover:bg-[var(--chemvibe-rose)]/10" : "bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] border border-[var(--chemvibe-indigo-soft)] hover:bg-[var(--chemvibe-indigo)]/10"}`}
                >
                  {settings.demoMode ? "Zum Appwrite-Modus wechseln" : "Zum Demo-Modus wechseln"}
                </button>
                <p className="mt-2 text-xs text-[var(--chemvibe-muted)] italic">
                  Hinweis: Ein Wechsel erfordert eine neu konfigurierte Appwrite-Instanz.
                </p>
              </div>

              {/* Erscheinungsbild */}
              <div className="p-5 sm:p-6 rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-bg-secondary)] mb-6">
                <h3 className="font-bold text-[var(--chemvibe-ink)] mb-3">Erscheinungsbild</h3>
                <p className="text-sm text-[var(--chemvibe-ink-secondary)] mb-4">
                  Wähle deinen Lieblings-Farbton für die App.
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: "warm", label: "Bernstein", accent: "amber", icon: "sun" },
                    { id: "rose", label: "Rose", accent: "rose", icon: "flower" },
                    { id: "indigo", label: "Indigo", accent: "indigo", icon: "moon" },
                    { id: "emerald", label: "Emerald", accent: "emerald", icon: "leaf" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => handleSettingChange("theme", t.id)}
                      className={`flex flex-col items-center gap-1.5 px-3 py-3 rounded-xl border text-sm font-medium transition-all ${
                        settings.theme === t.id ? theme.button : "bg-[var(--chemvibe-bg-secondary)] text-[var(--chemvibe-muted)] border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-muted-soft)] hover:text-[var(--chemvibe-ink)]"
                      }`}
                    >
                      <Icon name={t.icon} size={20} className={`text-[var(--chemvibe-${t.accent})]`} />
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Einstellungen */}
              <div className="p-5 sm:p-6 rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-bg-secondary)] mb-6">
                <h3 className="font-bold text-[var(--chemvibe-ink)] mb-3">App-Einstellungen</h3>
                <div className="space-y-3">
                  <SettingRow
                    label="Sound"
                    description="Töne und Feedback aktivieren"
                    checked={settings.sound}
                    onChange={(v) => handleSettingChange("sound", v)}
                  />
                  <SettingRow
                    label="Benachrichtigungen"
                    description="Erinnerungen an tägliches Lernen"
                    checked={settings.notifications}
                    onChange={(v) => handleSettingChange("notifications", v)}
                  />
                  <SettingRow
                    label="Sprache"
                    description="Anzeigesprache der App"
                    checked={settings.language === "de"}
                    onChange={(v) => handleSettingChange("language", v ? "de" : "en")}
                  />
                </div>
              </div>

              {/* Daten */}
              <div className="p-5 sm:p-6 rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-bg-secondary)]">
                <h3 className="font-bold text-[var(--chemvibe-ink)] mb-3">Daten</h3>
                <div className="space-y-3">
                  <button
                    onClick={handleExport}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)] font-semibold hover:bg-[var(--chemvibe-bg-secondary)] transition"
                  >
                    <Icon name="download" size={16} /> Profil exportieren
                  </button>
                  {resetConfirm ? (
                    <div className="bg-[var(--chemvibe-rose-soft)] border border-[var(--chemvibe-rose-soft)] rounded-[var(--chemvibe-radius)] p-4">
                      <p className="text-sm text-[var(--chemvibe-rose)] mb-4">
                        Wirklich alles zurücksetzen? XP, Lernverlauf und Erfolge werden gelöscht.
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={handleReset}
                          className="flex-1 px-4 py-2.5 rounded-xl bg-[var(--chemvibe-rose)] text-white font-semibold hover:bg-[var(--chemvibe-rose)]/90 transition"
                        >
                          Ja, zurücksetzen
                        </button>
                        <button
                          onClick={() => setResetConfirm(false)}
                          className="px-4 py-2.5 rounded-xl bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)] border border-[var(--chemvibe-border)] font-semibold hover:bg-[var(--chemvibe-bg-secondary)] transition"
                        >
                          Abbrechen
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setResetConfirm(true)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[var(--chemvibe-rose-soft)] bg-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)] font-semibold hover:bg-[var(--chemvibe-rose)]/10 transition"
                    >
                      <Icon name="trash" size={16} /> Fortschritt zurücksetzen
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kleine Statistik-Karte
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Einstellungs-Zeile (Toggle)
// ---------------------------------------------------------------------------
function SettingRow({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="font-semibold text-[var(--chemvibe-ink)]">{label}</p>
        <p className="text-xs text-[var(--chemvibe-muted)]">{description}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        className="relative inline-flex w-11 h-6 shrink-0 rounded-full border border-[var(--chemvibe-muted-soft)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--chemvibe-indigo)]"
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-[var(--chemvibe-card)] shadow transform ring-0 transition ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline SVG Icon (replaces emojis / arrow chars)
// ---------------------------------------------------------------------------
const ICONS = {
  user: `<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 3v20M12 3v20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  history: `<path d="M12 2V4M12 20V22M4.93 4.93l2.82 2.82M16.25 4.93l-2.82 2.82M4.93 19.07l2.82-2.82M16.25 19.07l-2.82-2.82" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  badge: `<path d="M23 13a10 10 0 0 1-3.16 1.92 9.9 9.9 0 0 1-1.92 3.16A10.01 10.01 0 0 1 3 13a9.94 9.94 0 0 1 5.08-8.13 9.94 9.94 0 0 1 8.13 5.08A10.02 10.02 0 0 1 23 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 10v10M12 10v10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  settings: `<path d="M12.12 12.12a3 3 0 1 0 4.24 4.24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.93 4.93l2.82 2.82M12 2v20M19.07 19.07l-2.82-2.82M22 12h-20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  sun: `<path d="M12 3v2M12 19v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  flower: `<path d="M5 19a2 2 0 0 1 2-2h.01M5 5a2 2 0 0 1 2-2h.01M19 5a2 2 0 0 1 2-2h.01M19 19a2 2 0 0 1 2-2h.01M7.05 5.05a2 2 0 0 1 2.82 0l1.42 1.42a2 2 0 0 1 0 2.82l-1.42 1.42a2 2 0 0 1-2.82 0l-1.42-1.42a2 2 0 0 1 0-2.82zM16.95 5.05a2 2 0 0 0-2.82 0l-1.42 1.42a2 2 0 0 0 0 2.82l1.42 1.42a2 2 0 0 0 2.82 0l1.42-1.42a2 2 0 0 0 0-2.82l-1.42-1.42zM16.95 18.95a2 2 0 0 1-2.82 0l-1.42-1.42a2 2 0 0 1 0-2.82l1.42-1.42a2 2 0 0 1 2.82 0l1.42 1.42a2 2 0 0 1 0 2.82l-1.42 1.42zM7.05 18.95a2 2 0 0 0 2.82 0l1.42-1.42a2 2 0 0 0 0-2.82l-1.42-1.42a2 2 0 0 0-2.82 0l-1.42 1.42a2 2 0 0 0 0 2.82l1.42 1.42z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  moon: `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  leaf: `<path d="M14 3a5 5 0 0 1 5 5 5 5 0 0 1-5 5M5 3a5 5 0 0 0-5 5 5 5 0 0 0 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  check: `<polyline points="20 6 9 17 4 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  alert: `<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="12" y1="9" x2="12" y2="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="12" y1="17" x2="12.01" y2="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  "arrow-left": `<path d="M19 12H5M12 19l-7-7 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  "arrow-right": `<path d="M5 12h14M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  heart: `<path d="M4.318 6.318a4.5 4.5 0 0 0 0 6.364L12 20.364l7.682-7.682a4.5 4.5 0 0 0-6.364-6.364L12 13.636l-1.318-1.318a4.5 4.5 0 0 0-6.364 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  zap: `<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  flame: `<path d="M8.37 5.02C9.17 2.62 11.22 1 13 1c1.56 0 2.94.6 3.87 2.04A6.01 6.01 0 0 1 17 7c0 3.33-2.67 6-6 6S5 10.33 5 7c0-2.5 1.92-4.59 4.13-5.28-.25-.46-.5-.91-.76-1.42-.6-1.17-2.29-2.88-0-4.39.5-.33 1.06-.55 1.58-.62.27-.04.53-.08.8-.1C9.84 2 9.46 1 9 1c-2 0-3.83 1.6-4.63 4zM22 7c0-2.68-2.22-4.88-4.67-5.48l-.65-.16A6.01 6.01 0 0 0 13 7c0 3.33-2.67 6-6 6S1 10.33 1 7c0-2.5 1.92-4.59 4.13-5.28-.25-.46-.5-.91-.76-1.42C4.09 2.62 6.14 1 8 1c.6 0 1.08.2 1.47.63C10.63 1.67 12.22 1 14 1c1.56 0 2.94.6 3.87 2.04A6.01 6.01 0 0 1 22 7z" fill="currentColor"/>`,
  book: `<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 17v-3a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3M16 21v-3a2 2 0 0 0-2-2h-6a2 2 0 0 0-2 2v3M22 3v18H2V3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  target: `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`,
  timer: `<path d="M12 6v6l4 2M12 18V12M12 6l-4 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  refresh: `<path d="M23 4v3a4 4 0 0 1-4 4H5M3 20v-3a4 4 0 0 1 4-4h14M11 14l3 3m0 0 3-3m-3 3V4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5M7 10l5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  trash: `<polyline points="3 6 5 6 21 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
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
