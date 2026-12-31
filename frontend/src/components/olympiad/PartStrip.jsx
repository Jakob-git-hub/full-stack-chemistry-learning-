import { useCallback, useEffect, useRef, useState } from "react";
import Hole from "../kit/Hole";
import Icon from "../kit/Icon";

const SIGNS = { right: "check", wrong: "close" };

/**
 * Welche Teilaufgabe gerade dran ist. Nach einem Wechsel steht sie im Bild und
 * hat den Fokus; column gehört an die Spalte, heading an ihre Überschrift.
 */
export function usePart(parts) {
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState(0);
  const column = useRef(null);
  const heading = useRef(null);
  const go = useCallback((next) => {
    setIndex(next);
    setTurn((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!turn) return;
    const top = column.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || window.innerWidth < 1024) column.current?.scrollIntoView?.({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, [turn]);
  return { part: parts[index], index, last: index === parts.length - 1, go, column, heading };
}

/**
 * Leiste mit einem Loch je Teilaufgabe. Kugel drin: beantwortet. Orange: hier bist du.
 * items  [{ id, state, says }], state: open, filled, right, half, wrong oder empty
 */
export default function PartStrip({ items, index, onGo }) {
  const strip = useRef(null);
  useEffect(() => {
    // Auf schmalen Telefonen rutscht das aktuelle Loch in die Mitte der Leiste.
    const [box, key] = [strip.current, strip.current?.children[index]];
    if (box && key) box.scrollLeft = key.offsetLeft - (box.clientWidth - key.offsetWidth) / 2;
  }, [index]);
  return (
    <div className="part-strip">
      <nav ref={strip} aria-label="Teilaufgaben" className="part-keys recess">
        {items.map(({ id, state, says }, i) => {
          const good = state === "right" || state === "half";
          const ball = good ? "x" : state === "filled" || state === "wrong" ? "c" : null;
          return (
            <button key={id} type="button" className="part-key" aria-current={i === index ? "step" : undefined} aria-label={`Teilaufgabe ${id}, ${says}`} onClick={() => onGo(i)}>
              <span className="relative grid place-items-center">
                <Hole ball={ball} core={i === index && !ball} drop className="h-8 w-8" />
                {SIGNS[state] && <Icon name={SIGNS[state]} size={18} strokeWidth={3.5} className="absolute text-[var(--on-dark)]" />}
                {state === "half" && <span className="absolute text-body font-[800] text-[var(--on-dark)]">½</span>}
              </span>
              <span className="part-letter">{id}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
