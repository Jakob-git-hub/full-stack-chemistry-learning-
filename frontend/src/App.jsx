import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { UserProfileProvider, useUserProfile } from "./context/UserProfileContext";
import { BASE_LESSONS } from "./data/baseLessons";
import { fetchPublishedLessons, tracking, client } from "./services/appwrite";
import { olympiadFor } from "./services/olympiadApi";
import { olympiadDemo } from "./services/olympiadDemo";
import { dailyTask, placeOf, solutionOf } from "./utils/daily";
import { clearDraft, readDraft } from "./utils/draft";
import { useHeartRefill } from "./utils/hearts";
import { lessonName } from "./utils/labels";
import { isConnectionError, isSignedOut, useReconnect } from "./utils/network";
import legalPath from "./utils/legalPath";
import { inPathOrder } from "./utils/path";
import { practiceCounts, practiceRound } from "./utils/practice";
import lazyView from "./utils/lazyView";
import { sendMolecule, viewTransition } from "./utils/motion";
import { recoveryLink } from "./utils/recoveryLink";
import { applyTheme, readTheme } from "./utils/theme";
import useEvent from "./utils/useEvent";
import useToday from "./utils/useToday";
import { createViewHistory } from "./utils/viewHistory";
import { OfflineNotice, Toast, Unreachable } from "./components/Connection";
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
const Olympiad = lazyView(() => import("./components/olympiad/Olympiad"));
const Practice = lazyView(() => import("./components/practice/Practice"));
const LegalPage = lazyView(() => import("./components/legal/LegalPage"));

const VIEWS = {
  "lesson-in-progress": LessonInProgress,
  "lesson-result": LessonResult,
  profile: Profile,
  practice: Practice,
  reference: Reference,
  olympiad: Olympiad,
  "olympiad-problem": Olympiad,
  "olympiad-exam": Olympiad,
  "olympiad-exam-problem": Olympiad,
  auth: AuthForm,
  "password-reset": PasswordReset,
};

/** Reine Lernzeit in Sekunden, ohne Pausen. */
const secondsOn = ({ started, paused }) => (started ? Math.round((Date.now() - started - paused) / 1000) : null);

// Thema vor dem ersten Rendern setzen, damit nichts umblendet.
applyTheme(readTheme());

function InnerApp() {
  const { user, loading: authLoading, unreachable, checkSession, continueAsGuest } = useAuth();
  if (authLoading) return <LoadingScreen message="Prüfe Anmeldung …" />;
  if (unreachable && !user) {
    return (
      <Unreachable
        text="ChemVibe erreicht den Server gerade nicht. Dein Fortschritt ist sicher. Sobald die Verbindung zurück ist, geht es weiter."
        onRetry={checkSession}
        other={{ label: "Ohne Anmeldung weiter", go: continueAsGuest }}
      />
    );
  }
  return (
    <UserProfileProvider user={user}>
      <InnerAppContent />
    </UserProfileProvider>
  );
}

