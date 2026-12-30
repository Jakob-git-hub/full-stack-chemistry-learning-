import { useRef } from "react";
import { modelForChallenge } from "../../utils/moleculeModel";
import CutOut from "../kit/CutOut";
import Hole from "../kit/Hole";
import Icon from "../kit/Icon";

const KEYS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/** Eine Antwort ist eine Mulde mit Loch: Wer wählt, legt die Kugel hinein. */
function Option({ option, chosen, verdict, ruledOut, solves, optionRef, ...rest }) {
  const drawing = option.smiles && { target_smiles: option.smiles };
  return (
    <button ref={optionRef} type="button" role="radio" aria-checked={chosen} className={`option ${verdict === "wrong" ? "shake" : ""}`} {...rest}>
      <Hole ball={chosen && (verdict === "right" ? "x" : "c")} drop className="option-hole" />
      <span className="min-w-0">{option.text}</span>
      {ruledOut && (
        <span className="option-mark text-bad">
          <Icon name="close" strokeWidth={3} />
          <span className="sr-only">falsch</span>
        </span>
      )}
      {solves && (
        <span className="option-mark">
          <Icon name="check" strokeWidth={3} />
          <span className="sr-only">richtig</span>
        </span>
      )}
      {drawing && modelForChallenge(drawing) && (
        <CutOut challenge={drawing} state="done" bare width={120} height={64} depth={2} maxScale={0.24} className="ml-auto !w-24 shrink-0" />
      )}
    </button>
  );
}

/**
 * Antworten zum Auswählen, auch mit den Pfeiltasten.
 * verdict  "right" oder "wrong", sobald geprüft wurde
 * wrong    schon geprüfte falsche Antworten, sie kosten kein zweites Herz
 * solution die richtige Antwort, wenn es keinen weiteren Versuch gibt: alles steht fest
 * rows     schmale Zeilen statt großer Felder, wenn daneben etwas zu sehen ist
 */
export default function Choices({ options, value, verdict = null, wrong = [], solution, rows = false, onChoose }) {
  const nodes = useRef([]);
  const move = (event, index) => {
    const step = KEYS[event.key];
    if (!step) return;
    event.preventDefault();
    let next = index;
    do next = (next + step + options.length) % options.length;
    while (wrong.includes(options[next].id) && next !== index);
    if (next === index) return;
    nodes.current[next]?.focus();
    onChoose(options[next].id);
  };
  const layout = rows ? "option-rows gap-3" : `gap-3 md:gap-5 ${options.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`;
  return (
    <div role="radiogroup" aria-label="Antwortmöglichkeiten" className={`grid ${layout}`}>
      {options.map((option, index) => (
        <Option
          key={option.id}
          option={option}
          chosen={value === option.id}
          verdict={value === option.id ? verdict : null}
          ruledOut={wrong.includes(option.id) || (solution !== undefined && value === option.id && value !== solution)}
          solves={solution === option.id}
          disabled={solution !== undefined || verdict === "right" || (wrong.includes(option.id) && value !== option.id)}
          tabIndex={value === option.id || (!value && index === options.findIndex((item) => !wrong.includes(item.id))) ? 0 : -1}
          optionRef={(node) => {
            nodes.current[index] = node;
          }}
          onClick={() => onChoose(option.id)}
          onKeyDown={(event) => move(event, index)}
        />
      ))}
    </div>
  );
}
