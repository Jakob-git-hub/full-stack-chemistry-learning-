import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import LessonActivity from "./LessonActivity";
import { countAtomsByType } from "../utils/formatUtils";

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------
function buildSections(lesson) {
  if (lesson?.sections && lesson.sections.length > 0) {
    return lesson.sections.map((s, i) => ({
      id: s.id || `section-${i}`,
      title: s.title || `Abschnitt ${i + 1}`,
      type: s.type || "theory",
      content: s.content,
    }));
  }
  const sections = [];
  if (lesson?.theory) {
    sections.push({ id: "theory", title: "Theorie", type: "theory", content: lesson.theory });
  }
  if (lesson?.challenge) {
    sections.push({ id: "challenge", title: "Herausforderung", type: "challenge", challenge: lesson.challenge });
  }
  return sections;
}

function buildHints(challenge) {
  if (!challenge) return [];
  if (challenge.type === "tutorial" || challenge.type === "quiz") return [];
  const hints = [];
  const counts = countAtomsByType(challenge.target_atoms);
  if (counts.carbon) {
    hints.push(`Du benötigst ${counts.carbon} Kohlenstoffatom${counts.carbon > 1 ? "e" : ""}.`);
  }
  if (counts.oxygen) {
    hints.push(`Füge ${counts.oxygen} Sauerstoffatom${counts.oxygen > 1 ? "e" : ""} hinzu.`);
  }
  if (counts.nitrogen) {
    hints.push(`Füge ${counts.nitrogen} Stickstoffatom${counts.nitrogen > 1 ? "e" : ""} hinzu.`);
  }
  if (challenge.target_smiles) {
    hints.push(`Die Ziel-SMILES lautet: ${challenge.target_smiles}.`);
  }
  hints.push("Aktiviere den Bindungsmodus, um Atome miteinander zu verbinden.");
  hints.push("Tipp: Platziere die Atome zuerst, dann verbinde sie mit Bindungen.");
  return hints;
}

