import { decimal, pointsOf } from "../../utils/olympiad";
import { prettyEquation } from "../../utils/grading/equation";
import CutOut from "../kit/CutOut";
import Icon from "../kit/Icon";

const drawing = (target_smiles) => (
  <CutOut challenge={{ type: "molecule_builder", target_smiles }} state="done" bare letters width={360} height={170} maxScale={0.8} className="max-w-sm" />
);

/** Eine Schreibweise groß, die anderen darunter. */
function Accepted({ texts: [first, ...others] }) {
  return (
    <>
      <p className="figures font-[650] text-ok [overflow-wrap:anywhere]">{prettyEquation(first)}</p>
      {others.length > 0 && <p className="mt-1 text-caption text-mute">Auch richtig:</p>}
      {others.map((text) => (
        <p key={text} className="figures text-caption text-mute [overflow-wrap:anywhere]">{prettyEquation(text)}</p>
      ))}
    </>
  );
}

/**
 * Die richtige Antwort einer Teilaufgabe, für die Redaktion und nach der Abgabe.
 * chosen  eigene Kreuze, stehen mit in der Liste
 * raw     auch zeigen, was hinterlegt ist (SMILES)
 */
export default function Solution({ part, solution, chosen = [], raw = false }) {
  switch (part.type) {
    case "choice":
      return (
        <ul className="grid gap-2">
          {part.options.map(({ id, text }) => {
            const right = solution.correct.includes(id);
            return (
              <li key={id} className={`flex items-center gap-3 rounded-inner bg-foam-in px-4 py-2.5 ${right ? "font-[650] text-ok" : ""}`}>
                <span className="min-w-0">{text}</span>
                {chosen.includes(id) && <span className="ml-auto shrink-0 text-caption font-[400] text-mute">deine Wahl</span>}
                {right && <Icon name="check" className={chosen.includes(id) ? "" : "ml-auto"} strokeWidth={3} />}
                {right && <span className="sr-only">richtig</span>}
              </li>
            );
          })}
        </ul>
      );
    case "number":
      return (
        <>
          <p className="figures font-[650] text-ok">{decimal(solution.value)} {part.unit}</p>
          <p className="text-caption text-mute">
            {[`± ${decimal(Number((solution.tolerance * 100).toPrecision(3)))} %`, solution.carried !== undefined && `mit dem Ersatzwert: ${decimal(solution.carried)} ${part.unit}`].filter(Boolean).join(" · ")}
          </p>
        </>
      );
    case "equation":
      return <Accepted texts={[solution.equation, ...(solution.alternatives ?? [])]} />;
    case "short":
      return <Accepted texts={solution.accepted} />;
    case "structure":
      return [solution.target_smiles, ...(solution.alternatives ?? [])].map((smiles) => (
        <div key={smiles}>
          {drawing(smiles)}
          {raw && <p className="break-all text-caption text-mute">{smiles}</p>}
        </div>
      ));
    default:
      return (
        <ul className="grid gap-2">
          {solution.checklist.map(({ text, points }) => (
            <li key={text} className="flex items-baseline justify-between gap-4 rounded-inner bg-foam-in px-4 py-2.5">
              {text}
              <span className="figures shrink-0 text-mute">{pointsOf(points)}</span>
            </li>
          ))}
        </ul>
      );
  }
}
