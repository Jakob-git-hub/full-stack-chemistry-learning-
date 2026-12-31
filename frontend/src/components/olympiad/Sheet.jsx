import { useState } from "react";
import { factsOf } from "../../utils/olympiad";
import Icon from "../kit/Icon";

/**
 * Das Aufgabenblatt mit allen Angaben, auf Papier. Auf dem Desktop steht es fest
 * neben der Teilaufgabe, auf dem Telefon lässt sich der Text zuklappen.
 */
export default function Sheet({ problem, titled = false, folded = false, headingRef }) {
  const [open, setOpen] = useState(!folded);
  return (
    <div className="problem-sheet paper">
      {titled ? (
        <>
          <h1 ref={headingRef} tabIndex={-1} className="display outline-none focus-visible:outline-none hyphens-auto [--display:clamp(1.625rem,2.8vw,2.25rem)] [overflow-wrap:anywhere]">{problem.title}</h1>
          <p className="mt-2 text-caption text-mute">{factsOf(problem)}</p>
        </>
      ) : (
        <h2 className="name max-lg:hidden">Aufgabe</h2>
      )}
      <button type="button" className={`btn-quiet -mx-2.5 lg:hidden ${titled ? "mt-2" : ""}`} aria-expanded={open} aria-controls="problem-text" onClick={() => setOpen(!open)}>
        {open ? "Aufgabentext ausblenden" : "Aufgabentext zeigen"}
        <Icon name="chevron" className={`transition-[rotate] duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      <p id="problem-text" className={`whitespace-pre-line text-body lg:text-lead ${titled ? "mt-2 lg:mt-6" : "mt-2"} ${open ? "" : "max-lg:hidden"}`}>{problem.content.intro}</p>
    </div>
  );
}
