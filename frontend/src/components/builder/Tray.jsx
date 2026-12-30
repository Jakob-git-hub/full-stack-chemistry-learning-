import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { elementOf } from "../../utils/elements";
import { AtomIcon, inkOn } from "../kit/Paint";
import { Sphere } from "./parts";

/** Ein Element zum Nehmen. Antippen legt es ab, ziehen nimmt es mit. */
function Well({ item, plain, onAdd, onCarry, onRelease }) {
  const element = elementOf(item.type, item);
  const start = useRef(null);
  const carried = useRef(false);

  const begin = (event) => {
    if (event.button > 0) return;
    carried.current = false;
    start.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const move = (event) => {
    if (!start.current) return;
    if (!carried.current && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) < 6) return;
    carried.current = true;
    onCarry(item, event);
  };
  const end = (event) => {
    if (!start.current) return;
    start.current = null;
    if (carried.current) onRelease(item, event);
  };

  return (
    <button
      type="button"
      aria-label={`${element.name} hinzufügen`}
      className="well"
      title={plain ? element.name : undefined}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={() => {
        start.current = null;
        if (carried.current) onRelease(item, null);
      }}
      onClick={(event) => {
        // Nach dem Ziehen feuert der Browser noch einen Klick hinterher.
        const box = event.currentTarget.firstElementChild.getBoundingClientRect();
        const well = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
        if (!carried.current) onAdd(item, event.detail > 0 ? well : null);
        carried.current = false;
      }}
    >
      <span className="block" style={plain ? undefined : { viewTransitionName: `part-${element.symbol}` }}>
        <AtomIcon type={item.type} size={48} />
      </span>
      {!plain && <span className="text-caption font-[600]">{element.name}</span>}
    </button>
  );
}

/** Die Kugel unterwegs von der Ablage zur Fläche, direkt unter dem Finger. */
function Carried({ carry }) {
  const { radius, token, symbol } = elementOf(carry.item.type, carry.item);
  const size = radius * 2 * carry.scale;
  return createPortal(
    <svg
      className="carried"
      width={size}
      height={size}
      viewBox={`${-radius} ${-radius} ${radius * 2} ${radius * 2}`}
      style={{ transform: `translate(${carry.x - size / 2}px, ${carry.y - size / 2}px) scale(1.08)` }}
      aria-hidden="true"
    >
      <circle cx="11" cy="18" r={radius} fill="#000" opacity=".16" />
      <Sphere r={radius} token={token} />
      <text y={radius * 0.33} textAnchor="middle" fontSize={radius * 0.94} fontWeight="800" fill={inkOn(carry.item.type)}>
        {symbol}
      </text>
    </svg>,
    document.body
  );
}

export default function Tray({ plain = false, items, scale, onAdd, onCarry, onDrop }) {
  const [carry, setCarry] = useState(null);
  return (
    <div
      role="group"
      aria-label="Ablage"
      className={plain ? "tray-plain" : "flex flex-wrap gap-1"}
    >
      {items.map((item) => (
        <Well
          key={`${item.type}-${item.symbol}`}
          item={item}
          plain={plain}
          onAdd={onAdd}
          onCarry={(what, event) => {
            setCarry({ item: what, x: event.clientX, y: event.clientY, scale });
            onCarry(what, event);
          }}
          onRelease={(what, event) => {
            setCarry(null);
            onDrop(what, event);
          }}
        />
      ))}
      {carry && <Carried carry={carry} />}
    </div>
  );
}
