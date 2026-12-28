import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import LessonActivity, { isSupportedChallengeType } from "./LessonActivity";
import { countAtomsByType } from "../utils/formatUtils";
import { activityLabel } from "../utils/labels";

const LESSON_XP_REWARD = 30;

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------
function parseJsonField(value) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch (err) {
    console.warn("Fehler beim Parsen eines Lektionsfelds:", err.message);
    return null;
  }
}

function normalizeChallenge(value) {
  const parsed = parseJsonField(value);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
}

function buildSections(lesson) {
  const rawSections = parseJsonField(lesson?.sections);
  if (Array.isArray(rawSections) && rawSections.length > 0) {
    return rawSections
      .filter((s) => s && typeof s === "object")
      .map((s, i) => ({
        // Generierte IDs können doppelt vorkommen, der Index ist immer eindeutig.
        id: `section-${i}`,
        title: s.title || `Abschnitt ${i + 1}`,
        type: s.type || "theory",
        content: s.content,
        challenge: normalizeChallenge(s.challenge),
      }));
  }
  const sections = [];
  if (lesson?.theory) {
    sections.push({ id: "theory", title: "Theorie", type: "theory", content: lesson.theory });
  }
  const challenge = normalizeChallenge(lesson?.challenge);
  if (challenge) {
    sections.push({ id: "challenge", title: "Herausforderung", type: "challenge", challenge });
  }
  return sections;
}

/** Aufgabe, die hier gelöst werden kann und muss, bevor die Lektion zählt. */
const isRequired = (section) =>
  section.type === "challenge" && isSupportedChallengeType(section.challenge);