function InnerAppContent() {
  const { user, logout, forgetSession } = useAuth();
  const { profile, guestCompleted, unsaved = [], loading: profileLoading, error: profileError, refresh, completeLesson, answerDaily, recordPractice, recordProblem, getAchievements, regenerateHearts } = useUserProfile();
  useHeartRefill(profile, regenerateHearts);

  const [lessons, setLessons] = useState(BASE_LESSONS);
  const [lessonsLoading, setLessonsLoading] = useState(true);
  const [lessonsFailed, setLessonsFailed] = useState(false);
  // Nach dem Neuladen steht wieder da, was zuletzt offen war. Eine Lektion wartet auf ihre Daten (resume).
  const [viewHistory] = useState(() => createViewHistory({ view: recoveryLink ? "password-reset" : "skilltree" }));
  const [opened] = useState(() => viewHistory.restore());
  const [resume, setResume] = useState(opened?.view === "lesson-in-progress" ? opened.lessonId : null);
  const [view, setView] = useState(() => {
    if (recoveryLink) return "password-reset";
    const kept = ["profile", "reference", "olympiad", "olympiad-problem", "olympiad-exam", "olympiad-exam-problem", ...(user ? [] : ["auth", "password-reset"])];
    return kept.includes(opened?.view) ? opened.view : "skilltree";
  }); // dazu lesson-in-progress | lesson-result | auth
  const [recovery, setRecovery] = useState({ link: recoveryLink, email: "" });
  const [activeLesson, setActiveLesson] = useState(null);
  const [lessonAttempt, setLessonAttempt] = useState(0);
  const [lessonResult, setLessonResult] = useState(null);
  const [lessonError, setLessonError] = useState(null);
  const [arrivedId, setArrivedId] = useState(null);
  const [problemId, setProblemId] = useState(opened?.problemId ?? null); // offene Olympiade-Aufgabe
  const [examId, setExamId] = useState(opened?.examId ?? null); // offene Probeklausur
  const [examRunning, setExamRunning] = useState(false);
  const [profileTab, setProfileTab] = useState({ tab: opened?.tab, visit: 0 });
  const [authMode, setAuthMode] = useState(opened?.mode ?? "login"); // login | register
  const [started, setStarted] = useState(false); // in dieser Sitzung schon eine Lektion geöffnet
  // Nachschlagen: was dort offen liegt. Hier statt auf der Seite, damit es den Wechsel überlebt.
  const [lookup, setLookup] = useState({ tab: "elements", element: 6, draft: null, substance: null }); // 6: Um Kohlenstoff geht es meistens.
  const [notice, setNotice] = useState(null); // { text, retry }: was gerade nicht ging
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
  // entry sagt dem Verlauf, was außer der Ansicht dazugehört; null, wenn der Browser selbst dorthin gegangen ist.
  const go = useCallback((target, change, kind, entry = {}) => {
    moves.current += 1;
    const update = () => {
      if (entry) viewHistory.visit({ view: target, ...entry });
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
  }, [viewHistory]);

  const previousView = useRef(view);
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    tracking?.pageview(`${window.location.origin}${window.location.pathname}#${view}`);
    main.current?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    const name = activeLesson && view.startsWith("lesson") ? lessonName(activeLesson) : null;
    const place = { profile: "Profil", practice: "Üben", reference: "Nachschlagen", olympiad: "Olympiade", "olympiad-problem": "Olympiade", "olympiad-exam": "Probeklausur", "olympiad-exam-problem": "Probeklausur", auth: "Anmelden", "password-reset": "Passwort zurücksetzen" }[view];
    document.title = name || place ? `${name ?? place} – ChemVibe` : "ChemVibe – Chemie zum Zusammenstecken";
  }, [view, activeLesson]);

  // Zurück in der Lektion steht die Seite wieder dort, wo man sie verlassen hat.
  useLayoutEffect(() => {
    if (view === "lesson-in-progress") document.documentElement.scrollTop = lessonScroll.current;
  }, [view]);

  // Die nächsten Ansichten vorladen, sobald die erste steht.
  useEffect(() => {
    const id = setTimeout(() => {
      [LessonInProgress, LessonResult, Profile, Practice, Reference, Olympiad, AuthForm, PasswordReset].forEach((View) => View.preload().catch(() => {}));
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
  const lessonLoads = useRef(0);
  const loadLessons = useCallback(async () => {
    const load = ++lessonLoads.current;
    const current = () => load === lessonLoads.current;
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
      if (!current()) return;
      const baseIds = new Set(BASE_LESSONS.map((lesson) => lesson.id));
      setLessons(inPathOrder([...BASE_LESSONS, ...published.filter((lesson) => !baseIds.has(lesson.id))]));
    } catch (err) {
      console.warn("Veröffentlichte Lektionen nicht verfügbar:", err.message);
      if (current()) setLessonsFailed(online); // Was schon geladen war, bleibt stehen.
    } finally {
      if (current()) setLessonsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => loadLessons(), 0);
    return () => clearTimeout(timer);
  }, [loadLessons]);

  // Gäste sehen, was sie in dieser Sitzung geschafft haben.
  // Was noch auf das Netz wartet, zählt für den Weg schon mit.
  const completed = useMemo(() => {
    if (!profile) return guestCompleted;
    const done = new Set(profile.completedLessons?.map((entry) => entry.lessonId));
    const waiting = unsaved.filter(({ lesson }) => !done.has(lesson.lessonId));
    if (!waiting.length) return profile.completedLessons;
    return [...(profile.completedLessons ?? []), ...waiting.map(({ lesson, finishedAt }) => ({ lessonId: lesson.lessonId, completedAt: finishedAt }))];
  }, [profile, guestCompleted, unsaved]);
  const completedIds = useMemo(
    () => new Set((completed ?? []).map((entry) => (typeof entry === "string" ? entry : entry.lessonId))),
    [completed]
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

  // Um Mitternacht (UTC) beginnt ein neuer Tag, und mit ihm eine neue Frage.
  const today = useToday();
  const daily = useMemo(
    () => (view === "skilltree" && user && profile ? dailyTask({ lessons, completed: profile.completedLessons, daily: profile.daily }, Date.parse(today)) : null),
    [view, user, profile, lessons, today]
  );

  // Die Tagesaufgabe ist zugleich eine Übungsantwort. Scheitert das Merken, bleibt die Tagesaufgabe ohne Fehler.
  const answerDailyQuestion = async (answer) => {
    await answerDaily(answer);
    const correct = daily?.lesson.id === answer.lessonId && daily.section === answer.section && solutionOf(daily.challenge) === answer.optionId;
    try {
      await recordPractice?.([{ lessonId: answer.lessonId, section: answer.section ?? null, correct }]);
    } catch (err) {
      console.warn("Übung konnte nicht gespeichert werden:", err?.message);
    }
  };

  // -------------------------------------------------------------------------
  // Wege durch die App
  // -------------------------------------------------------------------------
  const openLesson = (lesson, entry = { lessonId: lesson.id }) => {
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
    }, undefined, entry);
  };
  const selectLesson = (lesson) => openLesson(lesson);

  const goToSkillTree = (entry) => {
    const arrived = view.startsWith("lesson") ? activeLesson?.id ?? null : null;
    go("skilltree", () => {
      setArrivedId(arrived);
      setActiveLesson(null);
      setLessonResult(null);
      setLessonError(null);
    }, undefined, entry)?.then?.(() => setArrivedId(null));
  };
  const leaveLesson = () => goToSkillTree();

  const goToProfile = (tab, entry = { tab }) =>
    go("profile", () => setProfileTab(({ visit }) => ({ tab, visit: visit + 1 })), undefined, entry);

  const showOlympiad = (target, ids, entry = ids) =>
    go(target, () => {
      setProblemId(ids.problemId ?? null);
      setExamId(ids.examId ?? null);
    }, undefined, entry);
  const goToOlympiad = (entry) => showOlympiad("olympiad", {}, entry);
  const openProblem = (id, entry) => showOlympiad("olympiad-problem", { problemId: id }, entry);
  const openExam = (id, entry) => showOlympiad("olympiad-exam", { examId: id }, entry);
  const openExamProblem = (exam, id, entry) => showOlympiad("olympiad-exam-problem", { examId: exam, problemId: id }, entry);

  const navigate = (target) => {
    if (target === "skilltree") goToSkillTree();
    else if (target === "admin") setShowAdmin(true);
    else if (target === "reference") openLookup();
    else if (target === "olympiad") goToOlympiad();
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

  // Die Sitzung ist abgelaufen. Was noch nicht gespeichert ist, holt die Anmeldung nach.
  const signInAgain = () => {
    forgetSession();
    goToLogin();
  };

  const saveResult = async (result) => {
    const { id, title, category } = activeLesson;
    const { xpReward, score, heartsRemaining, timeSpent, repeated } = result;
    // Was schon vor dieser Lektion freigeschaltet war, ist danach nicht „neu“.
    const knownBadges = (getAchievements?.() ?? []).filter((badge) => badge.unlocked).map((badge) => badge.id);
    const move = moves.current;
    let outcome;
    try {
      outcome = await completeLesson(id, xpReward, score, heartsRemaining, title, category, timeSpent);
    } catch (err) {
      console.error("Fehler beim Abschluss der Lektion:", err);
      if (move !== moves.current) return; // Wer schon weitergegangen ist, findet die Lektion offen im Lernpfad.
      const signedOut = isSignedOut(err);
      let message = "Die Lektion konnte nicht gespeichert werden.";
      if (signedOut) message = "Du bist nicht mehr angemeldet. Melde dich an, dann speichern wir die Lektion.";
      else if (isConnectionError(err)) message = "Keine Verbindung. Die Lektion wird gespeichert, sobald du wieder online bist.";
      setLessonError({
        message,
        signIn: signedOut ? signInAgain : undefined,
        retry: () => {
          setLessonError(null);
          return saveResult(result);
        },
      });
      return; // Nicht zum Ergebnis wechseln, solange nichts gespeichert ist
    }
    clearDraft(id);
    tracking?.track("lesson_completed", { props: { lessonId: id, category, xpReward, score } });
    if (move !== moves.current) return;
    const show = () => {
      setLessonError(null);
      // Wie viele XP es gibt, entscheidet der Server nach der Schwierigkeit.
      setLessonResult({ ...result, xpReward: outcome?.lessonEntry?.xpEarned ?? xpReward, knownBadges, built: built.current, leveledUp: Boolean(outcome?.leveledUp) && !repeated });
    };
    go("lesson-result", show, "reveal", { lessonId: id });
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
    setNotice(null);
    try {
      await Reference.preload();
    } catch {
      if (move === moves.current) setNotice({ text: "Das Nachschlagewerk konnte nicht geladen werden.", retry: openLookup });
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
    go("lesson-in-progress", undefined, undefined, { lessonId: activeLesson.id });
  };

  const goToLogin = () => go("auth", () => setAuthMode("login"), undefined, { mode: "login" });
  const goToRegister = () => go("auth", () => setAuthMode("register"), undefined, { mode: "register" });
  const goToPasswordReset = (email = "") => go("password-reset", () => setRecovery({ link: null, email }));

  const handleLogout = async () => {
    setNotice(null);
    try {
      await logout();
    } catch {
      setNotice({ text: "Abmelden geht nur mit Verbindung. Du bist noch angemeldet.", retry: handleLogout });
      return;
    }
    goToSkillTree();
  };

  // -------------------------------------------------------------------------
  // Üben: eine Runde legt ihre Fragen beim Start fest. Was danach gespeichert wird, ändert sie nicht.
  // -------------------------------------------------------------------------
  const [round, setRound] = useState({ questions: [], count: 0 }); // count ist der Schlüssel, damit jede Runde frisch beginnt
  const openPractice = (entry) => {
    const questions = profile
      ? practiceRound({ lessons, completed: profile.completedLessons, practice: profile.practice }).map((task) => ({
          ...task,
          marked: profile.practice?.[placeOf(task)]?.wrong === true,
        }))
      : [];
    if (!questions.length) return goToSkillTree(entry);
    return go("practice", () => setRound(({ count }) => ({ questions, count: count + 1 })), undefined, entry);
  };

  // Zurück- und Vorwärts-Taste. Was es nicht mehr gibt, führt auf den Lernpfad.
  const showEntry = useEvent((entry) => {
    const lesson = lessons.find((item) => item.id === entry.lessonId);
    if (entry.view === "lesson-in-progress" && activeLesson?.id === entry.lessonId && lessonWaits) {
      resumeClock();
      go("lesson-in-progress", undefined, undefined, null);
    } else if (entry.view === "lesson-in-progress" && lesson) openLesson(lesson, null);
    else if (entry.view === "profile") goToProfile(entry.tab, null);
    else if (entry.view === "reference") go("reference", () => setLessonWaits(false), undefined, null);
    else if (entry.view === "olympiad") goToOlympiad(null);
    else if (entry.view === "olympiad-problem") openProblem(entry.problemId, null);
    else if (entry.view === "olympiad-exam") openExam(entry.examId, null);
    else if (entry.view === "olympiad-exam-problem") openExamProblem(entry.examId, entry.problemId, null);
    else if (entry.view === "practice") openPractice(null);
    else if (["auth", "password-reset"].includes(entry.view) && !user) go(entry.view, () => entry.mode && setAuthMode(entry.mode), undefined, null);
    else goToSkillTree(null);
  });
  useEffect(() => viewHistory.listen(showEntry), [viewHistory, showEntry]);

  // Die App stellt selbst ein, wo eine Ansicht beginnt.
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  }, []);

  // Nach dem Neuladen mitten in einer Lektion: dort weiter, sobald ihre Daten da sind.
  const continueLesson = useEvent(() => {
    const lesson = lessons.find((item) => item.id === resume);
    if (!lesson && lessonsLoading) return;
    setResume(null);
    if (lesson) openLesson(lesson);
    else goToSkillTree();
  });
  useEffect(() => {
    if (resume && !profileLoading) continueLesson();
  }, [resume, profileLoading, lessons, lessonsLoading, continueLesson]);

  // Der Account ist weg: Die Sitzungsprüfung meldet ab, danach beginnt alles wie beim ersten Besuch.
  const handleAccountDeleted = async () => {
    forgetSession();
    go("skilltree", () => setStarted(false));
  };

  const handleAuthSuccess = (action) => {
    if (action === "switch") {
      const mode = authMode === "login" ? "register" : "login";
      viewHistory.visit({ view: "auth", mode });
      setAuthMode(mode);
    } else go("skilltree");
  };

  // Das Netz ist zurück: nachholen, was vorhin nicht ging. Eine wartende Lektion speichert sich selbst.
  useReconnect(() => {
    if (lessonsFailed) loadLessons();
    if (user && !lessonError) refresh?.();
  });

  // Olympiade-Aufgaben kommen vom Backend, in der Demo aus der App. Gäste haben keine Quelle.
  const demo = !client?.config?.project;
  const userId = user?.$id;
  const olympiad = useMemo(() => (demo ? olympiadDemo : userId ? olympiadFor(userId) : null), [demo, userId]);

  // Die Karte „Üben“ gibt es nur mit Profil, also mit Account oder in der Demo, und erst ab einer Frage.
  const practice = useMemo(() => {
    if (view !== "skilltree" || !profile || !(user || demo)) return null;
    const counts = practiceCounts({ lessons, completed: profile.completedLessons, practice: profile.practice });
    return counts.total >= 1 ? counts : null;
  }, [view, profile, user, demo, lessons]);

  if (profileLoading) return <LoadingScreen message="Lade Profil …" />;
  if (user && !profile && profileError) {
    const signedOut = profileError === "signed-out";
    return (
      <Unreachable
        title={signedOut ? "Du bist nicht mehr angemeldet" : undefined}
        text={signedOut ? "Melde dich neu an, dann ist dein Fortschritt wieder da." : "Dein Profil lässt sich gerade nicht laden. Dein Fortschritt ist sicher."}
        onRetry={refresh}
        other={signedOut ? { label: "Anmelden", go: signInAgain } : { label: "Abmelden", go: () => logout().catch(() => {}) }}
      />
    );
  }
  if (resume) return <LoadingScreen message="Lade Lektion …" />;

  // Die Startseite sehen nur Neue. Wer schon gelernt hat, landet direkt im Pfad.
  const landing = view === "skilltree" && !user && !started && !draft && completedIds.size === 0;

  // Veröffentlichte Lektionen gibt es nur mit Account. In der Demo gibt es keine Accounts.
  const needsAccount = !user && Boolean(client?.config?.project);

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

  // In der Lektion und in der Klausur übernimmt deren eigene Leiste.
  const focused = view === "lesson-in-progress" || (view === "olympiad-exam" && examRunning);

  return (
    <>
      {/* Die Olympiade sagt selbst, was mit den Antworten passiert. */}
      <OfflineNotice saves={Boolean(user) && !view.startsWith("olympiad")} />
      {!focused && (
        <Header
          view={view}
          user={user}
          isAdmin={isAdmin}
          show={landing}
          onNavigate={navigate}
          onLogin={goToLogin}
          onLogout={handleLogout}
        />
      )}
      <main ref={main} tabIndex={-1} className="outline-none focus-visible:outline-none">
        <ErrorBoundary inside resetKey={`${view} ${lessonAttempt} ${profileTab.visit} ${examId} ${problemId}`}>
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
              completed={completed}
              loading={lessonsLoading}
              failed={lessonsFailed}
              draft={draft}
              arrivedId={arrivedId}
              daily={daily}
              onDaily={answerDailyQuestion}
              practice={practice}
              onPractice={() => openPractice()}
              onStart={selectLesson}
              onRetry={loadLessons}
              onRegister={needsAccount ? goToRegister : undefined}
              onLogin={goToLogin}
            />
          )}
          {/* Beim Nachschlagen bleibt die Lektion eingehängt und wartet: Aufbau, Schritt und Fortschritt stehen. */}
          {activeLesson && (view === "lesson-in-progress" || (view === "reference" && lessonWaits)) && (
            <div key={`${activeLesson.id}-${lessonAttempt}`} hidden={view !== "lesson-in-progress"}>
              <LessonInProgress
                lesson={activeLesson}
                alreadyDone={Boolean(profile) && completedIds.has(activeLesson.id)}
                error={lessonError}
                onBuilt={(molecule) => {
                  built.current = molecule;
                }}
                onComplete={handleChallengeComplete}
                onPause={pauseClock}
                onResume={resumeClock}
                onLookup={openLookup}
                onBack={leaveLesson}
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
          {view.startsWith("olympiad") && (
            <Olympiad
              source={olympiad}
              problemId={problemId}
              examId={examId}
              lessons={lessons}
              sound={profile?.settings?.sound ?? true}
              onOpen={(id) => openProblem(id)}
              onBack={() => goToOlympiad()}
              onExam={(id) => openExam(id)}
              onExamProblem={(exam, id) => openExamProblem(exam, id)}
              onLesson={selectLesson}
              onRunning={setExamRunning}
              onHandedIn={recordProblem}
              onRegister={goToRegister}
              onLogin={goToLogin}
            />
          )}
          {view === "lesson-result" && activeLesson && lessonResult && (
            <LessonResult
              lesson={activeLesson}
              {...lessonResult}
              nextLesson={nextLesson}
              onNextLesson={() => (nextLesson ? selectLesson(nextLesson) : goToSkillTree())}
              onReviewMistakes={() => selectLesson(activeLesson)}
              onRegister={goToRegister}
              onBackToSkillTree={leaveLesson}
            />
          )}
          {view === "practice" && (
            <Practice
              key={round.count}
              questions={round.questions}
              onRecord={recordPractice}
              onLesson={selectLesson}
              onAgain={() => openPractice()}
              onBack={() => goToSkillTree()}
            />
          )}
          {view === "profile" && (
            <Profile
              key={profileTab.visit}
              initialTab={profileTab.tab}
              user={user}
              allLessons={lessons}
              onRetryLesson={selectLesson}
              onBack={leaveLesson}
              onLogin={goToLogin}
              onRegister={goToRegister}
              onLogout={handleLogout}
              onAccountDeleted={handleAccountDeleted}
            />
          )}
          {view === "auth" && <AuthForm mode={authMode} onSuccess={handleAuthSuccess} onForgot={goToPasswordReset} />}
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
        </ErrorBoundary>
      </main>
      {!focused && <Footer />}
      {notice && (
        <Toast onClose={() => setNotice(null)} action={{ label: "Erneut versuchen", go: notice.retry }}>{notice.text}</Toast>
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
