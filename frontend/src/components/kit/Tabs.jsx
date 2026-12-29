import { useRef } from "react";

const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Umschalter in einer Mulde: Was gewählt ist, sitzt tiefer. */
export default function Tabs({ tabs, value, onChange, label, panelId }) {
  const nodes = useRef({});

  const onKeyDown = (event) => {
    const now = tabs.findIndex((tab) => tab.id === value);
    let next = null;
    if (STEP[event.key]) next = (now + STEP[event.key] + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    onChange(tabs[next].id);
    nodes.current[tabs[next].id]?.focus();
  };

  return (
    <div role="tablist" aria-label={label} className="tabs recess" onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          ref={(node) => {
            nodes.current[tab.id] = node;
          }}
          type="button"
          role="tab"
          id={`${panelId}-${tab.id}`}
          aria-selected={tab.id === value}
          aria-controls={panelId}
          tabIndex={tab.id === value ? 0 : -1}
          className="tab"
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