function buildHints(challenge) {
  if (!isSupportedChallengeType(challenge)) return [];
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
// Fortschritts-Anzeige der gesamten Lektion
// ---------------------------------------------------------------------------
function ProgressBar({ lessonPct }) {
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
  onBack,
}) {
  const { profile, loseHeart } = useUserProfile();
  const hearts = profile?.hearts ?? 3;

  const sections = useMemo(() => buildSections(lesson), [lesson]);
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const currentSection = sections[currentSectionIndex];
  const hints = useMemo(() => buildHints(currentSection?.challenge), [
    currentSection?.challenge,
  ]);
  const [completedSections, setCompletedSections] = useState(() => new Set());
  const [hintIndex, setHintIndex] = useState(0);
  const [hintsVisible, setHintsVisible] = useState(false);
  const [heartsShaking, setHeartsShaking] = useState(false);

  const prevHeartsRef = useRef(hearts);
  const finishingRef = useRef(false);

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

  const isLastSection = currentSectionIndex >= sections.length - 1;
  const openChallenges = sections.filter((s) => isRequired(s) && !completedSections.has(s.id));
  const hasSkippedChallenges = openChallenges.some((s) => s !== currentSection);

  // Eine Aufgabe im letzten Abschnitt beendet die Lektion direkt, sobald alle
  // Aufgaben erledigt sind. Sonst geht es über den Abschluss-Button weiter.
  const handleChallengeComplete = useCallback(
    async (xpReward, score, heartsRemaining) => {
      if (!currentSection) return;
      const nextCompleted = new Set(completedSections).add(currentSection.id);
      setCompletedSections(nextCompleted);
      const allDone = sections.every((s) => !isRequired(s) || nextCompleted.has(s.id));
      if (isLastSection && allDone && onComplete) {
        await onComplete(xpReward, score, heartsRemaining);
      }
    },
    [onComplete, currentSection, completedSections, sections, isLastSection]
  );

  const finishLesson = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    try {
      if (onComplete) {
        await onComplete(LESSON_XP_REWARD);
      }
    } finally {
      finishingRef.current = false;
    }
  }, [onComplete]);

  // Theorie-Abschnitte und nicht darstellbare Aufgaben gelten mit dem Weitergehen als erledigt.
  const goToNextSection = useCallback(() => {
    if (!currentSection || isLastSection) return;
    if (!isRequired(currentSection)) {
      setCompletedSections((prev) => new Set(prev).add(currentSection.id));
    }
    setCurrentSectionIndex((prev) => prev + 1);
  }, [currentSection, isLastSection]);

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
    <div>
      {/* Werkzeugleiste: Zurück, Titel, Herzen, Hinweis */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 shrink-0 rounded-[var(--chemvibe-radius-sm)] bg-[var(--chemvibe-glass)] hover:bg-[var(--chemvibe-glass-strong)] flex items-center justify-center text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)]"
            title="Zurück zum Lernpfad"
            aria-label="Zurück zum Lernpfad"
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="truncate text-lg font-bold text-[var(--chemvibe-ink)] font-serif">{lesson?.title}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <HeartsDisplay hearts={hearts} shaking={heartsShaking} />
          {hints.length > 0 && (
            <button
              type="button"
              onClick={toggleHints}
              aria-expanded={hintsVisible}
              className="px-3 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)]"
            >
              Hinweis
            </button>
          )}
        </div>
      </div>

            {/* Fortschritts-Anzeige */}
            <div className="mb-6">
              <ProgressBar lessonPct={lessonPct} />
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
                {!isLastSection && (
                  <button
                    onClick={goToNextSection}
                    className="px-4 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold transition-all bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)] btn-press"
                  >
                    Nächste ▶
                  </button>
                )}
                {isLastSection && openChallenges.length === 0 && (
                  <button
                    type="button"
                    onClick={finishLesson}
                    className="px-4 py-2 rounded-[var(--chemvibe-radius)] text-sm font-bold transition-all bg-[var(--chemvibe-indigo)] text-white hover:bg-[var(--chemvibe-indigo)]/90 btn-press"
                  >
                    Lektion abschließen
                  </button>
                )}
              </div>
            </div>

            {isLastSection && hasSkippedChallenges && (
              <p role="status" className="mb-6 text-sm text-[var(--chemvibe-muted)]">
                Löse noch die offenen Aufgaben in den vorherigen Abschnitten, um die Lektion abzuschließen.
              </p>
            )}

            <div className="chemvibe-slide shadow-xl overflow-hidden">
              {/* Theorie-Panel */}
              {currentSection?.type === "theory" && currentSection?.content && (
                <div
                  className="p-8 border-b border-[var(--chemvibe-border)] bg-[var(--chemvibe-glass)]"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)] border border-[var(--chemvibe-border)]">
                      {lesson?.category}
                    </span>
                    <span className="text-xs text-[var(--chemvibe-muted)]">• Theorie</span>
                  </div>
                  <h2 className="text-2xl font-bold text-[var(--chemvibe-ink)] mb-3 font-serif">
                    {currentSection?.title || lesson?.title}
                  </h2>
                  <div className="prose prose-sm text-[var(--chemvibe-ink-secondary)] leading-relaxed max-w-none">
                    {renderTheoryContent(currentSection?.content || "")}
                  </div>
                </div>
              )}

              {/* Activity panel */}
              <div className="p-8">
                {currentSection?.type === "challenge" && (
                  <>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold text-[var(--chemvibe-ink)] font-serif">
                        {isRequired(currentSection)
                          ? activityLabel(currentSection.challenge.type)
                          : "Aufgabe"}
                      </h3>
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--chemvibe-amber-soft)] text-[var(--chemvibe-amber)] border border-[var(--chemvibe-border)]">
                        Aktivität
                      </span>
                    </div>
                    <LessonActivity
                      key={currentSectionIndex}
                      challenge={currentSection.challenge}
                      onComplete={handleChallengeComplete}
                      onLoseHeart={loseHeart}
                      xpReward={LESSON_XP_REWARD}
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
                  <h4 className="font-bold text-[var(--chemvibe-amber)] text-sm uppercase tracking-wider font-serif">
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
