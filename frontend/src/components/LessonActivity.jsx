import { useState } from "react";
import MoleculeBuilder from "./MoleculeBuilder";

function TutorialActivity({ challenge, onComplete, xpReward }) {
  const [completed, setCompleted] = useState(false);

  const completeTutorial = () => {
    if (completed) return;
    setCompleted(true);
    onComplete?.(xpReward);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-[var(--chemvibe-ink-secondary)]">{challenge?.question}</p>
      <ol className="space-y-3">
        {(challenge?.steps || []).map((step, index) => (
          <li key={`${step.title}-${index}`} className="rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-amber-soft)] p-4">
            <h4 className="font-bold text-[var(--chemvibe-ink)]">
              {index + 1}. {step.title}
            </h4>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--chemvibe-ink-secondary)]">
              {step.content}
            </p>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={completeTutorial}
        disabled={completed}
        className="rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-indigo)] px-5 py-3 text-sm font-bold text-white transition-all hover:bg-[var(--chemvibe-indigo)]/90 btn-press disabled:cursor-default disabled:bg-[var(--chemvibe-emerald)] disabled:opacity-80"
      >
        {completed ? "Tutorial abgeschlossen" : "Tutorial abschließen"}
      </button>
    </div>
  );
}

function QuizActivity({ challenge, onComplete, onLoseHeart, xpReward }) {
  const [selectedOptionId, setSelectedOptionId] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [completed, setCompleted] = useState(false);

  const checkAnswer = async () => {
    if (!selectedOptionId || completed) return;
    const correct = selectedOptionId === challenge?.correct_option_id;
    setFeedback({ correct });
    if (correct) {
      setCompleted(true);
      onComplete?.(xpReward);
    } else {
      await onLoseHeart?.();
    }
  };

  return (
    <div>
      <p className="text-sm leading-6 text-[var(--chemvibe-ink-secondary)]">{challenge?.question}</p>
      <div role="radiogroup" aria-label="Antwortmöglichkeiten" className="mt-4 space-y-2">
        {(challenge?.options || []).map((option) => (
          <button
            type="button"
            role="radio"
            aria-checked={selectedOptionId === option.id}
            disabled={completed}
            key={option.id}
            onClick={() => {
              setSelectedOptionId(option.id);
              setFeedback(null);
            }}
            className={`w-full rounded-[var(--chemvibe-radius-sm)] border p-3 text-left text-sm transition ${
              selectedOptionId === option.id
                ? "border-[var(--chemvibe-indigo)] bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)]"
                : "border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)] hover:border-[var(--chemvibe-indigo-soft)]"
            }`}
          >
            {option.text}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={checkAnswer}
        disabled={!selectedOptionId || completed}
        className="mt-4 rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-indigo)] px-5 py-3 text-sm font-bold text-white transition-all hover:bg-[var(--chemvibe-indigo)]/90 btn-press disabled:cursor-not-allowed disabled:opacity-50"
      >
        Antwort prüfen
      </button>
      {feedback && (
        <p
          role="status"
          className={`mt-4 rounded-[var(--chemvibe-radius-sm)] p-3 text-sm ${
            feedback.correct
              ? "bg-[var(--chemvibe-emerald-soft)] text-[var(--chemvibe-emerald)]"
              : "bg-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)]"
          }`}
        >
          {feedback.correct
            ? `Richtig! ${challenge?.explanation || ""}`
            : "Noch nicht richtig. Wähle eine andere Antwort und versuche es erneut."}
        </p>
      )}
    </div>
  );
}

// Aufgabentypen mit eigener Ansicht. Ohne `type` gilt der Molekül-Baukasten
// (wie im Backend-Standard), damit ältere Lektionen weiter funktionieren.
const SUPPORTED_CHALLENGE_TYPES = ["molecule_builder", "tutorial", "quiz"];

export function isSupportedChallengeType(challenge) {
  if (!challenge || typeof challenge !== "object") return false;
  return !challenge.type || SUPPORTED_CHALLENGE_TYPES.includes(challenge.type);
}

function UnsupportedActivity() {
  return (
    <div
      role="status"
      className="rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-glass)] p-4 text-sm leading-6 text-[var(--chemvibe-ink-secondary)]"
    >
      Diese Aufgabe kann in der App noch nicht angezeigt werden. Du kannst trotzdem weitermachen.
    </div>
  );
}

export default function LessonActivity({
  challenge,
  onComplete,
  onLoseHeart,
  xpReward = 30,
}) {
  if (!isSupportedChallengeType(challenge)) {
    return <UnsupportedActivity />;
  }

  if (challenge.type === "tutorial") {
    return (
      <TutorialActivity
        challenge={challenge}
        onComplete={onComplete}
        xpReward={xpReward}
      />
    );
  }

  if (challenge.type === "quiz") {
    return (
      <QuizActivity
        challenge={challenge}
        onComplete={onComplete}
        onLoseHeart={onLoseHeart}
        xpReward={xpReward}
      />
    );
  }

  return (
    <MoleculeBuilder
      challenge={challenge}
      onComplete={onComplete}
      xpReward={xpReward}
    />
  );
}
