import { useState, useEffect, useCallback, useRef } from "react";
import { useUserProfile } from "../context/UserProfileContext";

// ---------------------------------------------------------------------------
// Ankündigte Erfolge über Komponenten-Remounts hinweg merken (einmal pro Sitzung)
// ---------------------------------------------------------------------------
const announcedBadgeIdsModule = new Set();

// ---------------------------------------------------------------------------
// SVG-Icons (ersetzen Emojis und Pfeil-Zeichen)
// ---------------------------------------------------------------------------
const IconBack = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 19l-7-7 7-7" />
  </svg>
);

const IconArrowRight = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 5l7 7-7 7" />
  </svg>
);

const IconHeart = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
  </svg>
);

const IconLightning = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M13 10V3L4 14h7v7l9-11h-7z" />
  </svg>
);

const IconTarget = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" />
  </svg>
);

const IconSparkles = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 3v4M3 5h4M19 3v4m-2 2h4m-6 4h4m-2 2v4m-6-4v4m2-2h4m-2-2h4m-6 4v-4m6 4v-4" />
  </svg>
);

const IconFire = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M8.33 9.18a6 6 0 0110.68 0c0 4.46-5.11 7.22-5.34 7.89-.21.63-.85 2.22-2.17 2.22-1.32 0-1.96-1.59-2.17-2.22-.23-.67-5.34-3.43-5.34-7.89z" />
  </svg>
);

const IconTrophy = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 16.2V6h4v10.2M12 16.2h.01M3 12a1 1 0 011-1h3a1 1 0 011 1v3a1 1 0 01-1 1H4a1 1 0 01-1-1v-3zM21 12a1 1 0 00-1-1h-3a1 1 0 00-1 1v3a1 1 0 001 1h3a1 1 0 001-1v-3z" />
  </svg>
);

const IconCelebrate = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3c1.5 0 2.8.8 3.4 2l.6 1.2c.5 1 .2 2.2-.6 2.8l-1 .6c-.8.5-2.2.2-2.8-.6l-.6-1.2C10.8 3.8 11.5 3 12 3zM12 17c1.5 0 2.8.8 3.4 2l.6 1.2c.5 1 .2 2.2-.6 2.8l-1 .6c-.8.5-2.2.2-2.8-.6l-.6-1.2C10.8 17.8 11.5 17 12 17zM3.4 21c1.5 0 2.8.8 3.4 2l.6 1.2c.5 1 .2 2.2-.6 2.8l-1 .6c-.8.5-2.2.2-2.8-.6l-.6-1.2C3.2 21.8 3.9 21 4.4 21zM20.6 21c1.5 0 2.8.8 3.4 2l.6 1.2c.5 1 .2 2.2-.6 2.8l-1 .6c-.8.5-2.2.2-2.8-.6l-.6-1.2C20.4 21.8 21.1 21 21.6 21z" />
  </svg>
);

const IconClap = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 3v2M16 3v2M10 17v2M16 17v2M6 11h4M14 11h4M2 19h4M18 19h4M7 7h2M15 7h2" />
  </svg>
);

const IconMedal = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-4.97-4.03-9-9-9zm0 2c3.87 0 7 3.13 7 7s-3.13 7-7 7-7-3.13-7-7 3.13-7 7-7z" />
    <path d="M8 21h8" />
    <path d="M12 17v4" />
  </svg>
);

const IconLink = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
  </svg>
);

const IconBook = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z" />
    <path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" />
  </svg>
);

const IconClock = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const IconClipboard = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
    <path d="M16 4h2v14H16V4z" />
    <path d="M12 15h4M12 9h4" />
  </svg>
);

const IconRefresh = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 4v6h6M23 20v-6h-6" />
    <path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4-4.64-4.36A9 9 0 0120.49 9" />
  </svg>
);

