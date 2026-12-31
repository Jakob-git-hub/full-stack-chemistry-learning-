import Icon from "../kit/Icon";

/**
 * Fuß jeder Aufgabe: ein Knopf, daneben die Rückmeldung oder die Hilfe.
  * Die Schlüssel tauschen Knöpfe ganz aus: In einer übersetzten Seite bliebe sonst der alte Text stehen.
 * feedback  { good, text, turn }
 */
export default function TaskFoot({ onward, label, disabled, onClick, feedback, help }) {
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 md:mt-10">
      {onward ? (
        <button key={onward.label} type="button" className="btn btn-lg btn-core w-full sm:w-auto" disabled={onward.busy} onClick={onward.go}>
          {onward.label}
          {!onward.busy && <Icon name="arrow-right" />}
        </button>
      ) : (
        <button key={label} type="button" className="btn btn-lg btn-core w-full sm:w-auto" disabled={disabled} onClick={onClick}>
          {label}
        </button>
      )}
      {feedback ? (
        <p key={feedback.turn} role="status" className={`verdict min-w-0 max-w-prose flex-1 basis-72 text-lead leading-6 ${feedback.good ? "" : "text-bad"}`}>
          {feedback.text}
        </p>
      ) : (
        help
      )}
    </div>
  );
}
