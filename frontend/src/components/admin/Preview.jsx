import { categoryLabel, difficultyLabel, kindOf, taskOf } from "../../utils/labels";
import { retroTask, sortingTask, spectrumTask } from "../../utils/tasks";
import CutOut from "../kit/CutOut";
import Dialog from "../kit/Dialog";
import Icon from "../kit/Icon";
import { activityLabel } from "./GenerateForm";

function Chips({ label, items }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd>
        {items?.length ? (
          <ul className="flex flex-wrap gap-2">
            {items.map((item, i) => (
              <li key={i} className="figures rounded-tag bg-foam-in px-2 py-1 text-caption">{item}</li>
            ))}
          </ul>
        ) : (
          <p className="text-mute">Keine Angaben</p>
        )}
      </dd>
    </div>
  );
}

function Lines({ items }) {
  return (
    <ul className="grid gap-2">
      {items.map(([left, right], i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-2 rounded-inner bg-foam-in px-4 py-2.5">
          {left}
          <span className="text-mute">→ {right}</span>
        </li>
      ))}
    </ul>
  );
}

const spot = (atom) => `${atom.type} (${atom.x}, ${atom.y})`;

function Task({ challenge }) {
  const kind = kindOf(challenge);
  if (kind === "later") {
    return <p className="font-[600] text-bad">So lässt sich diese Aufgabe nicht lösen: Es fehlen Angaben oder die Lösung. Lernende überspringen sie.</p>;
  }
  if (kind === "sort" || kind === "reaction") {
    const { bins, items } = sortingTask(challenge);
    return <Lines items={items.map((item) => [item.name, bins.find((bin) => bin.id === item.bin).name])} />;
  }
  if (kind === "retro") {
    const { target, steps, options } = retroTask(challenge);
    return (
      <div className="grid gap-5">
        <p>Zielmolekül: <span className="break-all">{target}</span></p>
        <Task challenge={{ type: "tutorial", steps: steps.map((step) => ({ title: step.reaction, content: [step.content, step.smiles && `Vorstufe: ${step.smiles}`].filter(Boolean).join(" ") })) }} />
        <dl><Chips label="Zur Auswahl" items={options.map((option) => option.text)} /></dl>
      </div>
    );
  }
  if (challenge.type === "tutorial" || challenge.type === "mechanism_step") {
    return (
      <ol className="grid gap-4">
        {(challenge.steps ?? []).map((step, i) => (
          <li key={i}>
            <p className="font-[650]">{i + 1}. {step.title}</p>
            <p className="mt-0.5 text-mute">{step.content}</p>
          </li>
        ))}
      </ol>
    );
  }
  if (challenge.options?.length) {
    return (
      <>
        {kind === "spectrum" && <dl className="mb-5"><Chips label={spectrumTask(challenge).name} items={spectrumTask(challenge).peaks.map((peak) => peak.words.join(" · "))} /></dl>}
        <ul className="grid gap-2">
          {challenge.options.map((option) => {
            const right = option.id === (challenge.correct_option_id ?? challenge.correct);
            return (
              <li key={option.id} className={`flex items-center gap-2 rounded-inner bg-foam-in px-4 py-2.5 ${right ? "font-[650] text-ok" : ""}`}>
                {option.text}
                {right && <Icon name="check" className="ml-auto shrink-0" strokeWidth={3} />}
              </li>
            );
          })}
        </ul>
        {challenge.explanation && <p className="mt-4 text-mute">{challenge.explanation}</p>}
      </>
    );
  }
  return (
    <>
      {kindOf(challenge) === "build" && challenge.target_smiles && (
        <CutOut challenge={challenge} state="done" bare width={360} height={200} maxScale={0.8} className="mx-auto mb-6 max-w-sm" />
      )}
      <dl className="grid gap-5">
        <div className="grid grid-cols-2 gap-5">
          <div>
            <dt className="label">Ziel-SMILES</dt>
            <dd className="break-all">{challenge.target_smiles || "–"}</dd>
          </div>
          <div>
            <dt className="label">Ziel-Bindungen</dt>
            <dd className="figures">{challenge.target_bonds ?? "–"}</dd>
          </div>
        </div>
        <Chips label="Ziel-Atome" items={challenge.target_atoms?.map(spot)} />
        <Chips label="Palette" items={challenge.palette_atoms?.map((atom) => [atom.symbol || atom.type, atom.name].filter(Boolean).join(" · "))} />
        <Chips label="Vorgeplatzte Atome" items={challenge.preplaced_atoms?.map(spot)} />
      </dl>
    </>
  );
}

/** Der ganze Entwurf zum Prüfen, mit dem Knopf zum Veröffentlichen am Ende. */
export default function Preview({ lesson, publishing, onPublish, onClose }) {
  const sections = lesson?.sections ?? [];
  const steps = sections.length ? sections : [{ title: "Aufgabe", challenge: lesson?.challenge ?? {} }];
  const difficulty = lesson?.difficulty ?? taskOf(lesson)?.difficulty;
  const kind = sections.length ? "Kombinierte Lektion" : activityLabel(lesson?.challenge?.type);
  return (
    <Dialog open={Boolean(lesson)} onClose={onClose} labelledBy="preview-title" className="max-w-2xl px-6 py-7 sm:px-10 sm:py-9">
      {lesson && (
        <>
          <button type="button" className="btn-quiet absolute right-3 top-3" aria-label="Vorschau schließen" onClick={onClose}>
            <Icon name="close" />
          </button>
          <h2 id="preview-title" className="display pr-10 [--display:clamp(1.75rem,3.2vw,2.25rem)]">{lesson.title || "Unbenannte Lektion"}</h2>
          <p className="mt-2 text-mute">
            {[categoryLabel(lesson.category), kind, difficulty && difficultyLabel(difficulty)].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-6 max-w-prose whitespace-pre-line">{lesson.theory || "Keine Theorie hinterlegt."}</p>
          {steps.map(({ title, content, challenge }, i) => (
            <section key={i} className="mt-8">
              <h3 className="name text-lead">{sections.length ? `${i + 1}. ${title || "Abschnitt"}` : title}</h3>
              {content && <p className="mt-1 max-w-prose whitespace-pre-line">{content}</p>}
              {challenge && (
                <>
                  <p className="mb-5 mt-1">{challenge.question || "Keine Frage hinterlegt."}</p>
                  <Task challenge={challenge} />
                </>
              )}
            </section>
          ))}
          <div className="mt-9 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-quiet" onClick={onClose}>Zurück zur Übersicht</button>
            <button type="button" className="btn btn-core" disabled={publishing} onClick={() => onPublish(lesson)}>
              {publishing ? "Wird veröffentlicht …" : "Lektion veröffentlichen"}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
