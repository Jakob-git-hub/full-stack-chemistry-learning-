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
import { AnimatePresence, motion } from "framer-motion";
import Lenis from "@studio-freight/lenis";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { UserProfileProvider, useUserProfile } from "./context/UserProfileContext";
import LoadingScreen from "./components/LoadingScreen";
import Preloader from "./components/Preloader";
import BaseView from "./components/BaseView";
import { fetchPublishedLessons, tracking, client } from "./services/appwrite";

const LessonInProgress = lazy(() => import("./components/LessonInProgress"));
const LessonResult = lazy(() => import("./components/LessonResult"));
const Profile = lazy(() => import("./components/Profile"));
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
// SVG-Icons für UI-Aktionen (stroke-basiert, currentColor)
// ---------------------------------------------------------------------------
const FireIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M7 20l5-15 5 15" />
    <path d="M12 17a4 4 0 0 0-4-4 4 4 0 0 1-4-4" />
  </svg>
);

const ZapIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="13 2 3 14 12 14 11 22" />
  </svg>
);

const HeartIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M4 9c0-1.1.45-2.3 1.24-3.16C6.69 4.81 8 5.49 8 9c0 2.8 2.65 5 5 5s5-2.2 5-5c0-3.51 1.31-4.19 3.76-3.16C19.55 6.7 20 7.9 20 9c0 2.8 2.65 5 5 5" />
  </svg>
);

const TargetIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="9" />
  </svg>
);

const CheckIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const BookIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

const PencilIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M12 19l7-7 3 3-7 7-3-3z" />
    <path d="M18 13l-1.5-7.5A2 2 0 0 0 13 5h-7A2 2 0 0 0 4 9l2 2h7z" />
  </svg>
);

const FlaskIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M11 3h2l2 4 2.66 7.66A2 2 0 0 1 16.66 16H7.34a2 2 0 0 1-1.66-.99L8.34 7 10.34 3H11z" />
    <path d="M9 17v-1a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1" />
  </svg>
);

const ArrowRightIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
);

// ---------------------------------------------------------------------------
// Inner App Component (mit Auth)
// ---------------------------------------------------------------------------
// -------------------------------------------------------------------------
// AppShell – gemeinsame View-Hülle (modul-weite, stabile Component-Identity)
// BaseView mit den durchgängigen Props (Header, Nav-Aktionen,
// Preloader-Gating). Eliminiert die wiederholten Prop-Blöcke in den vier
// View-Render-Funktionen.
// Wird auf Modul-Ebene definiert, damit sich die Component-Identity nicht
// bei jedem Render von InnerAppContent ändert und keine unnötigen
// Unmounts/Remounts der Kind-Subtrees (z. B. LessonInProgress-Status)
// auftreten.
// -------------------------------------------------------------------------
const AppShell = ({ view, user, isAdmin, onMenuItem, onLogin, onProfile, preloaderDone, children }) => (
  <BaseView
    view={view}
    user={user}
    isAdmin={isAdmin}
    onMenuItem={onMenuItem}
    onLogin={onLogin}
    onProfile={onProfile}
    preloaderDone={preloaderDone}
  >
    {children}
  </BaseView>
);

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
  const [profileTab, setProfileTab] = useState(undefined); // Welches Profil-Tab beim Öffnen aktiv sein soll
