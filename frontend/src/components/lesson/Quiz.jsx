import { useEffect, useState } from "react";
import useEvent from "../../utils/useEvent";
import Choices from "./Choices";
import TaskFoot from "./TaskFoot";

export const TRY_AGAIN = "Noch nicht richtig. Wähle eine andere Antwort und versuche es erneut.";

/** Meldet den Stand einer Aufgabe, sobald er sich ändert, aber nicht schon beim Öffnen. */
export function useWork(work, onWork) {
  const text = JSON.stringify(work);
  const [opened] = useState(text);
  const report = useEvent(() => onWork?.(work));
  useEffect(() => {
    if (text !== opened) report();
  }, [text, opened, report]);
}

/** Eine Frage, eine Antwort. figure steht daneben, wenn es etwas zu deuten gibt. */
export default function Quiz({ challenge, figure, onward, onComplete, onLoseHeart, onProgress, xpReward, help, work, onWork }) {
  const solution = challenge?.correct_option_id ?? challenge?.correct;
  const right = `Richtig! ${challenge?.explanation || ""}`;
  const [choice, setChoice] = useState(work?.choice ?? "");
  const [feedback, setFeedback] = useState(work?.solved ? { good: true, text: right, turn: 1 } : null); // { good, text, turn }
  const [wrong, setWrong] = useState(work?.wrong ?? []);
  const done = Boolean(feedback?.good);
  useWork({ choice, wrong, solved: done }, onWork);

  const choose = (id) => {
    setChoice(id);
    setFeedback(null);
    onProgress?.(0.5);
  };

  const check = async () => {
    if (!choice || done || wrong.includes(choice)) return;
    const good = choice === solution;
    setFeedback((last) => ({ good, turn: (last?.turn ?? 0) + 1, text: good ? right : TRY_AGAIN }));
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
