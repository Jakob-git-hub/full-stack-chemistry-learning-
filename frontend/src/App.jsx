import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  startTransition,
} from "react";
import { AnimatePresence } from "framer-motion";
import Lenis from "@studio-freight/lenis";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { UserProfileProvider, useUserProfile } from "./context/UserProfileContext";
import LoadingScreen from "./components/LoadingScreen";
import Preloader from "./components/Preloader";
import Header from "./components/Header";
import Hero from "./components/Hero";
import { fetchPublishedLessons, tracking, client } from "./services/appwrite";

const LessonInProgress = lazy(() => import("./components/LessonInProgress"));
const LessonResult = lazy(() => import("./components/LessonResult"));
const Profile = lazy(() => import("./components/Profile"));
const Badges = lazy(() => import("./components/Badges"));
const Settings = lazy(() => import("./components/Settings"));
const LessonHistory = lazy(() => import("./components/LessonHistory"));
const AdminDashboard = lazy(() => import("./components/AdminDashboard"));
const AdminLogin = lazy(() => import("./components/AdminLogin"));
const AuthForm = lazy(() => import("./components/AuthForm"));

// ---------------------------------------------------------------------------
// Gespeichertes Farbthema sofort anwenden (vor dem ersten Rendern,
// um einen Blend-Effekt beim Thema-Wechsel zu vermeiden)
// ---------------------------------------------------------------------------
let savedTheme = "light";
try {
  savedTheme = localStorage.getItem("chemvibe_theme") || "light";
} catch {
  // localStorage nicht verfügbar (z. B. privater Modus) → Standardthema
}
if (typeof document !== "undefined" && document.documentElement) {
  document.documentElement.dataset.theme = savedTheme;
}

// ---------------------------------------------------------------------------
// Basispfad als Fallback und Einstiegspunkt für neue Lernende
// ---------------------------------------------------------------------------
const BASE_LESSONS = [
  {
    id: "demo-1",
    title: "Methan aufbauen",
    category: "Organic Chemistry",
    theory: "Methan (CH₄) ist das einfachste Alkan. Es besteht aus einem Kohlenstoffatom, das mit vier Wasserstoffatomen verbunden ist.\n\n💡 Wusstest du schon? Methan ist der Hauptbestandteil von Erdgas und ein starkes Treibhausgas.",
    challenge: {
      type: "molecule_builder",
      question: "Baue Methan (CH₄) – ein Kohlenstoff mit vier Wasserstoffen.",
      difficulty: "easy",
      target_smiles: "C",
      target_atoms: [
        { type: "carbon", x: 350, y: 250 },
        { type: "hydrogen", x: 350, y: 150 },
        { type: "hydrogen", x: 450, y: 250 },
        { type: "hydrogen", x: 350, y: 350 },
        { type: "hydrogen", x: 250, y: 250 },
      ],
      target_bonds: 4,
      preplaced_atoms: [{ type: "carbon", x: 350, y: 250 }],
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "hydrogen", symbol: "H", name: "Wasserstoff" },
      ],
    },
    status: "published",
  },
  {
    id: "demo-2",
    title: "Methanol aufbauen",
    category: "Organic Chemistry",
    theory: "Methanol (CH₃OH) ist der einfachste Alkohol. Es hat eine Hydroxygruppe (-OH) an einem Kohlenstoff.\n\n💡 Wusstest du schon? Methanol wird auch als Holzalkohol bezeichnet und ist die einfachste Form von Alkohol.",
    challenge: {
      type: "molecule_builder",
      question: "Baue Methanol (CH₃OH) – füge eine Hydroxygruppe an Methan an.",
      difficulty: "medium",
      target_smiles: "CO",
      target_atoms: [
        { type: "carbon", x: 300, y: 250 },
        { type: "oxygen", x: 400, y: 250 },
        { type: "hydrogen", x: 240, y: 210 },
        { type: "hydrogen", x: 240, y: 290 },
        { type: "hydrogen", x: 360, y: 210 },
        { type: "hydrogen", x: 440, y: 290 },
      ],
      target_bonds: 5,
      preplaced_atoms: [{ type: "carbon", x: 300, y: 250 }],
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "hydrogen", symbol: "H", name: "Wasserstoff" },
        { type: "oxygen", symbol: "O", name: "Sauerstoff" },
      ],
    },
    status: "published",
  },
  {
    id: "demo-3",
    title: "Ethen aufbauen",
    category: "Organic Chemistry",
    theory: "Ethen (C₂H₄) ist das einfachste Alken mit einer Doppelbindung zwischen zwei Kohlenstoffatomen.\n\n💡 Wusstest du schon? Ethen wird als Pflanzenhormon verwendet und reift Früchte nach.",
    challenge: {
      type: "molecule_builder",
      question: "Baue Ethen (C₂H₄) – zwei Kohlenstoffe mit einer Doppelbindung.",
      difficulty: "hard",
      target_smiles: "C=C",
      target_atoms: [
        { type: "carbon", x: 300, y: 250 },
        { type: "carbon", x: 400, y: 250 },
        { type: "hydrogen", x: 240, y: 210 },
        { type: "hydrogen", x: 240, y: 290 },
        { type: "hydrogen", x: 460, y: 210 },
        { type: "hydrogen", x: 460, y: 290 },
      ],
      target_bonds: 6,
      preplaced_atoms: [],
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "hydrogen", symbol: "H", name: "Wasserstoff" },
      ],
    },
    status: "published",
  },
];

