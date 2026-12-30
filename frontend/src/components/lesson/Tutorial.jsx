import { useState } from "react";
import Icon from "../kit/Icon";

/** Geführte Schritte: eine Nummer je Bild, mit einer Linie verbunden wie in jeder Bauanleitung. */
export default function Tutorial({ challenge, onward, onComplete, onProgress, xpReward, title, help }) {
  const [completed, setCompleted] = useState(false);
  const steps = challenge?.steps ?? [];

  const finish = () => {
    if (completed) return;
    setCompleted(true);
    onProgress?.(1);
    onComplete?.(xpReward);
  };

  return (
    <div className="lesson-guide mx-auto max-w-page px-5 sm:px-8">
      <h1 className="display hyphens-auto [grid-area:title] [--display:clamp(1.75rem,4vw,3.25rem)]">
        {challenge?.question || title || "Schritt für Schritt"}
      </h1>
      <ol className="paper rounded-panel px-6 py-8 [grid-area:steps] sm:px-10 sm:py-10">
          {steps.map((step, index) => (
            <li key={`${step.title}-${index}`} className="relative grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-4 pb-9 last:pb-0 sm:gap-x-6">
              {index < steps.length - 1 && (
                <span aria-hidden="true" className="absolute bottom-1 left-[1.3125rem] top-12 w-0.5 rounded-full bg-ink/15" />
              )}
              <span aria-hidden="true" className="figures name grid h-11 w-11 place-items-center rounded-full bg-ink text-lead text-paper">
                {index + 1}
              </span>
              <div className="pt-2">
                {step.title && <h2 className="name text-lead">{step.title}</h2>}
                {step.content && <p className={`whitespace-pre-wrap ${step.title ? "mt-1" : "text-lead"}`}>{step.content}</p>}
              </div>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-3 [grid-area:foot] lg:sticky lg:bottom-10 lg:self-end">
          {onward ? (
            <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" disabled={onward.busy} onClick={onward.go}>
              {onward.label}
              {!onward.busy && <Icon name="arrow-right" />}
            </button>
          ) : (
            <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" disabled={completed} onClick={finish}>
              {completed ? "Tutorial abgeschlossen" : "Tutorial abschließen"}
            </button>
          )}
          {help}
        </div>
    </div>
  );
}
