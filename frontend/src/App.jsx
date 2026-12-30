import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { UserProfileProvider, useUserProfile } from "./context/UserProfileContext";
import { BASE_LESSONS } from "./data/baseLessons";
import { fetchPublishedLessons, tracking, client } from "./services/appwrite";
import { clearDraft, readDraft } from "./utils/draft";
import { useHeartRefill } from "./utils/hearts";
import { lessonName } from "./utils/labels";
import legalPath from "./utils/legalPath";
import lazyView from "./utils/lazyView";
import { sendMolecule, viewTransition } from "./utils/motion";
import { recoveryLink } from "./utils/recoveryLink";
import { applyTheme, readTheme } from "./utils/theme";
import ErrorBoundary from "./components/ErrorBoundary";
import Header from "./components/Header";
import LearningPath from "./components/LearningPath";
import Landing from "./components/landing/Landing";
import Footer from "./components/legal/Footer";
import LoadingScreen from "./components/LoadingScreen";
import { Paint } from "./components/kit/Paint";

const LessonInProgress = lazyView(() => import("./components/LessonInProgress"));
const LessonResult = lazyView(() => import("./components/LessonResult"));
const Profile = lazyView(() => import("./components/Profile"));
const AuthForm = lazyView(() => import("./components/AuthForm"));
const PasswordReset = lazyView(() => import("./components/PasswordReset"));
const AdminDashboard = lazyView(() => import("./components/AdminDashboard"));
const AdminLogin = lazyView(() => import("./components/AdminLogin"));
const Reference = lazyView(() => import("./components/reference/Reference"));
const LegalPage = lazyView(() => import("./components/legal/LegalPage"));

const VIEWS = {
  "lesson-in-progress": LessonInProgress,
  "lesson-result": LessonResult,
  profile: Profile,
  reference: Reference,
  auth: AuthForm,
  "password-reset": PasswordReset,
};

/** Reine Lernzeit in Sekunden, ohne Pausen. */
const secondsOn = ({ started, paused }) => (started ? Math.round((Date.now() - started - paused) / 1000) : null);

// Thema vor dem ersten Rendern setzen, damit nichts umblendet.
applyTheme(readTheme());

function InnerApp() {
  const { user, loading: authLoading } = useAuth();
  if (authLoading) return <LoadingScreen message="Prüfe Anmeldung …" />;
  return (
    <UserProfileProvider user={user}>
      <InnerAppContent />
    </UserProfileProvider>
  );
}