// ---------------------------------------------------------------------------
// Confetti-Partikel-Animation (Canvas, keine externen Dependencies)
// Löst bei jedem Wechsel von `trigger` einen neuen Feuerwerk-Ausbruch aus.
// Farben werden aus den chemvibe CSS-Variablen des aktiven Themas gelöst.
// ---------------------------------------------------------------------------
function Confetti({ trigger = 0 }) {
  const canvasRef = useRef(null);
  const [active, setActive] = useState(true);
  const prefersReduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      // jsdom / environments without a 2D canvas context
      ctx = null;
    }
    if (!ctx || prefersReduced) return;
    const width = (canvas.width = window.innerWidth);
    const height = (canvas.height = window.innerHeight);
    const particles = [];
    const resolve = (name) =>
      getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#fff";
    const colors = [
      resolve("--chemvibe-amber"),
      resolve("--chemvibe-rose"),
      resolve("--chemvibe-indigo"),
      resolve("--chemvibe-emerald"),
      resolve("--chemvibe-amber"),
    ];

    for (let i = 0; i < 140; i++) {
      particles.push({
        x: width / 2,
        y: height * 0.25,
        vx: (Math.random() - 0.5) * 16,
        vy: (Math.random() - 0.5) * 16 - 10,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: Math.random() * 7 + 4,
        shape: Math.random() > 0.5 ? "square" : "circle",
        life: 100,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 10,
      });
    }

    setActive(true);
    let frame;
    const animate = () => {
      if (!active) return;
      ctx.clearRect(0, 0, width, height);
      let alive = false;
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35; // Schwerkraft
        p.vx *= 0.96; // Luftwiderstand
        p.rotation += p.rotationSpeed;
        p.life -= 1.5;
        if (p.life > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.life / 100;
          ctx.fillStyle = p.color;
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rotation * Math.PI) / 180);
          if (p.shape === "circle") {
            ctx.beginPath();
            ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          }
          ctx.restore();
        }
      });
      if (alive) {
        frame = requestAnimationFrame(animate);
      } else {
        setActive(false);
      }
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [trigger, prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      className={`fixed top-0 left-0 w-full h-full pointer-events-none z-50 transition-opacity duration-500 ${!active ? "opacity-0" : "opacity-100"}`}
      style={{ width: "100vw", height: "100vh" }}
    />
  );
}

// ---------------------------------------------------------------------------
// Animierter XP-Zähler (tickt hoch)
// ---------------------------------------------------------------------------
function AnimatedCounter({ target, duration = 1200, prefix = "+" }) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (target <= 0) {
      setTimeout(() => setValue(0), 0);
      return;
    }
    const start = 0;
    const startTime = performance.now();
    let frame;
    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out cubic
      const ease = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(ease * target));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return <span className="font-bold text-2xl">{prefix}{value}</span>;
}

