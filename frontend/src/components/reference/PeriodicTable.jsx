import { useEffect, useMemo, useRef, useState } from "react";
import { CLASSES, PERIODIC_TABLE } from "../../data/periodicTable";
import { findElements } from "../../utils/elementSearch";
import useMedia from "../../utils/useMedia";
import { Field, Segments } from "../kit/Fields";

const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const isMain = ({ group }) => group !== null && (group < 3 || group > 12);
const comma = (value) => String(value).replace(".", ",");

/** Spalte und Zeile im Raster. Lanthanoide und Actinoide stehen darunter; die Hauptgruppen rücken zusammen. */
function cellOf({ number, period, group }, compact) {
  if (group === null) return { column: 3 + number - (period === 6 ? 57 : 89), row: period + 4 };
  return { column: compact && group > 2 ? group - 10 : group, row: period + 1 };
}

/** Wie weit die Elektronegativität zwischen Francium (0,7) und Fluor (3,98) liegt, in Prozent. */
const share = (en) => Math.round(((en - 0.7) / 3.28) * 100);

const shareOf = ({ en }) => ({ "--share": en ? `${share(en)}%` : undefined });

/** "[Ne] 3s2 3p5" mit hochgestellten Elektronenzahlen. */
function Configuration({ text }) {
  return text.split(" ").map((part, i) => {
    const [, shell, count] = /^(\d[spdf])(\d+)$/.exec(part) ?? [null, part, ""];
    return (
      <span key={part} className="whitespace-nowrap">
        {i > 0 && " "}
        {shell}
        {count && <sup className="text-[0.75em] leading-none">{count}</sup>}
      </span>
    );
  });
}

const stateText = (value) => `${value > 0 ? "+" : "−"}${Math.abs(value)}`;

