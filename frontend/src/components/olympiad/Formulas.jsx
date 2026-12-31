import { FORMULAS } from "../../data/formulas";

// Tief, hoch, Bruch. Im Bruch darf Hoch- und Tiefgestelltes stehen, aber kein weiterer Bruch.
const MARK = /_\{([^}]*)\}|\^\{([^{}]*(?:_\{[^}]*\}[^{}]*)*)\}|\[\[(.+?)\|(.+?)\]\](?!\])/g;

/** Setzt eine Formel aus data/formulas.js. */
export function Formula({ text }) {
  const nodes = [];
  let end = 0;
  for (const match of text.matchAll(MARK)) {
    const [whole, low, high, top, bottom] = match;
    if (match.index > end) nodes.push(text.slice(end, match.index));
    end = match.index + whole.length;
    if (low !== undefined) nodes.push(<sub key={end}>{low}</sub>);
    else if (high !== undefined) nodes.push(<sup key={end}><Formula text={high} /></sup>);
    else {
      nodes.push(
        <span key={end} className="fraction">
          <span><Formula text={top} /></span>
          <span className="sr-only"> geteilt durch </span>
          <span><Formula text={bottom} /></span>
        </span>
      );
    }
  }
  if (end < text.length) nodes.push(text.slice(end));
  return nodes;
}

export default function Formulas() {
  return (
    <div className="formulas">
      {FORMULAS.map(({ title, rows, note }) => (
        <section key={title} className="formula-group">
          <h3 className="name">{title}</h3>
          {note && <p className="text-caption text-mute">{note}</p>}
          <dl className="mt-2 grid gap-3">
            {rows.map(([name, formula, hint]) => (
              <div key={name}>
                <dt className="text-caption text-mute"><Formula text={name} /></dt>
                {formula.split("\n").map((line) => (
                  <dd key={line} className="formula">
                    {line.split("   ").map((piece) => <span key={piece}><Formula text={piece} /></span>)}
                  </dd>
                ))}
                {hint && <dd className="text-caption text-mute"><Formula text={hint} /></dd>}
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