function InnerAppContent() {
  const { user, logout, checkSession } = useAuth();
  const { profile, loading: profileLoading, completeLesson, getAchievements, regenerateHearts } = useUserProfile();
  useHeartRefill(profile, regenerateHearts);

  const [lessons, setLessons] = useState(BASE_LESSONS);
  const [lessonsLoading, setLessonsLoading] = useState(true);
  const [lessonsFailed, setLessonsFailed] = useState(false);
  const [view, setView] = useState(recoveryLink ? "password-reset" : "skilltree"); // dazu lesson-in-progress | lesson-result | profile | reference | auth
  const [recovery, setRecovery] = useState({ link: recoveryLink, email: "" });
  const [activeLesson, setActiveLesson] = useState(null);
  const [lessonAttempt, setLessonAttempt] = useState(0);
  const [lessonResult, setLessonResult] = useState(null);
  const [lessonError, setLessonError] = useState(null);
  const [arrivedId, setArrivedId] = useState(null);
  const [profileTab, setProfileTab] = useState({ tab: undefined, visit: 0 });
  const [authMode, setAuthMode] = useState("login"); // login | register
  const [started, setStarted] = useState(false); // in dieser Sitzung schon eine Lektion geöffnet
  // Nachschlagen: was dort offen liegt. Hier statt auf der Seite, damit es den Wechsel überlebt.
  const [lookup, setLookup] = useState({ tab: "elements", element: 6, draft: null }); // 6: Um Kohlenstoff geht es meistens.
  const [lookupFailed, setLookupFailed] = useState(false);
  const [lessonWaits, setLessonWaits] = useState(false); // aus der Lektion heraus nachgeschlagen
  const [showAdmin, setShowAdmin] = useState(false);
  const [sessionIsAdmin, setSessionIsAdmin] = useState(false);

  // Accounts mit dem Appwrite-Label „admin“ betreten den Admin-Bereich direkt, AdminLogin gilt für die Sitzung.
  const isAdmin = (user?.labels?.includes("admin") ?? false) || sessionIsAdmin;
  const hearts = profile?.hearts ?? 3;

  const main = useRef(null);
  const clock = useRef({ started: 0, pausedAt: 0, paused: 0 });
  const built = useRef(null);
  const lessonScroll = useRef(0);
  const moves = useRef(0); // zählt Seitenwechsel

  // -------------------------------------------------------------------------
  // Ansicht wechseln
  // -------------------------------------------------------------------------
  const go = useCallback((target, change, kind) => {
    moves.current += 1;
    const update = () => {
      change?.();
      setView(target);
      document.documentElement.scrollTop = 0;
    };
    const View = VIEWS[target];
    if (!View || View.isReady()) return viewTransition(update, kind);
    // Erst laden, dann wechseln, aber niemanden warten lassen: Nach 300 ms geht es
    // auch ohne Code weiter, mit Ladehinweis. Scheitert er, zeigt es die ErrorBoundary.
    const patience = new Promise((resolve) => setTimeout(resolve, 300));
    return Promise.race([View.preload(), patience]).then(() => viewTransition(update, kind), update);
  }, []);

  const previousView = useRef(view);
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    tracking?.pageview(`${window.location.origin}${window.location.pathname}#${view}`);
    main.current?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    const name = activeLesson && view.startsWith("lesson") ? lessonName(activeLesson) : null;
    const place = { profile: "Profil", reference: "Nachschlagen", auth: "Anmelden", "password-reset": "Passwort zurücksetzen" }[view];
    document.title = name || place ? `${name ?? place} – ChemVibe` : "ChemVibe – Chemie zum Zusammenstecken";
  }, [view, activeLesson]);

  // Zurück in der Lektion steht die Seite wieder dort, wo man sie verlassen hat.
  useLayoutEffect(() => {
    if (view === "lesson-in-progress") document.documentElement.scrollTop = lessonScroll.current;
  }, [view]);

  // Die nächsten Ansichten vorladen, sobald die erste steht.
  useEffect(() => {
    const id = setTimeout(() => {
      [LessonInProgress, LessonResult, Profile, Reference].forEach((View) => View.preload().catch(() => {}));
    }, 600);
    return () => clearTimeout(id);
  }, []);

  // -------------------------------------------------------------------------
  // Admin-Bereich: Strg+Umschalt+A, und einmalig direkt nach der Anmeldung
  // -------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (event) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "a") setShowAdmin(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const adminAutoOpened = useRef(false);
  useEffect(() => {
    if (profileLoading || !profile || !isAdmin || showAdmin || adminAutoOpened.current || view === "password-reset") return;
    adminAutoOpened.current = true;
    const id = requestAnimationFrame(() => setShowAdmin(true));
    return () => cancelAnimationFrame(id);
  }, [profile, profileLoading, isAdmin, showAdmin, view]);

  // -------------------------------------------------------------------------
  // Lektionen: der Basispfad steht sofort, veröffentlichte kommen dazu
  // -------------------------------------------------------------------------
  const loadLessons = useCallback(async () => {
    const online = Boolean(client?.config?.project);
    setLessonsLoading(true);
    setLessonsFailed(false);
    try {
      // Veröffentlichte Lektionen sind nur für Angemeldete lesbar (sonst HTTP 401).
      if (online && !user) {
        setLessons(BASE_LESSONS);
        return;
      }
      const published = (await fetchPublishedLessons()) || [];
      const baseIds = new Set(BASE_LESSONS.map((lesson) => lesson.id));
      setLessons([...BASE_LESSONS, ...published.filter((lesson) => !baseIds.has(lesson.id))]);
    } catch (err) {
      console.warn("Appwrite nicht verfügbar, verwende Demo-Daten:", err.message);
      setLessons(BASE_LESSONS);
      setLessonsFailed(online);
    } finally {
      setLessonsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => loadLessons(), 0);
    return () => clearTimeout(timer);
  }, [loadLessons]);

  const completedIds = useMemo(
    () => new Set((profile?.completedLessons || []).map((entry) => (typeof entry === "string" ? entry : entry.lessonId))),
    [profile]
  );

  // Die nächste offene Lektion nach der aktuellen, sonst keine.
  const nextLesson = useMemo(() => {
    const start = lessons.findIndex((lesson) => lesson.id === activeLesson?.id);
    for (let i = 1; i <= lessons.length; i++) {
      const candidate = lessons[(start + i) % lessons.length];
      if (candidate.id !== activeLesson?.id && !completedIds.has(candidate.id)) return candidate;
    }
    return null;
  }, [lessons, activeLesson, completedIds]);

  const draft = useMemo(() => (view === "skilltree" ? readDraft() : null), [view]);

  // -------------------------------------------------------------------------
  // Wege durch die App
  // -------------------------------------------------------------------------
  const selectLesson = (lesson) => {
    tracking?.track("lesson_started", { props: { lessonId: lesson.id, category: lesson.category } });
    clock.current = { started: Date.now(), pausedAt: 0, paused: 0 };
    built.current = null;
    lessonScroll.current = 0;
    go("lesson-in-progress", () => {
      setStarted(true);
      setActiveLesson(lesson);
      setLessonAttempt((attempt) => attempt + 1);
      setLessonResult(null);
      setLessonError(null);
      setArrivedId(null);
    });
  };

  const goToSkillTree = () => {
    const arrived = view.startsWith("lesson") ? activeLesson?.id ?? null : null;
    go("skilltree", () => {
      setArrivedId(arrived);
      setActiveLesson(null);
      setLessonResult(null);
      setLessonError(null);
    })?.then?.(() => setArrivedId(null));
  };

  const goToProfile = (tab) => go("profile", () => setProfileTab(({ visit }) => ({ tab, visit: visit + 1 })));

  const navigate = (target) => {
    if (target === "skilltree") goToSkillTree();
    else if (target === "admin") setShowAdmin(true);
    else if (target === "reference") openLookup();
    else goToProfile(target === "profile" ? undefined : target);
  };

  const pauseClock = () => {
    clock.current.pausedAt = Date.now();
  };
  const resumeClock = () => {
    const time = clock.current;
    if (time.pausedAt) time.paused += Date.now() - time.pausedAt;
    time.pausedAt = 0;
  };

  const saveResult = async (result) => {
    const { id, title, category } = activeLesson;
    const { xpReward, score, heartsRemaining, timeSpent, repeated } = result;
    // Was schon vor dieser Lektion freigeschaltet war, ist danach nicht „neu“.
    const knownBadges = (getAchievements?.() ?? []).filter((badge) => badge.unlocked).map((badge) => badge.id);
    let outcome;
    try {
      outcome = await completeLesson(id, xpReward, score, heartsRemaining, title, category, timeSpent);
    } catch (err) {
      console.error("Fehler beim Abschluss der Lektion:", err);
      setLessonError({
        message: "Die Lektion konnte nicht gespeichert werden.",
        retry: () => {
          setLessonError(null);
          saveResult(result);
        },
      });
      return; // Nicht zum Ergebnis wechseln, solange nichts gespeichert ist
    }
    clearDraft(id);
    tracking?.track("lesson_completed", { props: { lessonId: id, category, xpReward, score } });
    const show = () => {
      setLessonError(null);
      setLessonResult({ ...result, knownBadges, built: built.current, leveledUp: Boolean(outcome?.leveledUp) && !repeated });
    };
    go("lesson-result", show, "reveal");
  };

  const handleChallengeComplete = (xpReward, score = 100, heartsRemaining = hearts) => {
    if (!activeLesson) return;
    const repeated = completedIds.has(activeLesson.id);
    return saveResult({ xpReward, score, heartsRemaining, repeated, timeSpent: secondsOn(clock.current) });
  };

  // Erst laden, dann wechseln: Scheitert das ohne Netz, läuft die Lektion ungestört weiter.
  // Wer beim Laden schon woanders hingegangen ist, bleibt dort.
  const openLookup = async () => {
    const move = moves.current;
    setLookupFailed(false);
    try {
      await Reference.preload();
    } catch {
      if (move === moves.current) setLookupFailed(true);
      return;
    }
    if (move !== moves.current) return;
    const fromLesson = view === "lesson-in-progress";
    if (fromLesson) {
      pauseClock();
      lessonScroll.current = document.documentElement.scrollTop;
    }
    go("reference", () => setLessonWaits((waits) => fromLesson || (waits && view === "reference")));
  };

  const backToLesson = () => {
    resumeClock();
    go("lesson-in-progress");
  };

  const goToLogin = () => go("auth", () => setAuthMode("login"));
  const goToPasswordReset = (email = "") => go("password-reset", () => setRecovery({ link: null, email }));

  // Der Account ist weg: Die Sitzungsprüfung meldet ab, danach beginnt alles wie beim ersten Besuch.
  const handleAccountDeleted = async () => {
    await checkSession();
    go("skilltree", () => setStarted(false));
  };

  const handleAuthSuccess = (action) => {
    if (action === "switch") setAuthMode((mode) => (mode === "login" ? "register" : "login"));
    else go("skilltree");
  };

  if (profileLoading) return <LoadingScreen message="Lade Profil …" />;

  // Die Startseite sehen nur Neue. Wer schon gelernt hat, landet direkt im Pfad.
  const landing = view === "skilltree" && !user && !started && !draft && completedIds.size === 0;

  if (showAdmin) {
    return (
      <Suspense fallback={<LoadingScreen message="Lade Admin-Bereich …" />}>
        {isAdmin ? (
          <AdminDashboard
            onClose={() => {
              setShowAdmin(false);
              setSessionIsAdmin(false);
            }}
            onPublish={loadLessons}
          />
        ) : (
          <AdminLogin onSuccess={() => setSessionIsAdmin(true)} onBack={() => setShowAdmin(false)} />
        )}
      </Suspense>
    );
  }

  return (
    <>
      {/* In der Lektion übernimmt deren eigene Leiste: Fortschritt, Herzen, Pause. */}
      {view !== "lesson-in-progress" && (
        <Header
          view={view}
          user={user}
          isAdmin={isAdmin}
          show={landing}
          onNavigate={navigate}
          onLogin={goToLogin}
        />
      )}
      <main ref={main} tabIndex={-1} className="outline-none focus-visible:outline-none">
        <Suspense fallback={<LoadingScreen message="Lade Ansicht …" />}>
          {landing && (
            <Landing
              first={BASE_LESSONS[0]}
              example={BASE_LESSONS[1]}
              sound={profile?.settings?.sound ?? true}
              onStart={(model) => {
                sendMolecule(model);
                selectLesson(BASE_LESSONS[0]);
              }}
            />
          )}
          {view === "skilltree" && (
            <LearningPath
              intro={!landing}
              lessons={lessons}
              completed={profile?.completedLessons}
              loading={lessonsLoading}
              failed={lessonsFailed}
              draft={draft}
              arrivedId={arrivedId}
              onStart={selectLesson}
              onRetry={loadLessons}
            />
          )}
          {/* Beim Nachschlagen bleibt die Lektion eingehängt und wartet: Aufbau, Schritt und Fortschritt stehen. */}
          {activeLesson && (view === "lesson-in-progress" || (view === "reference" && lessonWaits)) && (
            <div key={`${activeLesson.id}-${lessonAttempt}`} hidden={view !== "lesson-in-progress"}>
              <LessonInProgress
                lesson={activeLesson}
                alreadyDone={completedIds.has(activeLesson.id)}
                error={lessonError}
                onBuilt={(molecule) => {
                  built.current = molecule;
                }}
                onComplete={handleChallengeComplete}
                onPause={pauseClock}
                onResume={resumeClock}
                onLookup={openLookup}
                onBack={goToSkillTree}
              />
            </div>
          )}
          {view === "reference" && (
            <Reference
              state={lookup}
              sound={profile?.settings?.sound ?? true}
              onChange={(change) => setLookup((last) => ({ ...last, ...change }))}
              onBackToLesson={lessonWaits && activeLesson ? backToLesson : undefined}
            />
          )}
          {view === "lesson-result" && activeLesson && lessonResult && (
            <LessonResult
              lesson={activeLesson}
              {...lessonResult}
              nextLesson={nextLesson}
              onNextLesson={() => (nextLesson ? selectLesson(nextLesson) : goToSkillTree())}
              onReviewMistakes={() => selectLesson(activeLesson)}
              onRegister={() => go("auth", () => setAuthMode("register"))}
              onBackToSkillTree={goToSkillTree}
            />
          )}
          {view === "profile" && (
            <Profile
              key={profileTab.visit}
              initialTab={profileTab.tab}
              user={user}
              allLessons={lessons}
              onRetryLesson={selectLesson}
              onBack={goToSkillTree}
              onLogin={goToLogin}
              onLogout={logout}
              onAccountDeleted={handleAccountDeleted}
            />
          )}
          {view === "auth" && <AuthForm mode={authMode} onSuccess={handleAuthSuccess} onAdmin={() => setShowAdmin(true)} onForgot={goToPasswordReset} />}
          {view === "password-reset" && (
            <PasswordReset
              key={recovery.link ? "link" : "request"}
              link={recovery.link}
              email={recovery.email}
              onLogin={goToLogin}
              onRequest={() => goToPasswordReset()}
            />
          )}
        </Suspense>
      </main>
      {view !== "lesson-in-progress" && <Footer />}
      {lookupFailed && (
        <div role="alert" className="paper fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-sheet py-3 pl-5 pr-3 shadow-dialog">
          <p className="font-[600]">Das Nachschlagewerk konnte nicht geladen werden.</p>
          <div className="flex gap-1">
            <button type="button" className="btn-quiet" onClick={() => setLookupFailed(false)}>Schließen</button>
            <button type="button" className="btn btn-foam" onClick={openLookup}>Erneut versuchen</button>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  // Impressum und Datenschutz haben eigene Adressen und brauchen weder Anmeldung noch Profil.
  const legal = legalPath(window.location.pathname);
  return (
    <MotionConfig reducedMotion="user">
      <Paint />
      <ErrorBoundary>
        {legal ? (
          <Suspense fallback={<LoadingScreen message="Lade Seite …" />}>
            <LegalPage page={legal} />
          </Suspense>
        ) : (
          <AuthProvider>
            <InnerApp />
          </AuthProvider>
        )}
      </ErrorBoundary>
    </MotionConfig>
  );
}
