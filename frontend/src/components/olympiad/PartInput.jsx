import { useId, useState } from "react";
import { FREE_PALETTE } from "../../utils/freeMolecule";
import { parseEquation, parseNumber } from "../../utils/grading";
import { prettyEquation } from "../../utils/grading/equation";
import { Field } from "../kit/Fields";
import Icon from "../kit/Icon";
import Choices from "../lesson/Choices";
import MoleculeBuilder from "../MoleculeBuilder";
import Checks from "./Checks";
import Drawing from "./Drawing";

const PLAIN = { autoCapitalize: "none", autoCorrect: "off", autoComplete: "off", spellCheck: false };

function NumberInput({ part, text, onText }) {
  const id = useId();
  const [left, setLeft] = useState(false); // erst meckern, wenn die Eingabe fertig ist
  const unreadable = left && text.trim() && parseNumber(text) === null;
  return (
    <div>
      <label htmlFor={id} className="label">Deine Zahl</label>
      <div className="flex items-center gap-3">
        <input
          id={id}
          className="field figures max-w-[14rem]"
          inputMode="text"
          value={text}
          aria-invalid={Boolean(unreadable)}
          aria-describedby={`${id}-hint`}
          onChange={(event) => onText(event.target.value)}
          onFocus={() => setLeft(false)}
          onBlur={() => setLeft(true)}
          {...PLAIN}
        />
        {part.unit && <span className="shrink-0 font-[650]">{part.unit}</span>}
      </div>
      <p id={`${id}-hint`} className={`mt-1.5 text-caption ${unreadable ? "text-bad" : "text-mute"}`}>
        {unreadable ? "Das ist als Zahl nicht lesbar. So geht es: 0,25 oder 1,5e-3" : "Zum Beispiel 0,25 oder 1,5e-3"}
      </p>
    </div>
  );
}

function EquationInput({ text, onText }) {
  const readable = text.trim() && parseEquation(text);
  return (
    <div>
      <Field
        label="Deine Gleichung"
        value={text}
        placeholder="2 H2 + O2 -> 2 H2O"
        hint="Pfeil -> · Gleichgewicht <=> · Ladung Fe^3+"
        onChange={(event) => onText(event.target.value)}
        {...PLAIN}
      />
      {text.trim() && (
        <p className="mt-2 text-lead">
          <span className="sr-only">So liest es die App: </span>
          <span className="figures font-[650] [overflow-wrap:anywhere]">{prettyEquation(text)}</span>
          {!readable && <span className="block text-caption text-mute">Noch keine vollständige Gleichung</span>}
        </p>
      )}
    </div>
  );
}

const slim = ({ atoms, bonds }) => ({
  atoms: atoms.map(({ id, type, symbol, x, y }) => ({ id, type, symbol, x, y })),
  bonds: bonds.map(({ atom1, atom2, order = 1 }) => ({ atom1, atom2, order })),
});

function StructureInput({ part, answer, sound, onAnswer }) {
  const [open, setOpen] = useState(false);
  const [task] = useState(() => ({ palette_atoms: part.palette?.map((type) => ({ type })) ?? FREE_PALETTE }));
  const built = answer?.atoms?.length > 0;
  if (open) {
    return (
      <div className="problem-builder">
        <MoleculeBuilder challenge={task} free draft={built ? answer : null} sound={sound} onChange={(molecule) => onAnswer(slim(molecule))} />
        <button type="button" className="btn btn-foam mt-3 w-full sm:w-auto" onClick={() => setOpen(false)}>
          <Icon name="check" />
          Fertig gebaut
        </button>
      </div>
    );
  }
  return (
    <div className="grid justify-items-start gap-4">
      {built && <Drawing {...answer} />}
      <button type="button" className="btn btn-foam" onClick={() => setOpen(true)}>
        <Icon name="bond" />
        {built ? "Struktur ändern" : "Struktur bauen"}
      </button>
    </div>
  );
}

/** Das Eingabefeld einer Teilaufgabe. onAnswer bekommt die Antwort in der Form, die die Bewertung liest. */
export default function PartInput({ part, answer, sound, onAnswer }) {
  const text = answer?.text ?? "";
  const onText = (next) => onAnswer({ text: next });
  switch (part.type) {
    case "choice":
      return part.multiple ? (
        <>
          <p className="mb-3 text-caption text-mute">Mehrere Antworten können richtig sein.</p>
          <Checks label="Antwortmöglichkeiten" items={part.options} value={answer?.selected ?? []} onChange={(selected) => onAnswer({ selected })} />
        </>
      ) : (
        <Choices options={part.options} value={answer?.selected?.[0] ?? ""} rows onChoose={(id) => onAnswer({ selected: [id] })} />
      );
    case "number":
      return <NumberInput part={part} text={text} onText={onText} />;
    case "equation":
      return <EquationInput text={text} onText={onText} />;
    case "short":
      return <Field label="Deine Antwort" hint="Formel oder Name" value={text} onChange={(event) => onText(event.target.value)} {...PLAIN} />;
    case "structure":
      return <StructureInput part={part} answer={answer} sound={sound} onAnswer={onAnswer} />;
    default:
      return (
        <Field
          as="textarea"
          rows={4}
          label="Notizen (freiwillig)"
          hint="Löse diese Teilaufgabe auf Papier. Nach der Abgabe vergleichst du selbst mit der Lösung."
          value={text}
          onChange={(event) => onText(event.target.value)}
        />
      );
  }
}
