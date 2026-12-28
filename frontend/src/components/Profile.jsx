import { useState, useCallback, useEffect, useMemo } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import LessonHistory from "./LessonHistory";
import AchievementBadge from "./AchievementBadge";
import XPBar from "./XPBar";
import LoadingScreen from "./LoadingScreen";
import { formatDate } from "../utils/formatUtils";
import { categoryLabel } from "../utils/labels";
import StatCard from "./StatCard";
import {
  AlertIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BookIcon,
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  FlowerIcon,
  LeafIcon,
  MedalIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
  TargetIcon,
  TrashIcon,
  UserIcon,
} from "./Icons";

// Design-Thema (warme Pastell-Farbtöne). Tailwind erzeugt nur vollständig
// ausgeschriebene Klassen, daher stehen alle Varianten hier statisch.
const THEME_ACCENTS = {
  warm: "amber",
  rose: "rose",
  indigo: "indigo",
  emerald: "emerald",
};

const ACCENT_THEMES = {
  amber: {
    gradient: "bg-gradient-to-br from-[var(--chemvibe-amber)] to-[var(--chemvibe-amber-soft)]",
    button: "bg-[var(--chemvibe-amber)] text-white border-[var(--chemvibe-amber)]",
    tab: "bg-[var(--chemvibe-amber)] text-white",
    icon: "text-[var(--chemvibe-amber)]",
  },
  rose: {
    gradient: "bg-gradient-to-br from-[var(--chemvibe-rose)] to-[var(--chemvibe-rose-soft)]",
    button: "bg-[var(--chemvibe-rose)] text-white border-[var(--chemvibe-rose)]",
    tab: "bg-[var(--chemvibe-rose)] text-white",
    icon: "text-[var(--chemvibe-rose)]",
  },
  indigo: {
    gradient: "bg-gradient-to-br from-[var(--chemvibe-indigo)] to-[var(--chemvibe-indigo-soft)]",
    button: "bg-[var(--chemvibe-indigo)] text-white border-[var(--chemvibe-indigo)]",
    tab: "bg-[var(--chemvibe-indigo)] text-white",
    icon: "text-[var(--chemvibe-indigo)]",
  },
  emerald: {
    gradient: "bg-gradient-to-br from-[var(--chemvibe-emerald)] to-[var(--chemvibe-emerald-soft)]",
    button: "bg-[var(--chemvibe-emerald)] text-white border-[var(--chemvibe-emerald)]",
    tab: "bg-[var(--chemvibe-emerald)] text-white",
    icon: "text-[var(--chemvibe-emerald)]",
  },
};