const [profileTabKey, setProfileTabKey] = useState(0); // Erzwingt Remount von Profile bei Wiederholter Tab-Navigation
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
  // Zurück zum Profil (optional: direktes Tab öffnen)
  // -------------------------------------------------------------------------
  const goToProfile = (initialTab) => {
    setProfileTab(initialTab);
    setProfileTabKey((k) => k + 1); // Erzwingt Remount, damit initialTab erneut wirksam wird
    setView("profile");
  };

  // -------------------------------------------------------------------------
  // Direkt zu den dedizierten Vollbild-Ansichten (jetzt alles über Profil-Tabs)
  // -------------------------------------------------------------------------
  const goToBadges = () => goToProfile("badges");
  const goToSettings = () => goToProfile("settings");
  const goToHistory = () => goToProfile("history");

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
    <AppShell
      view={view}
      user={user}
      isAdmin={isAdmin}
      onMenuItem={menuAction}
      onLogin={() => setView("auth")}
      onProfile={goToProfile}
      preloaderDone={preloaderDone}
    >
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-12">
        {lessonsLoading && (
          <div className="text-center py-20">
            <p className="text-[var(--chemvibe-muted)] text-lg chemvibe-serif">Lektionen werden geladen...</p>
          </div>
        )}

        {!lessonsLoading && (
          <>
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-3">
          <div>
            <h2 className="chemvibe-serif text-fluid-xl font-bold text-[var(--chemvibe-ink)]">Deine Lernreise</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--chemvibe-amber-soft)] border border-[var(--chemvibe-amber-soft)] text-[var(--chemvibe-amber)] text-sm font-semibold chemvibe-slide">
              <FireIcon className="mr-1" /> {streak} Streak
            </div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--chemvibe-indigo-soft)] border border-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] text-sm font-semibold chemvibe-slide">
              <ZapIcon className="mr-1" /> {xp} XP
            </div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--chemvibe-rose-soft)] border border-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)] text-sm font-semibold chemvibe-slide">
              <HeartIcon className="mr-1" /> {hearts} Leben
            </div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--chemvibe-indigo-soft)] border border-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] text-sm font-semibold chemvibe-slide">
              <TargetIcon className="mr-1" /> Lvl {level}
            </div>
          </div>
        </div>

        <h2 className="chemvibe-serif text-2xl font-bold text-[var(--chemvibe-ink)] mb-5">Lektionen entdecken</h2>

        {/* Kategorie-Gruppierung */}
        <div className="space-y-8">
          {lessonCategories.map((category) => {
            const categoryLessons = lessonsByCategory[category] || [];
            if (categoryLessons.length === 0) return null;
            const completedInCategory = categoryLessons.filter((l) =>
              completedIds.has(l.id)
            ).length;
            return (
              <div key={category} className="chemvibe-slide rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-[var(--chemvibe-border)] flex items-center justify-between bg-[var(--chemvibe-card-hover)] chemvibe-slide">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] font-bold">
                      {category.slice(0, 1)}
                    </div>
                    <div>
                      <h3 className="chemvibe-serif font-bold text-[var(--chemvibe-ink)]">{category}</h3>
                      <p className="text-xs text-[var(--chemvibe-muted)]">
                        {completedInCategory} / {categoryLessons.length} abgeschlossen
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-2 py-1 rounded-full bg-[var(--chemvibe-muted-soft)] text-[var(--chemvibe-muted)]">
                    {Math.round((completedInCategory / categoryLessons.length) * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 sm:p-6">
                  {categoryLessons.map((lesson) => {
                    const completed = completedIds.has(lesson.id);
                    const difficultyColors = {
                      easy: "bg-[var(--chemvibe-emerald-soft)] text-[var(--chemvibe-emerald)] border-[var(--chemvibe-emerald-soft)]",
                      medium: "bg-[var(--chemvibe-amber-soft)] text-[var(--chemvibe-amber)] border-[var(--chemvibe-amber-soft)]",
                      hard: "bg-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)] border-[var(--chemvibe-rose-soft)]",
                    };
                    const diffColor =
                      difficultyColors[lesson.challenge?.difficulty] ||
                      difficultyColors.medium;
                    return (
                      <button
                        type="button"
                        key={lesson.id}
                        aria-label={`${completed ? "Lektion wiederholen" : "Lektion starten"}: ${lesson.title}`}
                        className={`group w-full text-left chemvibe-slide rounded-xl border-[var(--chemvibe-border)] focus-visible:ring-2 focus-visible:ring-[var(--chemvibe-indigo)] focus-visible:ring-offset-2 transition-colors p-4 ${
                          completed
                            ? "border-[var(--chemvibe-emerald)] bg-[var(--chemvibe-emerald-soft)]"
                            : "hover:border-[var(--chemvibe-indigo)] hover:bg-[var(--chemvibe-card-hover)]"
                        }`}
                        onClick={() => selectLesson(lesson)}
                      >
                        <span className="flex items-center justify-between mb-2">
                          <span
                            className={`text-xs font-semibold border rounded-md px-2 py-0.5 ${diffColor}`}
                          >
                            {lesson.challenge?.difficulty}
                          </span>
                        </span>
                        <span className="chemvibe-serif mb-2 block text-base font-bold text-[var(--chemvibe-ink)] group-hover:text-[var(--chemvibe-indigo)] transition-colors">
                          {lesson.title}
                          {completed && <span className="ml-2 text-[var(--chemvibe-emerald)]"><CheckIcon /></span>}
                        </span>
                        <span className="mb-3 block text-sm text-[var(--chemvibe-muted)] line-clamp-2">
                          {lesson.theory?.slice(0, 100)}...
                        </span>
                        <span className="flex items-center justify-between pt-2 border-t border-[var(--chemvibe-border)]">
                          <span className="text-xs text-[var(--chemvibe-muted)]">
                            {lesson.challenge?.type === "tutorial"
                              ? (
                                <span className="flex items-center gap-1">
                                  <BookIcon className="mr-1" />
                                  Geführtes Tutorial
                                </span>
                              )
                              : lesson.challenge?.type === "quiz"
                              ? (
                                <span className="flex items-center gap-1">
                                  <PencilIcon className="mr-1" />
                                  Wissens-Quiz
                                </span>
                              )
                              : (
                                <span className="flex items-center gap-1">
                                  <FlaskIcon className="mr-1" />
                                  Molekül-Baukasten
                                </span>
                              )}
                          </span>
                          <span className="text-xs font-semibold text-[var(--chemvibe-indigo)]">
                            {completed ? "Wiederholen" : "Starten"} <ArrowRightIcon className="ml-1" />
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
            <p className="text-[var(--chemvibe-muted)] text-lg chemvibe-serif">Keine Lektionen verfügbar.</p>
          </div>
        )}
        </>
        )}
      </main>
    </AppShell>
  );

  // -------------------------------------------------------------------------
  // During-Lesson View (LessonInProgress)
  // -------------------------------------------------------------------------
  const renderLessonInProgress = () => {
    if (!activeLesson) return null;
    const completed = completedIds.has(activeLesson.id);
    return (
      <AppShell
        view={view}
        user={user}
        isAdmin={isAdmin}
        onMenuItem={menuAction}
        onLogin={() => setView("auth")}
        onProfile={goToProfile}
        preloaderDone={preloaderDone}
      >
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
            <div className="mt-6 p-4 rounded-xl bg-[var(--chemvibe-amber-soft)] border border-[var(--chemvibe-amber-soft)] text-[var(--chemvibe-amber)] text-center chemvibe-slide">
              <p className="text-sm font-semibold chemvibe-serif">
                Diese Lektion hast du bereits abgeschlossen. Du kannst sie trotzdem wiederholen.
              </p>
            </div>
          )}
          {lessonError && (
            <div className="mt-6 p-4 rounded-xl bg-[var(--chemvibe-rose-soft)] border border-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)] text-center chemvibe-slide">
              <p className="text-sm font-semibold chemvibe-serif">{lessonError}</p>
              <button
                onClick={() => setLessonError(null)}
                className="mt-2 text-xs text-[var(--chemvibe-rose)] hover:underline"
              >
                Fehler ausblenden
              </button>
            </div>
          )}
        </main>
      </AppShell>
    );
  };

  // -------------------------------------------------------------------------
  // Ergebnis-Ansicht (LessonResult)
  // -------------------------------------------------------------------------
  const renderLessonResult = () => {
    if (!activeLesson || !lessonResult) return null;
    return (
      <AppShell
        view={view}
        user={user}
        isAdmin={isAdmin}
        onMenuItem={menuAction}
        onLogin={() => setView("auth")}
        onProfile={goToProfile}
        preloaderDone={preloaderDone}
      >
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
      </AppShell>
    );
  };

  // -------------------------------------------------------------------------
  // Profil-Ansicht
  // -------------------------------------------------------------------------
  const renderProfile = () => (
    <AppShell
      view={view}
      user={user}
      isAdmin={isAdmin}
      onMenuItem={menuAction}
      onLogin={() => setView("auth")}
      onProfile={goToProfile}
      preloaderDone={preloaderDone}
    >
      <Suspense fallback={<LoadingScreen message="Lade Profil..." />}>
        <Profile
          key={`profile-${profileTabKey}`}
          initialTab={profileTab}
          allLessons={lessons}
          onRetryLesson={handleRetryLesson}
          onBack={goToSkillTree}
        />
      </Suspense>
    </AppShell>
  );

  // -------------------------------------------------------------------------
  // Auth View
  // -------------------------------------------------------------------------
  const renderAuthView = () => (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] flex items-center justify-center p-6">
      <div className="chemvibe-page w-full max-w-md p-8">
        <Suspense fallback={<LoadingScreen message="Lade Anmeldung..." />}>
          <AuthForm mode={authMode} onSuccess={handleAuthSuccess} />
        </Suspense>
      </div>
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
    <>
      <Suspense fallback={<LoadingScreen message="Lade Ansicht…" />}>
        <AnimatePresence mode="popLayout">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
          >
            {view === "skilltree"
            ? renderSkillTree()
            : view === "lesson-in-progress"
            ? renderLessonInProgress()
            : view === "lesson-result"
            ? renderLessonResult()
            : view === "profile"
            ? renderProfile()
            : null}
          </motion.div>
        </AnimatePresence>
      </Suspense>

      {/* Preloader-Overlay liegt oben drauf, bis die Eintritts-Sequenz fertig ist. */}
      {!preloaderDone && <Preloader onFinish={() => setPreloaderDone(true)} />}
    </>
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