function Details({ element }) {
  const { number, symbol, name, kind, period, group, mass, en, configuration, predicted, states } = element;
  const isotope = mass?.startsWith("[");
  const facts = [
    [isotope ? "Massenzahl" : "Atommasse", mass ? (isotope ? mass.slice(1, -1) : `${comma(mass)} g/mol`) : "–", isotope && "langlebigstes Isotop"],
    ["Elektronegativität", en ? comma(en.toFixed(2)) : "–"],
    ["Oxidationsstufen", states.length ? states.map(stateText).join(", ") : "–"],
    ["Konfiguration", <Configuration key="c" text={configuration} />, predicted && "berechnet"],
  ];
  return (
    <div className="element-details">
      <div className="flex items-center gap-4">
        <span className="element-plate" style={shareOf(element)} data-kind={kind} data-empty={en ? undefined : ""} aria-hidden="true">
          <span className="figures text-caption font-[600]">{number}</span>
          <span className="text-[2rem] font-[800] leading-none">{symbol}</span>
        </span>
        <div className="min-w-0">
          <h2 className="title">{name}</h2>
          <p className="text-caption text-mute">
            {CLASSES[kind]}, {group ? `Gruppe ${group}, ` : ""}Periode {period}
          </p>
        </div>
      </div>
      <dl className="element-facts">
        {facts.map(([term, value, note]) => (
          <div key={term} className="min-w-0">
            <dt className="text-caption text-mute">{term}</dt>
            <dd className="figures font-[650]">
              {value}
              {note && <span className="ml-1.5 text-caption font-[400] text-mute">({note})</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Legend({ colour, kinds }) {
  if (colour === "en") {
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-mute">
        0,70 <span className="element-scale" aria-hidden="true" /> 3,98
        <span>Ohne Farbe: kein Wert</span>
      </p>
    );
  }
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-mute">
      {Object.entries(CLASSES).filter(([kind]) => kinds.has(kind)).map(([kind, label]) => (
        <li key={kind} className="flex items-center gap-1.5">
          <span className="element-swatch" data-kind={kind} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Das Periodensystem zum Nachschlagen. selected ist die Ordnungszahl des
 * gewählten Elements; sie liegt beim Aufrufer, damit sie den Seitenwechsel überlebt.
 */
export default function PeriodicTable({ selected, onSelect }) {
  const wide = useMedia("(min-width: 1024px)");
  const [scope, setScope] = useState("main"); // auf schmalen Bildschirmen: main | all
  const [colour, setColour] = useState("kind"); // kind | en
  const [query, setQuery] = useState("");
  const cells = useRef(new Map());
  const scroller = useRef(null);
  const panel = useRef(null);
  const reveal = useRef(false);

  const compact = !wide && scope === "main";
  const element = PERIODIC_TABLE[selected - 1];
  const shown = compact ? PERIODIC_TABLE.filter(isMain) : PERIODIC_TABLE;
  const hits = useMemo(() => findElements(query), [query]);
  const found = hits && new Set(hits.map(({ number }) => number));
  // Genau ein Element ist mit Tab erreichbar, auch wenn das gewählte gerade nicht zu sehen ist.
  const reachable = shown.includes(element) ? selected : shown[0].number;

  const pick = (next) => {
    reveal.current = true;
    onSelect(next.number);
  };

  // Nach Suche und Umschalten rückt die Tafel seitlich zum Element. Nach oben oder
  // unten springt sie nicht, sonst verschwände das Suchfeld unter den Fingern.
  useEffect(() => {
    if (!reveal.current) return;
    reveal.current = false;
    const [cell, box] = [cells.current.get(selected), scroller.current];
    if (cell && box) box.scrollLeft = cell.offsetLeft - (box.clientWidth - cell.offsetWidth) / 2;
  }, [selected, scope]);

  const search = (text) => {
    setQuery(text);
    const [best] = findElements(text) ?? [];
    if (!best) return;
    if (!isMain(best)) setScope("all");
    pick(best);
  };

  const showScope = (next) => {
    setScope(next);
    reveal.current = true;
  };

  const onKeyDown = (event) => {
    const step = STEPS[event.key];
    const from = shown.find(({ number }) => number === Number(event.target.dataset?.number));
    if (!step || !from) return;
    event.preventDefault();
    const here = cellOf(from, compact);
    // Das nächste Element in dieser Richtung; Lücken werden übersprungen.
    const [next] = shown
      .map((item) => {
        const { column, row } = cellOf(item, compact);
        return { item, ahead: (column - here.column) * step[0] + (row - here.row) * step[1], aside: step[0] ? row - here.row : column - here.column };
      })
      .filter(({ ahead, aside }) => ahead > 0 && aside === 0)
      .sort((a, b) => a.ahead - b.ahead);
    if (!next) return;
    pick(next.item);
    const cell = cells.current.get(next.item.number);
    cell?.focus({ preventScroll: true });
    cell?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };

  const groups = Array.from({ length: 18 }, (_, i) => i + 1).filter((group) => !compact || isMain({ group }));
  const palette = <Segments label="Färben nach" options={[["kind", "Art"], ["en", "Elektronegativität"]]} value={colour} onChange={setColour} />;
  const details = <Details element={element} />;

  return (
    <div className="grid gap-4 sm:gap-5">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="element-search">
          <Field
            label="Element suchen"
            type="search"
            placeholder="Name, Symbol oder Ordnungszahl"
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
            value={query}
            onChange={(event) => search(event.target.value)}
          />
          {/* Steht in der Zeile des Feldnamens, damit beim Tippen nichts verrutscht. */}
          {hits && (
            <p aria-hidden="true" className={`element-count figures ${hits.length ? "text-mute" : "font-[650]"}`}>
              {hits.length || "Kein"} Treffer
            </p>
          )}
          <p role="status" className="sr-only">
            {hits && (hits.length ? `${hits[0].name} gewählt. ${hits.length === 1 ? "Ein Treffer" : `${hits.length} Treffer`}.` : `Kein Element passt zu „${query.trim()}“.`)}
          </p>
        </div>
        {wide && palette}
      </div>

      {!wide && (
        <div className="sm:w-fit">
          <Segments bare label="Zeigen" options={[["main", "Hauptgruppen"], ["all", "Alle Elemente"]]} value={scope} onChange={showScope} />
        </div>
      )}
      {!wide && <div ref={panel} className="element-panel" data-colour={colour}>{details}</div>}

      <div ref={scroller} className={`element-scroll ${compact ? "" : "is-wide"}`}>
        <div role="group" aria-label="Periodensystem. Die Pfeiltasten wandern von Element zu Element." className="elements" data-compact={compact || undefined} data-colour={colour} onKeyDown={onKeyDown}>
          {groups.map((group) => (
            <span key={group} aria-hidden="true" className="figures self-end pb-1 text-center text-caption text-mute" style={{ gridColumn: cellOf({ group, period: 1 }, compact).column, gridRow: 1 }}>
              {group}
            </span>
          ))}
          {wide && <div className="element-window">{details}</div>}
          {!compact &&
            [["57–71", 7], ["89–103", 8]].map(([range, row]) => (
              <span key={range} aria-hidden="true" className="element-range figures" style={{ gridColumn: 3, gridRow: row }}>
                {range}
              </span>
            ))}
          {shown.map((item) => {
            const { column, row } = cellOf(item, compact);
            const { number, symbol, name, kind, en } = item;
            return (
              <button
                key={number}
                ref={(node) => {
                  if (node) cells.current.set(number, node);
                  else cells.current.delete(number);
                }}
                type="button"
                className="element"
                style={{ gridColumn: column, gridRow: row, ...shareOf(item) }}
                data-number={number}
                data-kind={kind}
                data-empty={en ? undefined : ""}
                data-faded={found && !found.has(number) ? "" : undefined}
                aria-label={`${name}, ${symbol}, Ordnungszahl ${number}, ${CLASSES[kind]}`}
                aria-pressed={number === selected}
                tabIndex={number === reachable ? 0 : -1}
                onClick={() => {
                  onSelect(number);
                  panel.current?.scrollIntoView?.({ block: "nearest" });
                }}
              >
                <span className="element-number figures">{number}</span>
                <span className="element-symbol">{symbol}</span>
                {colour === "en" && <span className="element-number figures">{en ? comma(en.toFixed(2)) : "–"}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Auf schmalen Bildschirmen steht das Färben unten bei seiner Legende, damit die Tafel früher kommt. */}
      {!wide && <div className="flex">{palette}</div>}
      <Legend colour={colour} kinds={new Set(shown.map(({ kind }) => kind))} />
    </div>
  );
}
