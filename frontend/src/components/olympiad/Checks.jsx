import Hole from "../kit/Hole";

/** Mehrere Antworten zum Ankreuzen. items: [{ id, text, note }], value: gewählte ids. */
export default function Checks({ label, items, value, onChange }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((other) => other !== id) : items.map((item) => item.id).filter((other) => other === id || value.includes(other)));
  return (
    <div role="group" aria-label={label} className="option-rows grid gap-3">
      {items.map(({ id, text, note }) => {
        const on = value.includes(id);
        return (
          <button key={id} type="button" role="checkbox" aria-checked={on} className="option" onClick={() => toggle(id)}>
            <Hole ball={on && "c"} drop className="option-hole" />
            <span className="min-w-0">{text}</span>
            {note && <span className="figures ml-auto shrink-0 text-body font-[400] text-mute">{note}</span>}
          </button>
        );
      })}
    </div>
  );
}
