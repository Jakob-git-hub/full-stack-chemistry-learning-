import { categoryLabel, parseTheory } from "../../utils/labels";

/** Die Anleitung: Lesetext auf Papier. Als Schritt der Lektion und im Dialog gleich. */
export default function Leaflet({ title, content, category, id, headingRef }) {
  return (
    <>
      <h1 ref={headingRef} id={id} tabIndex={-1} className="display outline-none [--display:clamp(1.75rem,3.2vw,2.75rem)] focus-visible:outline-none">
        {title}
      </h1>
      <div className="mt-5 max-w-prose space-y-4 text-lead">
        {parseTheory(content).map((part, i) =>
          part.type === "fact" ? (
            <div key={i} className="!mt-8">
              <h2 className="name">Wusstest du schon?</h2>
              <p className="mt-1 whitespace-pre-line text-body text-mute">{part.text}</p>
            </div>
          ) : (
            <p key={i} className="whitespace-pre-line">
              {part.text}
            </p>
          )
        )}
      </div>
      {category && <p className="mt-8 text-caption text-mute">{categoryLabel(category)}</p>}
    </>
  );
}
