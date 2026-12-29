import { useImperativeHandle, useRef, useState } from "react";
import { prefersReducedMotion } from "../../utils/motion";
import useEvent from "../../utils/useEvent";
import { AtomIcon } from "../kit/Paint";
import { DOT_BOX } from "./Headline.jsx";

const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const middle = (box) => [box.left + box.width / 2, box.top + box.height / 2];

/**
 * Das lose Wasserstoffatom. Antippen schickt es im Bogen an seinen Platz, ziehen
 * nimmt es mit; losgelassen in der Nähe rastet es ein, sonst rollt es zurück.
 *
 * findHome liefert den freien Platz im Modell als Rechteck im Fenster.
 */
export default function LooseAtom({ findHome, onSnap, flyRef }) {
  const node = useRef(null);
  const hand = useRef(null);
  const busy = useRef(false);
  const [held, setHeld] = useState(false);

  const place = (dx, dy, scale) => {
    node.current.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
  };

  /** Weg vom Ruheplatz zum Ziel, in Pixeln, und wie viel größer das Atom dort ist. */
  const way = () => {
    const home = findHome();
    const rest = node.current?.parentElement.getBoundingClientRect();
    if (!home || !rest) return null;
    const [hx, hy] = middle(home);
    const [x, y] = middle(rest);
    return { dx: hx - x, dy: hy - y, scale: home.width / rest.width };
  };

  const fly = useEvent((from = { dx: 0, dy: 0, scale: 1 }) => {
    const goal = way();
    if (busy.current) return;
    if (!goal || prefersReducedMotion() || !node.current.animate) return onSnap();
    busy.current = true;
    node.current.classList.add("is-flying");
    const [mx, my] = [goal.dx - from.dx, goal.dy - from.dy];
    const distance = Math.hypot(mx, my);
    // Der Bogen wölbt sich nach oben; auf halber Strecke ist das Atom am nächsten.
    const rise = distance > 80 ? distance * 0.28 : 0;
    const frames = Array.from({ length: 25 }, (_, i) => {
      const t = inOut(i / 24);
      const hop = Math.sin(Math.PI * t);
      const scale = from.scale + (goal.scale - from.scale) * t + hop * (rise ? 0.22 : 0);
      return { transform: `translate(${from.dx + mx * t}px, ${from.dy + my * t - hop * rise}px) scale(${scale})` };
    });
    const flight = node.current.animate(frames, { duration: distance > 80 ? 460 : 140, easing: "linear", fill: "forwards" });
    flight.onfinish = () => onSnap();
    return undefined;
  });

  useImperativeHandle(flyRef, () => () => fly(), [fly]);

  const down = (event) => {
    if (event.button > 0 || busy.current) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    hand.current = { x: event.clientX, y: event.clientY, goal: way(), at: null };
    node.current.style.transition = "none";
    setHeld(true);
  };
  const move = (event) => {
    const grip = hand.current;
    if (!grip) return;
    const [dx, dy] = [event.clientX - grip.x, event.clientY - grip.y];
    if (!grip.at && Math.hypot(dx, dy) < 6) return;
    // Auf dem Weg wächst es auf die Größe, die es im Modell hat.
    const whole = Math.hypot(grip.goal?.dx ?? 1, grip.goal?.dy ?? 1);
    const left = Math.hypot((grip.goal?.dx ?? 0) - dx, (grip.goal?.dy ?? 0) - dy);
    const share = Math.max(0, Math.min(1, 1 - left / whole));
    grip.at = { dx, dy, scale: 1 + ((grip.goal?.scale ?? 1) - 1) * share, left };
    place(dx, dy, grip.at.scale);
  };
  const up = () => {
    const grip = hand.current;
    hand.current = null;
    if (!grip) return;
    setHeld(false);
    node.current.style.transition = "";
    if (!grip.at) return; // Ein Tippen landet im Klick.
    const reach = Math.max(70, node.current.offsetWidth * (grip.goal?.scale ?? 1) * 0.9);
    if (grip.at.left < reach) fly(grip.at);
    else place(0, 0, 1);
  };

  const dragged = useRef(false);
  return (
    <div className="loose" style={DOT_BOX}>
      <button
        ref={node}
        type="button"
        aria-label="Wasserstoff an das Methan stecken"
        className={`loose-atom ${held ? "is-held" : ""}`}
        onPointerDown={(event) => {
          dragged.current = false;
          down(event);
        }}
        onPointerMove={(event) => {
          move(event);
          if (hand.current?.at) dragged.current = true;
        }}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => !dragged.current && fly()}
      >
        <span className="loose-hop">
          <AtomIcon type="hydrogen" size="100%" />
        </span>
      </button>
    </div>
  );
}
