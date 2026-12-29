import { elementOf } from "../../utils/elements";
import { countAtomsByType } from "../../utils/formatUtils";
import { modelForChallenge } from "../../utils/moleculeModel";
import { AtomIcon } from "../kit/Paint";

/** Stückliste wie auf der ersten Seite einer Bauanleitung. */
export default function Parts({ challenge }) {
  const model = modelForChallenge(challenge);
  const atoms = challenge?.target_atoms?.length ? challenge.target_atoms : model?.atoms ?? [];
  if (!atoms.length) return null;
  // Wasserstoff füllt nur auf und steht deshalb hinten.
  const parts = Object.entries(countAtomsByType(atoms)).sort(([a], [b]) => (a === "hydrogen") - (b === "hydrogen"));
  return (
    <section aria-label="Das brauchst du">
      <ul className="recess flex w-fit max-w-full flex-wrap items-center gap-x-7 gap-y-3 rounded-[2.25rem] py-3 pl-4 pr-8">
        {parts.map(([type, count]) => {
          const element = elementOf(type);
          return (
            <li key={type} className="flex items-center gap-2.5">
              <span style={{ viewTransitionName: `part-${element.symbol}` }}>
                <AtomIcon type={type} size={44} />
              </span>
              <span className="figures name text-lead">
                {count}
                <span aria-hidden="true">×</span>
                <span className="sr-only"> {element.name}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