// ---------------------------------------------------------------------------
// Inner App Component (mit Auth)
// ---------------------------------------------------------------------------
function InnerApp() {
  const { user, loading: authLoading } = useAuth();

  // Loading state for auth
  if (authLoading) {
    return <LoadingScreen message="Prüfe Anmeldung..." />;
  }

  return (
    <UserProfileProvider user={user}>
      <InnerAppContent />
    </UserProfileProvider>
  );
}

function InnerAppContent() {
  const { user } = useAuth();
  const {
    profile,
    loading: profileLoading,
    completeLesson,
  } = useUserProfile();

  // -------------------------------------------------------------------------
  // State (alle Hooks vor frühen Returns, damit React-Hooks-Regeln eingehalten werden)
  // -------------------------------------------------------------------------
  const [lessons, setLessons] = useState([]);
  const [lessonsLoading, setLessonsLoading] = useState(true);
  const [activeLesson, setActiveLesson] = useState(null);
  const [view, setView] = useState("skilltree"); // 'skilltree' | 'lesson-in-progress' | 'lesson-result' | 'profile' | 'auth'
  const [showAdmin, setShowAdmin] = useState(false);
  const [sessionIsAdmin, setSessionIsAdmin] = useState(false);
  const [adminMode, setAdminMode] = useState("login"); // 'login' | 'dashboard'
  // Admin-Status: Profile mit isAdmin === true betreten den Admin-Bereich direkt
  // (ohne Login); AdminLogin ergänzt eine session-basierte Admin-Berechtigung.
  const isAdmin = (profile?.isAdmin ?? false) || sessionIsAdmin;
  // isAdminRef hält den aktuellen Admin-Status für den []-deps Tastatur-Listener,
  // damit dieser nicht den initialen (stale) Wert einfängt (#112). Wird außerhalb
  // des Renders synchronisiert (siehe Effekt unten).
  const isAdminRef = useRef(isAdmin);
  useEffect(() => {
    isAdminRef.current = isAdmin;
  }, [isAdmin]);
  const [authMode, setAuthMode] = useState("login"); // 'login' | 'register'
  const [lessonResult, setLessonResult] = useState(null); // { xpReward, score, heartsRemaining }
  const [lessonError, setLessonError] = useState(null);
  const [lessonStartedAt, setLessonStartedAt] = useState(null); // Zeitstempel des Lektions-Starts
  const [lessonAttempt, setLessonAttempt] = useState(0);
  // Preloader: App-Inhalt wird dahinter gerendert, Overlay blendet aus sobald
  // die Eintritts-Sequenz fertig ist (kein weißer Bildschirm beim Start).
  const [preloaderDone, setPreloaderDone] = useState(false);

  const adminKeyRef = useRef({ ctrl: false, shift: false, a: false });
  const previousViewRef = useRef(view);

  useEffect(() => {
    if (previousViewRef.current !== view) {
      tracking?.pageview(`${window.location.origin}${window.location.pathname}#${view}`);
      previousViewRef.current = view;
    }
  }, [view]);

  // -------------------------------------------------------------------------
  // Lenis – Smooth-Scroll für das Premium-Gefühl (nur im echten Browser).
  // Wird erst gestartet, wenn der Preloader fertig ist, damit die
  // Eintritts-Sequenz nicht mit dem Scroll kollidiert.
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!preloaderDone || typeof window === "undefined") return;
    let lenis;
    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    try {
      lenis = new Lenis({
        lerp: 0.1,
        smoothWheel: true,
        smoothTouch: false,
      });
      requestAnimationFrame(raf);
    } catch (err) {
      // Lenis nicht verfügbar (z. B. jsdom-Tests) → natives Scrollen bleibt.
      console.debug("Lenis nicht initialisiert:", err.message);
    }
    return () => {
      try { lenis?.destroy(); } catch { /* noop */ }
    };
  }, [preloaderDone]);

  // -------------------------------------------------------------------------
  // Preloader beenden, sobald React montiert ist (non-blocking).
  // -------------------------------------------------------------------------
  useEffect(() => {
    const id = setTimeout(() => setPreloaderDone(true), 100);
    return () => clearTimeout(id);
  }, []);

  // -------------------------------------------------------------------------
  // Admin Dashboard mit Tastenkombination öffnen (Ctrl+Shift+A)
  // -------------------------------------------------------------------------
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Control") adminKeyRef.current.ctrl = true;
      if (e.key === "Shift") adminKeyRef.current.shift = true;
      if (e.key.toLowerCase() === "a") adminKeyRef.current.a = true;
      if (adminKeyRef.current.ctrl && adminKeyRef.current.shift && adminKeyRef.current.a) {
        if (isAdminRef.current) {
          setShowAdmin(true);
        } else {
          setAdminMode("login");
          setShowAdmin(true);
        }
      }
    };
    const handleKeyUp = (e) => {
      if (e.key === "Control") adminKeyRef.current.ctrl = false;
      if (e.key === "Shift") adminKeyRef.current.shift = false;
      if (e.key.toLowerCase() === "a") adminKeyRef.current.a = false;
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // -------------------------------------------------------------------------
  // Admin-Profile betreten den Admin-Bereich direkt beim Laden (ohne Klick auf ⚙️ Admin).
  // adminAutoOpenedRef macht das Auto-Open einmalig (#113): nach einem manuellen
  // Schließen (onClose) öffnet sich die Ansicht nicht bei jedem Rendern neu.
  // -------------------------------------------------------------------------
  const adminAutoOpenedRef = useRef(false);
  useEffect(() => {
    if (
      !profileLoading &&
      profile &&
      isAdmin &&
      !showAdmin &&
      !adminAutoOpenedRef.current
    ) {
      adminAutoOpenedRef.current = true;
      const id = requestAnimationFrame(() => {
        setShowAdmin(true);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [profile, profileLoading, isAdmin, showAdmin]);

  // -------------------------------------------------------------------------
  // Lektionen laden (aus Appwrite oder Demo-Fallback)
  // -------------------------------------------------------------------------
  const loadLessons = useCallback(async () => {
    setLessonsLoading(true);
    try {
      // Lektionen sind nur für angemeldete Nutzer lesbar (read("users")).
      // Wenn Appwrite konfiguriert ist, aber (noch) kein User angemeldet ist,
      // gar nicht erst anfragen (sonst HTTP 401), sondern Demo-Daten nutzen.
      if (client?.config?.project && !user) {
        setLessons(BASE_LESSONS);
        return;
      }
      const published = await fetchPublishedLessons();
      const publishedLessons = published || [];
      const baseLessonIds = new Set(BASE_LESSONS.map((lesson) => lesson.id));
      setLessons([
        ...BASE_LESSONS,
        ...publishedLessons.filter((lesson) => !baseLessonIds.has(lesson.id)),
      ]);
    } catch (err) {
      console.warn("Appwrite nicht verfügbar, verwende Demo-Daten:", err.message);
      setLessons(BASE_LESSONS);
    } finally {
      setLessonsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => loadLessons(), 0);
    return () => clearTimeout(timer);
  }, [loadLessons]);

  // -------------------------------------------------------------------------
  // Lektions-Startzeit erfassen (für Lernzeit im Verlauf)
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (activeLesson) {
      const id = requestAnimationFrame(() => {
        setLessonStartedAt(Date.now());
      });
      return () => cancelAnimationFrame(id);
    }
  }, [activeLesson]);

  // Set der abgeschlossenen Lektions-IDs: O(1)-Lookup statt pro Karte ein Array-Scan
  // bei jedem Render (wird auch vom Profil-Context bei jeder XP/Herz-Änderung neu erzeugt).
  const completedIds = useMemo(
    () =>
      new Set(
        (profile?.completedLessons || []).map(
          (e) => (typeof e === "string" ? e : e.lessonId)
        )
      ),
    [profile]
  );

  // Lektionen einmal pro Kategorie gruppiert (statt bei jedem Render pro Kategorie zu filtern).
  const lessonsByCategory = useMemo(() => {
    const map = {};
    for (const lesson of lessons) {
      (map[lesson.category] = map[lesson.category] || []).push(lesson);
    }
    return map;
  }, [lessons]);

  const lessonCategories = useMemo(() => {
    const categoryOrder = [
      "Organic Chemistry",
      "Inorganic Chemistry",
      "Physical Chemistry",
      "Analytical",
    ];
    const extraCategories = Object.keys(lessonsByCategory)
      .filter((category) => !categoryOrder.includes(category))
      .sort((a, b) => a.localeCompare(b));
    return [
      ...categoryOrder.filter((category) => lessonsByCategory[category]?.length),
      ...extraCategories,
    ];
  }, [lessonsByCategory]);

  // -------------------------------------------------------------------------
  // Nächste unvollendete Lektion finden
  // -------------------------------------------------------------------------
  const getNextLesson = useCallback(() => {
    const startIndex = activeLesson
      ? lessons.findIndex((l) => l.id === activeLesson.id)
      : -1;
    if (startIndex === -1) return lessons[0];
    for (let i = 1; i <= lessons.length; i++) {
      const candidate = lessons[(startIndex + i) % lessons.length];
      if (!completedIds.has(candidate.id)) return candidate;
    }
    return lessons[0];
  }, [lessons, activeLesson, completedIds]);

  // Loading state for profile
  if (profileLoading) {
    return <LoadingScreen message="Lade Profil..." />;
  }

  // XP/Streak/Hearts/Level aus Profil oder Demo-Werte
  const xp = profile?.xp ?? 0;
  const streak = profile?.streak ?? 0;
  const hearts = profile?.hearts ?? 3;
  const level = profile?.level ?? 1;

  // -------------------------------------------------------------------------
  // Lektion auswählen (öffnet During-Lesson View)
  // -------------------------------------------------------------------------
  const selectLesson = (lesson) => {
    setActiveLesson(lesson);
    setLessonAttempt((attempt) => attempt + 1);
    setLessonResult(null);
    tracking?.track("lesson_started", {
      props: { lessonId: lesson.id, category: lesson.category },
    });
    // pageview für die Lektions-Ansicht (synch, unabhängig vom verzögerten
    // view-Transition-Effekt).
    tracking?.pageview(`${window.location.origin}${window.location.pathname}#lesson-in-progress`);
    // view-Wechsel als Transition, damit das lazy-geladene LessonInProgress
    // beim Klick nicht mit "suspended during sync input" abbricht.
    startTransition(() => {
      setView("lesson-in-progress");
    });
  };

  // -------------------------------------------------------------------------
  // Zurück zum Skill-Tree
  // -------------------------------------------------------------------------
  const goToSkillTree = () => {
    setView("skilltree");
    setActiveLesson(null);
    setLessonResult(null);
  };

  // -------------------------------------------------------------------------
  // Zurück zum Profil
  // -------------------------------------------------------------------------
  const goToProfile = () => {
    setView("profile");
  };

  // -------------------------------------------------------------------------
  // Direkt zu den dedizierten Vollbild-Ansichten
  // -------------------------------------------------------------------------
  const goToBadges = () => setView("badges");
  const goToSettings = () => setView("settings");
  const goToHistory = () => setView("history");

  const goToAdmin = () => {
    if (isAdmin) {
      setShowAdmin(true);
    } else {
      setAdminMode("login");
      setShowAdmin(true);
    }
  };

  // -------------------------------------------------------------------------
  // Challenge abgeschlossen (XP vergeben, Ergebnis-View öffnen)
  // -------------------------------------------------------------------------
  const handleChallengeComplete = async (xpReward, score = 100, heartsRemaining = hearts) => {
    if (activeLesson) {
      try {
        // Demo-Modus: lokaler Abschluss-Eintrag (XP/Streak/Hearts in localStorage)
        const timeSpent = lessonStartedAt
          ? Math.round((Date.now() - lessonStartedAt) / 1000)
          : null;
        await completeLesson(
          activeLesson.id,
          xpReward,
          score,
          heartsRemaining,
          activeLesson.title,
          activeLesson.category,
          timeSpent
        );
        setLessonError(null);
      } catch (err) {
        console.error("Fehler beim Abschluss der Lektion:", err);
        setLessonError("Die Lektion konnte nicht abgeschlossen werden. Bitte versuche es erneut.");
        return; // Nicht in Ergebnis-Ansicht wechseln, UI bleibt konsistent
      }
    }
    if (activeLesson) {
      tracking?.track("lesson_completed", {
        props: {
          lessonId: activeLesson.id,
          category: activeLesson.category,
          xpReward,
          score,
        },
      });
    }
    setLessonResult({
      xpReward,
      score,
      heartsRemaining,
    });
    setView("lesson-result");
  };

  // -------------------------------------------------------------------------
  // Nächste Lektion starten
  // -------------------------------------------------------------------------
  const handleNextLesson = () => {
    const next = getNextLesson();
    if (next) selectLesson(next);
  };

  // -------------------------------------------------------------------------
  // Fehler wiederholen (gleiche Lektion erneut)
  // -------------------------------------------------------------------------
  const handleReviewMistakes = () => {
    if (activeLesson) selectLesson(activeLesson);
  };

  // -------------------------------------------------------------------------
  // Lektion wiederholen (aus Verlauf)
  // -------------------------------------------------------------------------
  const handleRetryLesson = (lesson) => {
    selectLesson(lesson);
  };

  // -------------------------------------------------------------------------
  // Auth View Handler
  // -------------------------------------------------------------------------
  const handleAuthSuccess = (action) => {
    if (action === "switch") {
      setAuthMode((prev) => (prev === "login" ? "register" : "login"));
    } else {
      setView("skilltree");
    }
  };

  const menuAction = (target) => {
    if (target === "skilltree") goToSkillTree();
    else if (target === "admin") goToAdmin();
    else if (target === "profile") goToProfile();
    else if (target === "badges") goToBadges();
    else if (target === "settings") goToSettings();
    else if (target === "history") goToHistory();
  };

  // -------------------------------------------------------------------------
  // Skill-Tree Render (mit Kategorie-Gruppierung & Schwierigkeits-Badges)
  // -------------------------------------------------------------------------
  const renderSkillTree = () => (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      {!preloaderDone ? null : (
        <>
          <Header
            view={view}
            user={user}
            isAdmin={isAdmin}
            onMenuItem={menuAction}
            onLogin={() => setView("auth")}
            onProfile={goToProfile}
          />
          <Hero
            onStartLesson={() => {
              const first = lessons.find((l) => !completedIds.has(l.id)) || lessons[0];
              if (first) selectLesson(first);
            }}
            onViewLearningPath={goToSkillTree}
          />
        </>
      )}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-12">
        {lessonsLoading && (
          <div className="text-center py-20">
            <p className="text-[var(--chemvibe-muted)] text-lg">Lektionen werden geladen...</p>
          </div>
        )}

        {!lessonsLoading && (
          <>
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
          <div>
            <h2 className="text-fluid-xl font-bold text-[var(--chemvibe-ink)]">Deine Lernreise</h2>
            <p className="text-[var(--chemvibe-muted)]">Lerne organische Chemie Schritt für Schritt.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <div className="flex items-center justify-center gap-2 bg-yellow-500/20 px-3 sm:px-4 py-2 rounded-full border border-yellow-300">
              <span className="text-yellow-700 font-bold">🔥 {streak}</span>
              <span className="text-yellow-600 text-sm">Streak</span>
            </div>
            <div className="flex items-center justify-center gap-2 bg-indigo-100 px-3 sm:px-4 py-2 rounded-full border border-indigo-200">
              <span className="text-indigo-700 font-bold">⚡ {xp}</span>
              <span className="text-indigo-600 text-sm">XP</span>
            </div>
            <div className="flex items-center justify-center gap-2 bg-rose-100 px-3 sm:px-4 py-2 rounded-full border border-rose-200">
              <span className="text-rose-700 font-bold">❤️ {hearts}</span>
              <span className="text-rose-600 text-sm">Leben</span>
            </div>
            <div className="flex items-center justify-center gap-2 bg-purple-100 px-3 sm:px-4 py-2 rounded-full border border-purple-200">
              <span className="text-purple-700 font-bold">📊 Lvl {level}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-[var(--chemvibe-ink)]">Lektionen entdecken</h2>
          <button
            onClick={goToAdmin}
            className="px-4 py-2 rounded-xl font-semibold bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 text-sm flex items-center gap-2"
            title="Admin Dashboard (Ctrl+Shift+A)"
          >
            ⚙️ Admin
          </button>
        </div>

        {/* Kategorie-Gruppierung */}
        <div className="space-y-8">
          {lessonCategories.map((category) => {
            const categoryLessons = lessonsByCategory[category] || [];
            if (categoryLessons.length === 0) return null;
            const completedInCategory = categoryLessons.filter((l) =>
              completedIds.has(l.id)
            ).length;
            return (
              <div key={category} className="glass rounded-2xl overflow-hidden">
                <div className="p-6 border-b border-white/60 flex items-center justify-between bg-white/40">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-indigo-100 text-indigo-600 font-bold">
                      {category.slice(0, 1)}
                    </div>
                    <div>
                      <h3 className="font-bold text-[var(--chemvibe-ink)]">{category}</h3>
                      <p className="text-xs text-[var(--chemvibe-muted)]">
                        {completedInCategory} / {categoryLessons.length} abgeschlossen
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-2 py-1 rounded-full bg-gray-100 text-gray-600">
                    {Math.round((completedInCategory / categoryLessons.length) * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4 sm:p-6">
                  {categoryLessons.map((lesson) => {
                    const completed = completedIds.has(lesson.id);
                    const difficultyColors = {
                      easy: "bg-emerald-100 text-emerald-700 border-emerald-200",
                      medium: "bg-amber-100 text-amber-700 border-amber-200",
                      hard: "bg-rose-100 text-rose-700 border-rose-200",
                    };
                    const diffColor =
                      difficultyColors[lesson.challenge?.difficulty] ||
                      difficultyColors.medium;
                    return (
                      <button
                        type="button"
                        key={lesson.id}
                        aria-label={`${completed ? "Lektion wiederholen" : "Lektion starten"}: ${lesson.title}`}
                        className={`group w-full text-left glass rounded-xl hover:shadow-xl focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 transition-all p-5 ${
                          completed
                            ? "border-emerald-300 bg-emerald-50/50"
                            : "hover:border-indigo-300/50"
                        }`}
                        onClick={() => selectLesson(lesson)}
                      >
                        <span className="flex items-center justify-between mb-3">
                          <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                            {lesson.category}
                          </span>
                          <span
                            className={`text-xs font-semibold border rounded-md px-2 py-0.5 ${diffColor}`}
                          >
                            {lesson.challenge?.difficulty}
                          </span>
                        </span>
                        <span className="mb-2 block text-lg font-bold text-[var(--chemvibe-ink)] group-hover:text-indigo-600 transition-colors">
                          {lesson.title}
                          {completed && <span className="ml-2 text-emerald-500">✅</span>}
                        </span>
                        <span className="mb-4 block text-sm text-[var(--chemvibe-muted)] line-clamp-2">
                          {lesson.theory?.slice(0, 100)}...
                        </span>
                        <span className="flex items-center justify-between pt-3 border-t border-white/40">
                          <span className="text-xs text-gray-400">
                            {lesson.challenge?.type === "tutorial"
                              ? "📘 Geführtes Tutorial"
                              : lesson.challenge?.type === "quiz"
                              ? "📝 Wissens-Quiz"
                              : "🧪 Molekül-Baukasten"}
                          </span>
                          <span className="text-xs font-semibold text-indigo-600">
                            {completed ? "Wiederholen" : "Starten"} ▸
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {lessons.length === 0 && (
          <div className="text-center py-20">
            <p className="text-[var(--chemvibe-muted)] text-lg">Keine Lektionen verfügbar.</p>
          </div>
        )}
        </>
        )}
      </main>
    </div>
  );

  // -------------------------------------------------------------------------
  // During-Lesson View (LessonInProgress)
  // -------------------------------------------------------------------------
  const renderLessonInProgress = () => {
    if (!activeLesson) return null;
    const completed = completedIds.has(activeLesson.id);
    return (
      <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
        {!preloaderDone ? null : (
          <Header
            view={view}
            user={user}
            isAdmin={isAdmin}
            onMenuItem={menuAction}
            onLogin={() => setView("auth")}
            onProfile={goToProfile}
          />
        )}
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <LessonInProgress
            key={`${activeLesson.id}-${lessonAttempt}`}
            lesson={activeLesson}
            onComplete={handleChallengeComplete}
            onPause={() => {}}
            onResume={() => {}}
            onBack={goToSkillTree}
          />
          {completed && (
            <div className="mt-6 p-4 rounded-xl bg-amber-50 border border-amber-100 text-center">
              <p className="text-sm text-amber-700 font-semibold">
                Diese Lektion hast du bereits abgeschlossen. Du kannst sie trotzdem wiederholen.
              </p>
            </div>
          )}
          {lessonError && (
            <div className="mt-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-center">
              <p className="text-sm text-rose-700 font-semibold">{lessonError}</p>
              <button
                onClick={() => setLessonError(null)}
                className="mt-2 text-xs text-rose-600 hover:underline"
              >
                Fehler ausblenden
              </button>
            </div>
          )}
        </main>
      </div>
    );
  };

  // -------------------------------------------------------------------------
  // Ergebnis-Ansicht (LessonResult)
  // -------------------------------------------------------------------------
  const renderLessonResult = () => {
    if (!activeLesson || !lessonResult) return null;
    return (
      <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
        {!preloaderDone ? null : (
          <Header
            view={view}
            user={user}
            isAdmin={isAdmin}
            onMenuItem={menuAction}
            onLogin={() => setView("auth")}
            onProfile={goToProfile}
          />
        )}
        <main className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <LessonResult
            lesson={activeLesson}
            xpReward={lessonResult.xpReward}
            score={lessonResult.score}
            heartsRemaining={lessonResult.heartsRemaining}
            onNextLesson={handleNextLesson}
            onReviewMistakes={handleReviewMistakes}
            onBackToSkillTree={goToSkillTree}
          />
        </main>
      </div>
    );
  };

  // -------------------------------------------------------------------------
  // Profil-Ansicht
  // -------------------------------------------------------------------------
  const renderProfile = () => (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      {!preloaderDone ? null : (
        <Header
          view={view}
          user={user}
          isAdmin={isAdmin}
          onMenuItem={menuAction}
          onLogin={() => setView("auth")}
          onProfile={goToProfile}
        />
      )}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Suspense fallback={<LoadingScreen message="Lade Profil..." />}>
          <Profile
            allLessons={lessons}
            onRetryLesson={handleRetryLesson}
            onBack={goToSkillTree}
          />
        </Suspense>
      </main>
    </div>
  );

  // -------------------------------------------------------------------------
  // Erfolge-Ansicht (dediziert)
  // -------------------------------------------------------------------------
  const renderBadges = () => (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      {!preloaderDone ? null : (
        <Header
          view={view}
          user={user}
          isAdmin={isAdmin}
          onMenuItem={menuAction}
          onLogin={() => setView("auth")}
          onProfile={goToProfile}
        />
      )}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Suspense fallback={<LoadingScreen message="Lade Erfolge..." />}>
          <Badges onBack={goToSkillTree} />
        </Suspense>
      </main>
    </div>
  );

  // -------------------------------------------------------------------------
  // Einstellungen-Ansicht (dediziert)
  // -------------------------------------------------------------------------
  const renderSettings = () => (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      {!preloaderDone ? null : (
        <Header
          view={view}
          user={user}
          isAdmin={isAdmin}
          onMenuItem={menuAction}
          onLogin={() => setView("auth")}
          onProfile={goToProfile}
        />
      )}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Suspense fallback={<LoadingScreen message="Lade Einstellungen..." />}>
          <Settings onBack={goToSkillTree} />
        </Suspense>
      </main>
    </div>
  );

  // -------------------------------------------------------------------------
  // Verlauf-Ansicht (dediziert)
  // -------------------------------------------------------------------------
  const renderHistory = () => (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      {!preloaderDone ? null : (
        <Header
          view={view}
          user={user}
          isAdmin={isAdmin}
          onMenuItem={menuAction}
          onLogin={() => setView("auth")}
          onProfile={goToProfile}
        />
      )}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Suspense fallback={<LoadingScreen message="Lade Verlauf..." />}>
          <LessonHistory allLessons={lessons} onRetry={handleRetryLesson} />
        </Suspense>
      </main>
    </div>
  );

  // -------------------------------------------------------------------------
  // Auth View
  // -------------------------------------------------------------------------
  const renderAuthView = () => (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] flex items-center justify-center p-6">
      <Suspense fallback={<LoadingScreen message="Lade Anmeldung..." />}>
        <AuthForm mode={authMode} onSuccess={handleAuthSuccess} />
      </Suspense>
    </div>
  );

  // -------------------------------------------------------------------------
  // Admin Dashboard / Admin-Login
  // -------------------------------------------------------------------------
  if (showAdmin) {
    if (isAdmin) {
      return (
        <Suspense fallback={<LoadingScreen message="Lade Admin-Dashboard..." />}>
          <AdminDashboard
            onClose={() => {
              setShowAdmin(false);
              setSessionIsAdmin(false);
              setAdminMode("login");
            }}
            onPublish={loadLessons}
          />
        </Suspense>
      );
    }
    return (
      <Suspense fallback={<LoadingScreen message="Lade Admin-Login..." />}>
        <AdminLogin
          onSuccess={() => {
            setSessionIsAdmin(true);
            setAdminMode("dashboard");
          }}
          onBack={() => setShowAdmin(false)}
        />
      </Suspense>
    );
  }

  // -------------------------------------------------------------------------
  // Haupt-Render je nach View
  // -------------------------------------------------------------------------
  if (view === "auth") {
    return (
      <Suspense fallback={<LoadingScreen message="Anmeldung wird geladen..." />}>
        {renderAuthView()}
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      <Suspense fallback={<LoadingScreen message="Lade Ansicht…" />}>
        <AnimatePresence mode="popLayout">
          {view === "skilltree"
          ? renderSkillTree()
          : view === "lesson-in-progress"
          ? renderLessonInProgress()
          : view === "lesson-result"
          ? renderLessonResult()
          : view === "profile"
          ? renderProfile()
          : view === "badges"
          ? renderBadges()
          : view === "settings"
          ? renderSettings()
          : view === "history"
          ? renderHistory()
          : null}
        </AnimatePresence>
      </Suspense>

      {/* Preloader-Overlay liegt oben drauf, bis die Eintritts-Sequenz fertig ist. */}
      {!preloaderDone && <Preloader onFinish={() => setPreloaderDone(true)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Root App mit Providern
// ---------------------------------------------------------------------------
export default function App() {
  return (
    <AuthProvider>
      <InnerApp />
    </AuthProvider>
  );
}
