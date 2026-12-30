import { useState } from "react";
import { FREE_PALETTE, readMolecule } from "../../utils/freeMolecule";
import Icon from "../kit/Icon";
import MoleculeBuilder from "../MoleculeBuilder";
import MoleculeStage from "../result/MoleculeStage";

const TASK = { palette_atoms: FREE_PALETTE };

/** Das fertige Modell mit allem, was man dazu nachschlagen will. */
function Model({ built, found, sound, onBack }) {
  const [landed, setLanded] = useState(false);
  const { model, name, formula, mass } = found;
  return (
    <div className="free-model">
      <MoleculeStage model={model} built={built} name={name ?? formula} named={false} stay sound={sound} landed={landed} onLand={() => setLanded(true)} />
      <div className="free-facts">
        <h2 className="title hyphens-auto">{name ?? formula}</h2>
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2.5">
          {name && (
            <div>
              <dt className="text-caption text-mute">Formel</dt>
              <dd className="font-[650]">{formula}</dd>
            </div>
          )}
          <div>
            <dt className="text-caption text-mute">Molare Masse</dt>
            <dd className="figures font-[650]">{mass.toFixed(2).replace(".", ",")} g/mol</dd>
          </div>
        </dl>
        <p className="mt-4 max-w-prose text-caption text-mute">
          Vereinfachtes Modell mit idealen Winkeln. Spiegelbilder (R und S) unterscheidet es nicht.
        </p>
        {/* Orange wandert vom Fach in den Knopf, sobald das Modell liegt. */}
        <button type="button" data-autofocus className={`btn btn-lg mt-6 w-full sm:w-auto ${landed ? "btn-core" : "btn-foam"}`} onClick={onBack}>
          <Icon name="arrow-left" />
          Weiterbauen
        </button>
      </div>
    </div>
  );
}

/**
 * Molekülbaukasten ohne Aufgabe: frei bauen, dann im Raum ansehen. Was auf der
 * Fläche liegt (draft), hält der Aufrufer, damit es den Seitenwechsel überlebt.
 */
export default function FreeBuilder({ draft, sound, onDraft }) {
  const [shown, setShown] = useState(null); // { built, found }

  if (shown) return <Model {...shown} sound={sound} onBack={() => setShown(null)} />;
  return (
    <MoleculeBuilder
      challenge={TASK}
      free
      draft={draft}
      sound={sound}
      onChange={onDraft}
      onShow={(built) => {
        const found = readMolecule(built);
        if (!found.problem) setShown({ built, found });
        return found.problem;
      }}
    />
  );
}
