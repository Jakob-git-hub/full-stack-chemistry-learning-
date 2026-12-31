import { isAnswered, pointsOf } from "../../utils/olympiad";
import PartHead from "./PartHead";
import PartInput from "./PartInput";
import PartStrip from "./PartStrip";
import Sheet from "./Sheet";

/**
 * Eine Aufgabe zum Bearbeiten: links das Blatt mit den Angaben, rechts die
 * Teilaufgabe, die nav (usePart) gerade zeigt. children stehen darunter.
 */
export default function Worksheet({ problem, nav, answers, sound, headingRef, onAnswer, children }) {
  const { part, index, go, column, heading } = nav;
  return (
    <div className="problem-grid">
      <Sheet problem={problem} titled headingRef={headingRef} />
      <div ref={column} className="problem-column">
        <PartStrip
          index={index}
          onGo={go}
          items={problem.content.parts.map((item) => {
            const done = isAnswered(item, answers[item.id]);
            return { id: item.id, state: done ? "filled" : "open", says: done ? "beantwortet" : "offen" };
          })}
        />
        <section key={part.id} aria-labelledby="part-title" className="part-body">
          <PartHead part={part} note={pointsOf(part.points)} headingRef={heading} />
          <div className="mt-6">
            <PartInput part={part} answer={answers[part.id]} sound={sound} onAnswer={(value) => onAnswer(part.id, value)} />
          </div>
          {part.carry && <p className="mt-4 text-mute">{part.carry}</p>}
        </section>
        {children}
      </div>
    </div>
  );
}
