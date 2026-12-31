import { kindOf } from "../utils/labels";
import Quiz from "./lesson/Quiz";
import Retro from "./lesson/Retro";
import Sorter from "./lesson/Sorter";
import Spectrum from "./lesson/Spectrum";
import Tutorial from "./lesson/Tutorial";
import MoleculeBuilder from "./MoleculeBuilder";

/** Der Aufgabe fehlt etwas zum Lösen: ehrlich sagen und einen Ausweg geben. */
function NotYet({ challenge, onLeave, help }) {
  return (
    <div className="lesson-task mx-auto max-w-page px-5 sm:px-8">
      <div>
        <h1 className="display max-w-[24ch] hyphens-auto [--display:clamp(1.75rem,4vw,3.25rem)]">Dieser Aufgabe fehlt noch etwas</h1>
        <p className="mt-4 max-w-prose text-lead text-mute">
          {challenge?.question ? `Geplant ist: ${challenge.question}` : "Sie ist angelegt, lässt sich so aber nicht lösen."}
        </p>
        <div className="mt-8 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3 [&>.btn-quiet]:max-sm:-ml-3">
          <button type="button" className="btn btn-lg btn-core" onClick={onLeave}>
            Andere Lektion wählen
          </button>
          {help}
        </div>
      </div>
    </div>
  );
}

/** Der Schritt zum Selbermachen, je nach Art der Aufgabe. */
export default function LessonActivity({
  challenge,
  name,
  title,
  onward = null,
  help,
  onReadManual,
  onLeave,
  draft,
  work,
  onWork,
  sound,
  xpReward = 30,
  onComplete,
  onLoseHeart,
  onProgress,
  onChange,
  onBuilt,
}) {
  const common = { challenge, onward, xpReward, onComplete, onProgress };
  const keep = { work, onWork }; // Stand der Aufgabe, damit er ein Neuladen übersteht
  switch (kindOf(challenge)) {
    case "tutorial":
      return <Tutorial {...common} title={title} help={help} />;
    case "quiz":
      return <Quiz {...common} {...keep} help={help} onLoseHeart={onLoseHeart} />;
    case "spectrum":
      return <Quiz {...common} {...keep} help={help} onLoseHeart={onLoseHeart} figure={<Spectrum challenge={challenge} />} />;
    case "sort":
    case "reaction":
      return <Sorter {...common} {...keep} help={help} onLoseHeart={onLoseHeart} />;
    case "retro":
      return <Retro {...common} {...keep} help={help} onLoseHeart={onLoseHeart} />;
    case "build":
      return <MoleculeBuilder {...common} {...{ name, draft, sound, onReadManual, onChange, onBuilt }} />;
    default:
      return <NotYet challenge={challenge} onLeave={onLeave} help={help} />;
  }
}