// ---------------------------------------------------------------------------
// Profil-Bereich (Übersicht, Verlauf, Erfolge, Einstellungen)
// ---------------------------------------------------------------------------
export default function Profile({ allLessons = [], onRetryLesson, onBack, initialTab }) {
  const {
    profile,
    loading,
    getAchievements,
    getDailyGoalProgress,
    updateSettings,
    updateProfile,
  } = useUserProfile();

  const [tab, setTab] = useState(initialTab || "overview");
  const [settings, setSettings] = useState({ theme: "warm" });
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
      lastHeartRegen: null,
      lastLessonDate: null,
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
    { id: "overview", label: "Übersicht", icon: UserIcon },
    { id: "history", label: "Verlauf", icon: ClockIcon },
    { id: "badges", label: "Erfolge", icon: MedalIcon },
    { id: "settings", label: "Einstellungen", icon: SettingsIcon },
  ];

  const heartsRegenMinutes = 30;

  const accent = ACCENT_THEMES[THEME_ACCENTS[settings.theme]] ?? ACCENT_THEMES.amber;

  return (
    <div>
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-2.5 rounded-xl border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)] shadow-[var(--chemvibe-shadow)]">
          {toast.type === "success" && (
            <span className="text-[var(--chemvibe-emerald)]"><CheckIcon size={16} /></span>
          )}
          {toast.type === "error" && (
            <span className="text-[var(--chemvibe-rose)]"><AlertIcon size={16} /></span>
          )}
          <p className="text-sm font-medium">{toast.message}</p>
        </div>
      )}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <button
          type="button"
          onClick={onBack}
          title="Zurück zum Lernpfad"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--chemvibe-ink-secondary)] hover:text-[var(--chemvibe-indigo)] transition-colors"
        >
          <ArrowLeftIcon size={16} /> Zum Lernpfad
        </button>

        {/* Tab-Navigation */}
        <div className="flex overflow-x-auto gap-1 border-b border-[var(--chemvibe-border)] mb-8 pb-2 -mx-4 sm:mx-0 px-4 sm:px-0 no-scrollbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-shrink-0 flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium transition-all ${
                tab === t.id
                  ? accent.tab
                  : "text-[var(--chemvibe-muted)] hover:bg-[var(--chemvibe-bg-secondary)] hover:text-[var(--chemvibe-ink)]"
              }`}
            >
              <t.icon size={16} />
              {t.label}
            </button>
          ))}
        </div>

        {/* ============ ÜBERSICHT ============ */}
        {tab === "overview" && (
          <div className="space-y-8">
            {/* Profil-Karte */}
            <div className="bg-[var(--chemvibe-card)] rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] p-6 sm:p-8 shadow-[var(--chemvibe-shadow)]">
              <div className="mb-8">
                <div className="flex items-center gap-4">
                  <div className={`w-16 h-16 rounded-[var(--chemvibe-radius-lg)] flex items-center justify-center text-white font-bold text-2xl ${accent.gradient}`}>
                    {initials}
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-[var(--chemvibe-ink)]">{profile.userId || "ChemVibe-Nutzer"}</h2>
                    <p className="text-[var(--chemvibe-indigo)] font-semibold text-sm">Level {level}</p>
                  </div>
                </div>
              </div>

              {/* XP-Bar */}
              <XPBar level={level} xp={xp} />

              {/* Tagesziel */}
              <div className="mt-6 p-5 rounded-[var(--chemvibe-radius-lg)] bg-[var(--chemvibe-amber-soft)] border border-[var(--chemvibe-amber-soft)]">
                <div className="flex items-center gap-3 mb-3">
                  <TargetIcon size={24} className="text-[var(--chemvibe-amber)]" />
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
                    className="inline-flex shrink-0 items-center text-xs font-semibold text-[var(--chemvibe-indigo)] hover:text-[var(--chemvibe-indigo)]/90"
                  >
                    Verlauf anzeigen
                    <ArrowRightIcon size={12} className="ml-1" />
                  </button>
                </div>
                {recentActivity.length === 0 ? (
                  <div className="bg-[var(--chemvibe-bg-secondary)] rounded-[var(--chemvibe-radius-lg)] p-8 text-center border border-[var(--chemvibe-border)]">
                    <BookIcon size={40} className="mx-auto mb-3 text-[var(--chemvibe-muted)]" />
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
                              {categoryLabel(entry.category)} • {formatDate(entry.completedAt)}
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
                <ClockIcon size={20} className="text-[var(--chemvibe-muted)]" />
                <h3 className="font-bold text-[var(--chemvibe-ink)]">Leben regenerieren</h3>
              </div>
              <p className="text-[var(--chemvibe-ink-secondary)] mb-4">
                Deine Leben regenerieren sich automatisch alle {heartsRegenMinutes} Minuten (max. 3).
              </p>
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

              {/* Erscheinungsbild */}
              <div className="p-5 sm:p-6 rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-bg-secondary)] mb-6">
                <h3 className="font-bold text-[var(--chemvibe-ink)] mb-3">Erscheinungsbild</h3>
                <p className="text-sm text-[var(--chemvibe-ink-secondary)] mb-4">
                  Wähle deinen Lieblings-Farbton für dein Profil.
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: "warm", label: "Bernstein", accent: "amber", icon: SunIcon },
                    { id: "rose", label: "Rose", accent: "rose", icon: FlowerIcon },
                    { id: "indigo", label: "Indigo", accent: "indigo", icon: MoonIcon },
                    { id: "emerald", label: "Emerald", accent: "emerald", icon: LeafIcon },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => handleSettingChange("theme", t.id)}
                      className={`flex flex-col items-center gap-1.5 px-3 py-3 rounded-xl border text-sm font-medium transition-all ${
                        settings.theme === t.id ? accent.button : "bg-[var(--chemvibe-bg-secondary)] text-[var(--chemvibe-muted)] border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-muted-soft)] hover:text-[var(--chemvibe-ink)]"
                      }`}
                    >
                      <t.icon size={20} className={settings.theme === t.id ? "text-white" : ACCENT_THEMES[t.accent].icon} />
                      {t.label}
                    </button>
                  ))}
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
                    <DownloadIcon size={16} /> Profil exportieren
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
                      <TrashIcon size={16} /> Fortschritt zurücksetzen
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
