import { useRef } from "react";
import { Field } from "./kit/Fields";
import Icon from "./kit/Icon";

/**
 * Suchfeld über den Kapiteln im langen Pfad. count ist null ohne Suche, sonst
 * die Zahl der Treffer. Die Ansage steht in einem einzigen Status-Bereich.
 */
export default function PathSearch({ query, count, onChange }) {
  const wrap = useRef(null);
  const clear = () => {
    onChange("");
    wrap.current?.querySelector("input")?.focus();
  };
  const text = query.trim();
  const counter = count === null ? "" : count === 0 ? "Kein Treffer" : `${count} Treffer`;
  const announce = count === null ? "" : count === 0 ? `Keine Lektion passt zu „${text}“.` : `${count} Treffer für „${text}“.`;
  return (
    <>
      <div
        ref={wrap}
        className="element-search mt-6"
        onKeyDown={(event) => {
          if (event.key === "Escape" && query) {
            event.preventDefault();
            onChange("");
          }
        }}
      >
        <Field
          type="search"
          label="Lektion suchen"
          hint="Titel, Formel, Thema, Lernziel oder Kapitel"
          placeholder="z. B. SN2 oder Ester"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => onChange(event.target.value)}
        />
        {counter && (
          <p key={query} className="element-count figures text-mute" aria-hidden="true">
            {counter}
          </p>
        )}
      </div>
      <div className="mt-2 flex justify-end">
        <button type="button" className="btn-quiet" disabled={!query} onClick={clear}>
          <Icon name="close" />
          Suche leeren
        </button>
      </div>
      <p role="status" className="sr-only">{announce && <span key={announce}>{announce}</span>}</p>
    </>
  );
}