// ---------------------------------------------------------------------------
// Lektions-Ergebnis (After-Lesson Screen)
// ---------------------------------------------------------------------------
export default function LessonResult({
  lesson,
  xpReward = 30,
  score = 100,
  heartsRemaining = 3,
  timeSpent, // Sekunden, optional; wird aus der Lektions-Schwierigkeit geschätzt
  onNextLesson,
  onReviewMistakes,
  onBackToSkillTree,
}) {
  const { profile, getAchievements } = useUserProfile();
  const [confettiTrigger, setConfettiTrigger] = useState(0);
  const [leveledUp, setLeveledUp] = useState(false);
  const [newBadges, setNewBadges] = useState([]);
  // Ankündigte Erfolge über Komponenten-Remounts hinweg merken (einmal pro Sitzung)
  const announcedBadgeIds = announcedBadgeIdsModule;

  const xp = profile?.xp ?? 0;
  const streak = profile?.streak ?? 0;
  const hearts = profile?.hearts ?? 3;
  const level = profile?.level ?? 1;

  // Level-Aufstieg erkennen (die XP der aktuellen Lektion ist bereits enthalten)
  const previousLevel = Math.floor(Math.max(0, xp - xpReward) / 100) + 1;
  const didLevelUp = level > previousLevel;

  const heartsLost = 3 - heartsRemaining;

  const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];
  const streakMilestone = STREAK_MILESTONES.includes(streak) ? streak : null;

  const difficulty = lesson?.challenge?.difficulty;
  const difficultyLabels = { easy: "Einfach", medium: "Mittel", hard: "Schwer" };
  const estimatedMinutes = { easy: 5, medium: 8, hard: 12 }[difficulty] ?? 8;
  const minutesSpent =
    timeSpent != null ? Math.max(1, Math.round(timeSpent / 60)) : estimatedMinutes;
  const timeLabel = timeSpent != null ? `${minutesSpent} Min.` : `ca. ${minutesSpent} Min.`;

  const getGrade = (s) => {
    if (s >= 95) return { letter: "A+", label: "Exzellent!", color: "emerald" };
    if (s >= 90) return { letter: "A", label: "Sehr gut!", color: "indigo" };
    if (s >= 80) return { letter: "B", label: "Gut!", color: "amber" };
    if (s >= 70) return { letter: "C", label: "Kann besser werden", color: "rose" };
    if (s >= 60) return { letter: "D", label: "Bestanden", color: "rose" };
    return { letter: "F", label: "Versucht", color: "rose" };
  }

  // Static grade color classes built from chemvibe CSS custom properties.
  // Tailwind cannot scan dynamic template literals, so each color gets an
  // explicit static arbitrary-value class the compiler can pick up.
  // GRADE_BADGE_CLASSES covers background/border/shadow/text for the grade tile.
  // GRADE_TEXT_CLASSES is text-only for the grade label (no background).
  const GRADE_BADGE_CLASSES = {
    emerald: "bg-[var(--chemvibe-emerald-soft)] border-[var(--chemvibe-emerald)] shadow-[var(--chemvibe-shadow)] text-[var(--chemvibe-emerald)]",
    indigo: "bg-[var(--chemvibe-indigo-soft)] border-[var(--chemvibe-indigo)] shadow-[var(--chemvibe-shadow)] text-[var(--chemvibe-indigo)]",
    amber: "bg-[var(--chemvibe-amber-soft)] border-[var(--chemvibe-amber)] shadow-[var(--chemvibe-shadow)] text-[var(--chemvibe-amber)]",
    rose: "bg-[var(--chemvibe-rose-soft)] border-[var(--chemvibe-rose)] shadow-[var(--chemvibe-shadow)] text-[var(--chemvibe-rose)]",
  };
  const GRADE_TEXT_CLASSES = {
    emerald: "text-[var(--chemvibe-emerald)]",
    indigo: "text-[var(--chemvibe-indigo)]",
    amber: "text-[var(--chemvibe-amber)]",
    rose: "text-[var(--chemvibe-rose)]",
  };
  const grade = getGrade(score);

  // Confetti: beim Start, bei Lektionswechsel, bei Levelaufstieg und bei perfekter Punktzahl
  useEffect(() => {
    const timer = setTimeout(() => setConfettiTrigger((k) => k + 1), 0);
    return () => clearTimeout(timer);
  }, [lesson?.id]);

  useEffect(() => {
    if (didLevelUp) {
      const id = requestAnimationFrame(() => {
        setLeveledUp(true);
        setConfettiTrigger((k) => k + 1);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [didLevelUp]);

  useEffect(() => {
    if (score === 100) {
      const id = requestAnimationFrame(() => {
        setConfettiTrigger((k) => k + 1);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [score]);

  // Neue Erfolge ermitteln und einmalig pro Sitzung ankündigen
  useEffect(() => {
    if (!getAchievements) return;
    const unlocked = (getAchievements() ?? []).filter((a) => a.unlocked);
    const newly = unlocked.filter((a) => !announcedBadgeIds.has(a.id));
    newly.forEach((a) => announcedBadgeIds.add(a.id));
    if (newly.length > 0) {
      // setState außerhalb des synchronischen Effekt-Körpers, um
      // react-hooks/set-state-in-effect zu vermeiden
      setTimeout(() => setNewBadges(newly), 0);
    }
  }, [getAchievements]);

  const handleShare = useCallback(() => {
    const text = `Ich habe "${lesson?.title}" in ChemVibe abgeschlossen! ${grade.letter} • ${score}% • ${xp} XP • ${streak} Tage Streak`;
    if (navigator.share) {
      navigator.share({ title: "ChemVibe – Lektion abgeschlossen", text });
    } else {
      navigator.clipboard
        .writeText(text)
        .then(() => alert("Ergebnis in die Zwischenablage kopiert!"));
    }
  }, [lesson?.title, score, grade.letter, xp, streak]);

  return (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      <Confetti trigger={confettiTrigger} />

      <header className="bg-[var(--chemvibe-glass)] backdrop-blur-md border-b border-[var(--chemvibe-border)] sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <button
            onClick={onBackToSkillTree}
            className="w-10 h-10 rounded-[var(--chemvibe-radius-sm)] bg-[var(--chemvibe-glass)] hover:bg-[var(--chemvibe-glass-strong)] flex items-center justify-center text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)] btn-press"
            title="Zurück zum Lernpfad"
          >
            <IconBack className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-[var(--chemvibe-radius-lg)] bg-gradient-to-br from-[var(--chemvibe-rose)] to-[var(--chemvibe-amber)] flex items-center justify-center text-white font-bold text-lg">
              C
            </div>
            <div>
              <h1 className="font-bold text-sm text-[var(--chemvibe-ink)] chemvibe-serif">ChemVibe</h1>
              <p className="text-xs text-[var(--chemvibe-muted)]">Lektion abgeschlossen</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-[var(--chemvibe-rose)] font-bold text-sm">
              <IconHeart className="w-4 h-4" />
              {hearts}
            </span>
            <span className="flex items-center gap-1 text-[var(--chemvibe-indigo)] font-bold text-sm">
              <IconLightning className="w-4 h-4" />
              {xp}
            </span>
            <span className="flex items-center gap-1 text-[var(--chemvibe-amber)] font-bold text-sm">
              Level {level}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-12">
        <div className="text-center space-y-5">
          <div className="relative inline-block">
            <span
              className={`text-8xl filter drop-shadow-md ${
                score >= 80 ? "text-[var(--chemvibe-amber)]" : "text-[var(--chemvibe-muted-soft)]"
              }`}
            >
              {score === 100 ? (
                <IconTrophy className="w-12 h-12 drop-shadow-md" />
              ) : score >= 80 ? (
                <IconCelebrate className="w-12 h-12 drop-shadow-md" />
              ) : (
                <IconClap className="w-12 h-12 drop-shadow-md" />
              )}
            </span>
          </div>
          <h2 className="text-3xl font-bold text-[var(--chemvibe-ink)] chemvibe-serif">Lektion abgeschlossen!</h2>
          <p className="text-[var(--chemvibe-muted)]">
            Du hast <span className="font-semibold text-[var(--chemvibe-indigo)]">{lesson?.title}</span> erfolgreich gemeistert.
          </p>

          {/* Note-Karte */}
          <div className="chemvibe-slide p-6 md:p-8">
            <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-6 text-center md:text-left">
              <div
                className={`text-6xl font-black rounded-[var(--chemvibe-radius-lg)] p-4 md:p-6 ${GRADE_BADGE_CLASSES[grade.color]}`}
              >
                {grade.letter}
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--chemvibe-muted)] uppercase tracking-wider">
                  {score}% Punktzahl
                </p>
                <p className={`text-2xl font-bold ${GRADE_TEXT_CLASSES[grade.color]}`}>{grade.label}</p>
              </div>
            </div>
          </div>

          {/* Statistiken */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="chemvibe-slide p-5">
              <p className="text-xs font-semibold text-[var(--chemvibe-amber)] uppercase tracking-wider mb-1">
                XP verdient
              </p>
              <div className="flex items-baseline gap-1">
                <AnimatedCounter target={xpReward} />
                <span className="text-sm text-[var(--chemvibe-amber)]">XP</span>
              </div>
            </div>
            <div className="chemvibe-slide p-5">
              <p className="text-xs font-semibold text-[var(--chemvibe-rose)] uppercase tracking-wider mb-1">
                Leben übrig
              </p>
              <div className="flex items-center gap-1">
                <span className="text-2xl font-bold text-[var(--chemvibe-rose)]">{heartsRemaining}</span>
                <span className="text-sm text-[var(--chemvibe-rose)]">/ 3</span>
              </div>
              {heartsLost > 0 && (
                <p className="text-xs text-[var(--chemvibe-rose)] mt-1 flex items-center gap-1">
                  −{heartsLost}
                  <IconHeart className="w-3 h-3" />
                </p>
              )}
            </div>
            <div className="chemvibe-slide p-5">
              <p className="text-xs font-semibold text-[var(--chemvibe-indigo)] uppercase tracking-wider mb-1">
                Streak
              </p>
              <div className="flex items-center gap-1">
                <span className="flex items-center gap-1 text-2xl font-bold text-[var(--chemvibe-amber)]">
                  <IconFire className="w-6 h-6" />
                  {streak}
                </span>
                <span className="text-sm text-[var(--chemvibe-indigo)]">Tage</span>
              </div>
            </div>
          </div>

          {leveledUp && (
            <div className="mt-6 chemvibe-slide p-5 text-[var(--chemvibe-ink)]">
              <div className="flex items-center gap-3">
                <IconSparkles className="w-6 h-6 text-[var(--chemvibe-amber)]" />
                <div>
                  <p className="font-bold text-lg chemvibe-serif">Levelaufstieg!</p>
                  <p className="text-sm text-[var(--chemvibe-ink-secondary)]">
                    Du bist jetzt <span className="font-bold">Level {level}</span>. Weiter so!
                  </p>
                </div>
              </div>
            </div>
          )}

          {streakMilestone && (
            <div className="mt-6 chemvibe-slide p-4 text-[var(--chemvibe-amber)]">
              <p className="font-bold text-lg chemvibe-serif flex items-center gap-2">
                <IconTarget className="w-5 h-5" />
                Streak-Meilenstein: {streakMilestone} Tage!
              </p>
              <p className="text-sm text-[var(--chemvibe-amber)] flex items-center gap-1">
                Du bist {streakMilestone} Tage in Folge dabei. Feuer{" "}
                <IconFire className="w-3 h-3" />
              </p>
            </div>
          )}

          {newBadges.length > 0 && (
            <div className="mt-6">
              <h3 className="font-bold text-[var(--chemvibe-ink)] mb-3 flex items-center gap-2 chemvibe-serif">
                <IconMedal className="w-5 h-5" />
                Neue Erfolge freigeschaltet
              </h3>
              <div className="space-y-3">
                {newBadges.map((badge) => (
                  <div key={badge.id} className="chemvibe-slide p-3 text-[var(--chemvibe-ink)]">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{badge.icon}</span>
                      <div>
                        <p className="font-bold text-[var(--chemvibe-ink)]">{badge.name}</p>
                        <p className="text-xs text-[var(--chemvibe-amber)] font-semibold uppercase tracking-wider flex items-center gap-1">
                          Neu freigeschaltet
                          <IconMedal className="w-3 h-3" />
                        </p>
                        <p className="text-sm text-[var(--chemvibe-muted)]">{badge.description}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lektions-Zusammenfassung */}
          <div className="mt-6 chemvibe-slide p-6 md:p-8 text-[var(--chemvibe-ink)]">
            <h3 className="font-bold text-[var(--chemvibe-ink)] mb-4 flex items-center gap-2 chemvibe-serif">
              <IconClipboard className="w-5 h-5" />
              Was du gelernt hast
            </h3>
            <div className="space-y-3">
              <div className="flex items-start gap-3 p-3 rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-glass)] border border-[var(--chemvibe-border)]">
                <IconBook className="w-5 h-5 text-[var(--chemvibe-indigo)]" />
                <div>
                  <p className="font-semibold text-[var(--chemvibe-ink)]">{lesson?.category}</p>
                  <p className="text-sm text-[var(--chemvibe-muted)]">
                    {difficultyLabels[difficulty] ?? "Mittel"} • {score} Punkte
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-glass)] border border-[var(--chemvibe-border)]">
                <IconClock className="w-5 h-5 text-[var(--chemvibe-emerald)]" />
                <div>
                  <p className="font-semibold text-[var(--chemvibe-ink)]">Lernzeit</p>
                  <p className="text-sm text-[var(--chemvibe-muted)]">{timeLabel}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-glass)] border border-[var(--chemvibe-border)]">
                <IconHeart className="w-5 h-5 text-[var(--chemvibe-rose)]" />
                <div>
                  <p className="font-semibold text-[var(--chemvibe-ink)]">Hearts übrig</p>
                  <p className="text-sm text-[var(--chemvibe-muted)]">
                    {heartsRemaining} / 3{heartsLost > 0 ? ` (−${heartsLost})` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-glass)] border border-[var(--chemvibe-border)]">
                <IconLightning className="w-5 h-5 text-[var(--chemvibe-amber)]" />
                <div>
                  <p className="font-semibold text-[var(--chemvibe-ink)]">XP verdient</p>
                  <p className="text-sm text-[var(--chemvibe-muted)]">+{xpReward} XP</p>
                </div>
              </div>
            </div>
          </div>

          {/* Aktionen */}
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            {(score < 100 || heartsRemaining < 3) && (
              <button
                onClick={onReviewMistakes}
                className="px-8 py-3.5 rounded-[var(--chemvibe-radius-lg)] font-semibold bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)] transition btn-press flex items-center gap-2"
              >
                <IconRefresh className="w-4 h-4" />
                Fehler wiederholen
              </button>
            )}
            <button
              onClick={onNextLesson}
              className="px-8 py-3.5 rounded-[var(--chemvibe-radius-lg)] font-semibold bg-[var(--chemvibe-indigo)] text-white hover:bg-[var(--chemvibe-indigo)]/90 hover:shadow-[var(--chemvibe-shadow-hover)] transition btn-press flex items-center gap-2"
            >
              Nächste Lektion <IconArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={onBackToSkillTree}
              className="px-8 py-3.5 rounded-[var(--chemvibe-radius-lg)] font-semibold bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)] transition btn-press"
            >
              Zum Lernpfad
            </button>
          </div>

          {/* Teilen */}
          <button
            onClick={handleShare}
            className="mt-8 text-xs text-[var(--chemvibe-muted)] hover:text-[var(--chemvibe-ink-secondary)] flex items-center gap-1.5 transition"
          >
            <IconLink className="w-3 h-3" />
            Ergebnis teilen
          </button>
        </div>
      </main>
    </div>
  );
}
