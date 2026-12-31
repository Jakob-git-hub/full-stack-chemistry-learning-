import { useMemo, useRef, useState } from "react";
import { modelForChallenge } from "../../utils/moleculeModel";
import { retroTask } from "../../utils/tasks";
import CutOut from "../kit/CutOut";
import Choices from "./Choices";
import { TRY_AGAIN, useWork } from "./Quiz";
import TaskFoot from "./TaskFoot";

/** Vom Zielmolekül rückwärts: je Schritt die Reaktion finden, die dorthin führt. */
export default function Retro({ challenge, onward, onComplete, onLoseHeart, onProgress, xpReward, help, work, onWork }) {
  const { target, steps, options, materials } = useMemo(() => retroTask(challenge), [challenge]);
  const [index, setIndex] = useState(() => (steps[work?.index] ? work.index : 0));
  const [choice, setChoice] = useState(work?.choice ?? "");
  const [feedback, setFeedback] = useState(() => (work?.right ? { good: true, turn: 1, text: `Richtig! ${steps[index].content}` } : null));
  const [wrong, setWrong] = useState(work?.wrong ?? []);
  const [finished, setFinished] = useState(false); // fehlt im Stand: Wer hier neu lädt, drückt den letzten Knopf noch einmal
  const heading = useRef(null);

  const step = steps[index];
  const before = steps[index - 1];
  const last = index === steps.length - 1;
  const solved = Boolean(feedback?.good);
  useWork({ index, choice, wrong, right: solved }, onWork);
  const smiles = index ? before.smiles : target;
  const drawing = smiles && { target_smiles: smiles };

  const choose = (id) => {
    setChoice(id);
    setFeedback(null);
  };
  const check = async () => {
    if (!choice || solved || wrong.includes(choice)) return;
    const good = choice === step.reaction;
    setFeedback((was) => ({ good, turn: (was?.turn ?? 0) + 1, text: good ? `Richtig! ${step.content}` : TRY_AGAIN }));
    if (good) onProgress?.(((index + 1) / steps.length) * 0.95);
    else {
      setWrong((list) => [...list, choice]);
      await onLoseHeart?.();
    }
  };
  const goOn = () => {
    if (last) {
      setFinished(true);
      onProgress?.(1);
      onComplete?.(xpReward);
      return;
    }
    setIndex(index + 1);
    setChoice("");
    setWrong([]);
    setFeedback(null);
    heading.current?.focus();
  };

  return (
    <div className="lesson-task lesson-split mx-auto max-w-page px-5 sm:px-8">
      <div>
        <h1 className="display max-w-[24ch] hyphens-auto [--display:clamp(1.75rem,4vw,3.25rem)]">{challenge.question || "Plane die Synthese rückwärts"}</h1>
        <div className="recess mt-6 grid min-h-[13.5rem] content-center justify-items-center gap-2 rounded-panel px-5 py-5 text-center">
          <p className="label !mb-0">{index ? `Vorstufe nach Schritt ${index}` : "Zielmolekül"}</p>
          {drawing && modelForChallenge(drawing) ? (
            <CutOut key={index} challenge={drawing} state="done" bare letters width={360} height={170} maxScale={0.6} className="max-w-[22rem]" />
          ) : (
            smiles && <p className="name text-lead [overflow-wrap:anywhere]">{smiles}</p>
          )}
          {before?.content && <p className="max-w-prose">{before.content}</p>}
        </div>
        {materials.length > 0 && <p className="mt-3 text-caption text-mute [overflow-wrap:anywhere]">Ausgangsstoffe: {materials.join(", ")}</p>}
      </div>
      <div>
        <h2 ref={heading} tabIndex={-1} className="mb-4 outline-none">
          <span key={index} className="figures block text-caption text-mute">Schritt {index + 1} von {steps.length}</span>
          <span className="name mt-0.5 block text-lead">Welche Reaktion führt zu diesem Molekül?</span>
        </h2>
        <Choices key={index} options={options} value={choice} verdict={feedback && (solved ? "right" : "wrong")} wrong={wrong} rows onChoose={choose} />
        <TaskFoot
          onward={onward}
          label={!solved ? "Antwort prüfen" : last ? "Synthese abschließen" : "Nächster Schritt"}
          disabled={!choice || finished || wrong.includes(choice)}
          onClick={solved ? goOn : check}
          feedback={feedback}
          help={help}
        />
      </div>
    </div>
  );
}