// ---------------------------------------------------------------------------
// "Wusstest du?"-Callout-Box (glasig, warm)
// ---------------------------------------------------------------------------
function DidYouKnow({ fact }) {
  return (
    <div className="p-5 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-amber-soft)] bg-[var(--chemvibe-amber-soft)] backdrop-blur-sm shadow-sm">
      <div className="flex items-start gap-3 mb-2">
        <svg className="w-5 h-5 shrink-0 text-[var(--chemvibe-amber)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 012-2h2a2 2 0 012 2v6m0 0H5a2 2 0 01-2-2V6a2 2 0 012-2h2a2 2 0 012 2v2m2-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z" />
        </svg>
        <div>
          <p className="font-bold text-[var(--chemvibe-amber)] text-sm uppercase tracking-wider">
            Wusstest du schon?
          </p>
          <p className="text-[var(--chemvibe-amber)] text-sm leading-relaxed">{fact}</p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Animierter XP-Zähler (tickt hoch in Echtzeit)
// ---------------------------------------------------------------------------
function AnimatedXPCounter({ xp }) {
  const [displayed, setDisplayed] = useState(0);
  useEffect(() => {
    if (xp <= 0) {
      const id = requestAnimationFrame(() => {
        setDisplayed(0);
      });
      return () => cancelAnimationFrame(id);
    }
    const startTime = performance.now();
    const duration = 900;
    let frame;
    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(ease * xp));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [xp]);
  return (
    <span className="flex items-center gap-1.5 text-[var(--chemvibe-indigo)] font-bold text-sm">
      <svg className="w-4 h-4 shrink-0 text-[var(--chemvibe-amber)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
      </svg>
      {displayed} XP
    </span>
  );
}

// ---------------------------------------------------------------------------
// Fortschritts-Anzeige (Lektion gesamt + Theorie/Challenge + Abschnitt)
// ---------------------------------------------------------------------------
function ProgressBar({ lessonPct, theoryPct, challengePct, currentSection, totalSections }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-semibold text-[var(--chemvibe-ink-secondary)] uppercase tracking-wider">
          Lektion Fortschritt
        </span>
        <span className="text-xs font-bold text-[var(--chemvibe-indigo)]">{Math.round(lessonPct)}%</span>
      </div>
      <div className="w-full bg-[var(--chemvibe-muted-soft)] rounded-full h-3 overflow-hidden border border-[var(--chemvibe-border)]">
        <div
          className="h-full bg-gradient-to-r from-[var(--chemvibe-indigo)] to-[var(--chemvibe-emerald)] transition-all duration-700"
          style={{ width: `${Math.round(lessonPct)}%` }}
        ></div>
      </div>
      <div className="flex justify-between text-xs text-[var(--chemvibe-muted)] mt-1">
        <span>Theorie {theoryPct}%</span>
        <span>Aktivität {challengePct}%</span>
      </div>
      <div className="flex items-center gap-2 text-xs text-[var(--chemvibe-muted)]">
        <span className="font-semibold">{currentSection}</span>
        <span>/</span>
        <span className="font-medium text-[var(--chemvibe-ink-secondary)]">{totalSections}</span>
        <span className="ml-auto text-[var(--chemvibe-muted)]">Abschnitt</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Herzen-Anzeige mit Lebensverlust-Feedback (Bounce-Animation bei Verlust)
// ---------------------------------------------------------------------------
function HeartsDisplay({ hearts, shaking }) {
  return (
    <div className={`flex items-center gap-1.5 ${shaking ? "animate-bounce" : ""}`}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={`text-2xl transition-transform duration-200 shrink-0 ${
            i <= hearts ? "text-[var(--chemvibe-rose)]" : "text-[var(--chemvibe-muted-soft)]"
          }`}
          aria-hidden="true"
        >
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </svg>
        </span>
      ))}
      <span className="ml-1 text-xs font-semibold text-[var(--chemvibe-muted)]">{hearts} / 3</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Während der Lektion (Theory + Molecule Builder + Fortschritt + Herzen + Hinweise)
// ---------------------------------------------------------------------------
export default function LessonInProgress({
  lesson,
  onComplete,
  onPause,
  onResume,
  onBack,
}) {
  const { profile, loseHeart } = useUserProfile();
  const hearts = profile?.hearts ?? 3;
  const xp = profile?.xp ?? 0;
  const level = profile?.level ?? 1;
  const streak = profile?.streak ?? 0;

  const sections = useMemo(() => buildSections(lesson), [lesson]);
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const currentSection = sections[currentSectionIndex];
  const hints = useMemo(() => buildHints(currentSection?.challenge), [
    currentSection?.challenge,
  ]);
  const [completedSections, setCompletedSections] = useState(new Set());
  const [theoryPct, setTheoryPct] = useState(0);
  const [challengePct, setChallengePct] = useState(0);
  const [xpEarnedThisLesson, setXpEarnedThisLesson] = useState(0);
  const [hintIndex, setHintIndex] = useState(0);
  const [hintsVisible, setHintsVisible] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [heartsShaking, setHeartsShaking] = useState(false);

  const prevHeartsRef = useRef(hearts);

  // Herz-Verlust-Animation auslösen
  useEffect(() => {
    if (prevHeartsRef.current > hearts) {
      setHeartsShaking(true);
      setTimeout(() => setHeartsShaking(false), 500);
    }
    prevHeartsRef.current = hearts;
  }, [hearts]);

  const lessonPct =
    sections.length > 0 ? Math.round((completedSections.size / sections.length) * 100) : 0;

  const togglePause = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      if (next) onPause?.();
      else onResume?.();
      return next;
    });
  }, [onPause, onResume]);

  const handleLoseHeart = useCallback(async () => {
    await loseHeart();
  }, [loseHeart]);

  const handleTheoryScroll = useCallback(() => {
    setTheoryPct(100);
    const sectionId = sections[currentSectionIndex]?.id || "theory";
    setCompletedSections((prev) => {
      const next = new Set(prev);
      next.add(sectionId);
      return next;
    });
  }, [currentSectionIndex, sections]);

  const handleChallengeComplete = useCallback(
    async (xpReward, score, heartsRemaining) => {
      setChallengePct(100);
      const sectionId = sections[currentSectionIndex]?.id || "challenge";
      setCompletedSections((prev) => {
        const next = new Set(prev);
        next.add(sectionId);
        return next;
      });
      setXpEarnedThisLesson((prev) => prev + xpReward);
      if (onComplete) {
        await onComplete(xpReward, score, heartsRemaining);
      }
    },
    [onComplete, currentSectionIndex, sections]
  );

  const goToNextSection = useCallback(() => {
    setCurrentSectionIndex((prev) =>
      prev < sections.length - 1 ? prev + 1 : prev
    );
  }, [sections.length]);

  const goToPrevSection = useCallback(() => {
    setCurrentSectionIndex((prev) => (prev > 0 ? prev - 1 : prev));
  }, []);

  const toggleHints = useCallback(() => {
    setHintsVisible((prev) => !prev);
  }, []);

  const revealNextHint = useCallback(() => {
    setHintIndex((prev) => (prev + 1) % Math.max(hints.length, 1));
    setHintsVisible(true);
  }, [hints.length]);

  return (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      {/* Kopfzeile (Glasmorphism) mit XP, Herzen, Pause, Hinweis */}
      <header className="bg-[var(--chemvibe-glass)] backdrop-blur-md border-b border-[var(--chemvibe-border)] sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={onBack}
                className="w-10 h-10 rounded-[var(--chemvibe-radius-sm)] bg-[var(--chemvibe-glass)] hover:bg-[var(--chemvibe-glass-strong)] flex items-center justify-center text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)]"
                title="Zurück zum Lernpfad"
              >
                <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M19 12H5M5 12l4-4-4-4" />
                </svg>
              </button>
              <div className="hidden sm:flex flex-col">
                <h1 className="font-bold text-sm text-[var(--chemvibe-ink)] chemvibe-serif">ChemVibe</h1>
                <p className="text-xs text-[var(--chemvibe-muted)]">{lesson?.title}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <AnimatedXPCounter xp={xpEarnedThisLesson} />
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-[var(--chemvibe-radius-sm)] bg-[var(--chemvibe-glass)] border border-[var(--chemvibe-border)]">
                <span className="text-[var(--chemvibe-amber)] font-bold text-sm flex items-center gap-1">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9m2 3h1v2a2 2 0 012 2h2a2 2 0 012-2v-2h1m0 0l3 3m-3-3l3-3" />
                </svg>
                {streak}
              </span>
                <span className="text-xs text-[var(--chemvibe-muted)]">Streak</span>
              </div>
              <div className="hidden sm:flex items-center gap-1 px-3 py-1.5 rounded-[var(--chemvibe-radius-sm)] bg-[var(--chemvibe-glass)] border border-[var(--chemvibe-border)]">
                <span className="text-[var(--chemvibe-indigo)] font-bold text-sm flex items-center gap-1">
                  <svg className="w-4 h-4 shrink-0 text-[var(--chemvibe-amber)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                  </svg>
                  {xp}
                </span>
                <span className="text-xs text-[var(--chemvibe-muted)]">XP · Level {level}</span>
              </div>
              <HeartsDisplay hearts={hearts} shaking={heartsShaking} />
              <button
                onClick={togglePause}
                className={`px-4 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold transition-all border ${
                  isPaused
                    ? "bg-[var(--chemvibe-emerald-soft)] text-[var(--chemvibe-emerald)] border-[var(--chemvibe-emerald-soft)]"
                    : "bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)]"
                }`}
              >
                {isPaused ? "▶ Fortsetzen" : "⏸ Pause"}
              </button>
              {hints.length > 0 && (
                <button
                  onClick={toggleHints}
                  className="px-3 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)]"
                  title="Hinweis"
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 012-2h2a2 2 0 012 2v6m0 0H5a2 2 0 01-2-2V6a2 2 0 012-2h2a2 2 0 012 2v2m2-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z" />
                  </svg>
                  Hinweis
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {isPaused && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center">
          <div className="chemvibe-slide shadow-2xl p-8 text-center max-w-md mx-auto">
            <div className="text-4xl mb-4">⏸</div>
            <h2 className="text-xl font-bold text-[var(--chemvibe-ink)] mb-2 chemvibe-serif">Lektion pausiert</h2>
            <p className="text-[var(--chemvibe-muted)] mb-6">
              Nimm dir eine kurze Pause. Dein Fortschritt wird gespeichert.
            </p>
            <button
              onClick={togglePause}
              className="px-6 py-3 rounded-[var(--chemvibe-radius)] font-semibold bg-[var(--chemvibe-indigo)] text-white hover:bg-[var(--chemvibe-indigo)]/90 btn-press"
            >
              Weiterlernen
            </button>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-6 py-8">
        {!isPaused && (
          <>
            {/* Fortschritts-Anzeige */}
            <div className="mb-6">
              <ProgressBar
                lessonPct={lessonPct}
                theoryPct={theoryPct}
                challengePct={challengePct}
                currentSection={currentSectionIndex + 1}
                totalSections={sections.length}
              />
            </div>

            {/* Lektions-Navigation (Vorherige / Nächster Abschnitt) */}
            <div className="flex items-center justify-between mb-6">
              <div className="text-sm text-[var(--chemvibe-muted)]">
                Abschnitt {currentSectionIndex + 1} von {sections.length}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={goToPrevSection}
                  disabled={currentSectionIndex === 0}
                  className="px-4 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)] btn-press"
                >
                  ◀ Vorherige
                </button>
                <button
                  onClick={goToNextSection}
                  disabled={currentSectionIndex === sections.length - 1}
                  className="px-4 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)] btn-press"
                >
                  Nächste ▶
                </button>
              </div>
            </div>

            <div className="chemvibe-slide shadow-xl overflow-hidden">
              {/* Theorie-Panel */}
              {currentSection?.type === "theory" && currentSection?.content && (
                <div
                  onScroll={handleTheoryScroll}
                  className="p-8 border-b border-[var(--chemvibe-border)] bg-[var(--chemvibe-glass)]"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] border border-[var(--chemvibe-border)]">
                      {lesson?.category}
                    </span>
                    <span className="text-xs text-[var(--chemvibe-muted)]">• Theorie</span>
                  </div>
                  <h2 className="text-2xl font-bold text-[var(--chemvibe-ink)] mb-3 chemvibe-serif">
                    {currentSection?.title || lesson?.title}
                  </h2>
                  <div className="prose prose-sm text-[var(--chemvibe-ink-secondary)] leading-relaxed max-w-none">
                    {renderTheoryContent(currentSection?.content || "")}
                  </div>
                </div>
              )}

              {/* Activity panel */}
              <div className="p-8">
                {currentSection?.type === "challenge" && currentSection?.challenge && (
                  <>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold text-[var(--chemvibe-ink)] chemvibe-serif">
                        {currentSection.challenge.type === "tutorial"
                          ? "Geführtes Tutorial"
                          : currentSection.challenge.type === "quiz"
                          ? "Wissens-Quiz"
                          : "Molekül-Baukasten"}
                      </h3>
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--chemvibe-amber-soft)] text-[var(--chemvibe-amber)] border border-[var(--chemvibe-border)]">
                        Aktivität
                      </span>
                    </div>
                    <LessonActivity
                      challenge={currentSection.challenge}
                      onComplete={handleChallengeComplete}
                      onLoseHeart={handleLoseHeart}
                      xpReward={30}
                    />
                  </>
                )}
              </div>
            </div>

            {/* Hinweis-System */}
            {hintsVisible && hints.length > 0 && (
              <div className="mt-6 p-5 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-amber-soft)] bg-[var(--chemvibe-amber-soft)] backdrop-blur-sm shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <svg className="w-5 h-5 shrink-0 text-[var(--chemvibe-amber)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 012-2h2a2 2 0 012 2v6m0 0H5a2 2 0 01-2-2V6a2 2 0 012-2h2a2 2 0 012 2v2m2-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z" />
                  </svg>
                  <h4 className="font-bold text-[var(--chemvibe-amber)] text-sm uppercase tracking-wider chemvibe-serif">
                    Hinweis
                  </h4>
                </div>
                <p className="text-[var(--chemvibe-amber)] text-sm leading-relaxed mb-4">
                  {hints[hintIndex % hints.length]}
                </p>
                <button
                  onClick={revealNextHint}
                  className="px-4 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold text-[var(--chemvibe-amber)] bg-[var(--chemvibe-amber-soft)] hover:bg-[var(--chemvibe-border)] transition btn-press"
                >
                  {hints.length > 1 ? "Nächster Tipp" : "Schließen"}
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Theorie-Inhalt rendern: Formeln + "Wusstest du?"-Callouts
// ---------------------------------------------------------------------------
function renderTheoryContent(theory) {
  // Einfache Aufteilung: Absätze, wobei "💡 Wusstest du?" als Callout erkannt wird
  const paragraphs = theory.split("\n\n").filter(Boolean);
  return paragraphs.map((para, i) => {
    const trimmed = para.trim();
    if (trimmed.startsWith("💡") || trimmed.startsWith("Wusstest du")) {
      const fact = trimmed.replace(/^(💡\s*Wusstest du\s*(schon)?[:-]?\s*)/i, "");
      return <DidYouKnow key={i} fact={fact} />;
    }
    return (
      <p key={i} className="mb-4 text-[var(--chemvibe-muted)] leading-relaxed text-sm">
        {trimmed}
      </p>
    );
  });
}
