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
      <p className="text-sm leading-6 text-gray-600">{challenge?.question}</p>
      <ol className="space-y-3">
        {(challenge?.steps || []).map((step, index) => (
          <li key={`${step.title}-${index}`} className="rounded-2xl bg-amber-50 p-4">
            <h4 className="font-bold text-gray-800">
              {index + 1}. {step.title}
            </h4>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-600">
              {step.content}
            </p>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={completeTutorial}
        disabled={completed}
        className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-default disabled:bg-emerald-600"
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
      <p className="text-sm leading-6 text-gray-600">{challenge?.question}</p>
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
            className={`w-full rounded-xl border p-3 text-left text-sm transition ${
              selectedOptionId === option.id
                ? "border-indigo-400 bg-indigo-50 text-indigo-900"
                : "border-gray-200 bg-white text-gray-700 hover:border-indigo-200"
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
        className="mt-4 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Antwort prüfen
      </button>
      {feedback && (
        <p
          role="status"
          className={`mt-4 rounded-xl p-3 text-sm ${
            feedback.correct
              ? "bg-emerald-50 text-emerald-800"
              : "bg-rose-50 text-rose-800"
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

export default function LessonActivity({
  challenge,
  onComplete,
  onLoseHeart,
  xpReward = 30,
}) {
  if (challenge?.type === "tutorial") {
    return (
      <TutorialActivity
        challenge={challenge}
        onComplete={onComplete}
        xpReward={xpReward}
      />
    );
  }

  if (challenge?.type === "quiz") {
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
