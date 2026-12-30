import { useState } from "react";
import Choices from "./Choices";
import TaskFoot from "./TaskFoot";

export const TRY_AGAIN = "Noch nicht richtig. Wähle eine andere Antwort und versuche es erneut.";

/** Eine Frage, eine Antwort. figure steht daneben, wenn es etwas zu deuten gibt. */
export default function Quiz({ challenge, figure, onward, onComplete, onLoseHeart, onProgress, xpReward, help }) {
  const solution = challenge?.correct_option_id ?? challenge?.correct;
  const [choice, setChoice] = useState("");
  const [feedback, setFeedback] = useState(null); // { good, text, turn }
  const [wrong, setWrong] = useState([]);
  const done = Boolean(feedback?.good);

  const choose = (id) => {
    setChoice(id);
    setFeedback(null);
    onProgress?.(0.5);
  };

  const check = async () => {
    if (!choice || done || wrong.includes(choice)) return;
    const good = choice === solution;
    setFeedback((last) => ({ good, turn: (last?.turn ?? 0) + 1, text: good ? `Richtig! ${challenge?.explanation || ""}` : TRY_AGAIN }));
    if (good) {
      onProgress?.(1);
      onComplete?.(xpReward);
    } else {
      setWrong((list) => [...list, choice]);
      await onLoseHeart?.();
    }
  };

  return (
    <div className={`lesson-task mx-auto max-w-page px-5 sm:px-8 ${figure ? "lesson-split" : ""}`}>
      <div>
        <h1 className="display max-w-[24ch] hyphens-auto [--display:clamp(1.75rem,4vw,3.25rem)]">{challenge?.question}</h1>
        {figure}
      </div>
      <div>
        <Choices
          options={challenge?.options ?? []}
          value={choice}
          verdict={feedback && (done ? "right" : "wrong")}
          wrong={wrong}
          rows={Boolean(figure)}
          onChoose={choose}
        />
        <TaskFoot onward={onward} label="Antwort prüfen" disabled={!choice || done || wrong.includes(choice)} onClick={check} feedback={feedback} help={help} />
      </div>
    </div>
  );
}
