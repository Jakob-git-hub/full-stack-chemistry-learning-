import { useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  boardReducer, bondKey, boundsOfView, fragmentOf, grabbed, holeAngles, initialBoard, isClosed, planAdd, planDrop,
  possibleBonds, refuseBond, usedSites, viewOf, GRID, WORLD,
} from "../utils/board";
import { checkMolecule } from "../utils/checkMolecule";
import { elementOf, maxValenceOf, paletteFor } from "../utils/elements";
import { countAtomsByType } from "../utils/formatUtils";
import { buildHints } from "../utils/hints";
import { modelForChallenge } from "../utils/moleculeModel";
import { klack } from "../utils/sound";
import useEvent from "../utils/useEvent";
import { BoardAtom, BoardStick, EmptyGroove, Pegs } from "./builder/parts";
import Tray from "./builder/Tray";
import useGlide from "./builder/useGlide";
import CutOut from "./kit/CutOut";
import Icon from "./kit/Icon";
import Popover from "./kit/Popover";

const NOTHING = new Set();
const NO_ATOMS = [];
const ORDERS = [
  { value: 1, label: "Einfachbindung", lines: "M4 12h16" },
  { value: 2, label: "Doppelbindung", lines: "M4 8.5h16M4 15.5h16" },
  { value: 3, label: "Dreifachbindung", lines: "M4 6h16M4 12h16M4 18h16" },
];
const FORMULA = /^[A-Z][A-Za-z0-9₀-₉()]*$/;
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** "Baue Methan (CH₄) – ein Kohlenstoff mit …" → Titel, Formel, Auftrag */
function readQuestion(question, name) {
  const text = (question ?? "").trim();
  const match = /^(Baue\s.+?)(?:\s*\(([^)]+)\))?(?:\s+[–—-]\s+(.+?))?\.?$/s.exec(text);
  if (match && match[1].length <= 34 && (!match[2] || FORMULA.test(match[2]))) {
    return { title: match[1], formula: match[2], detail: match[3] ? `${capital(match[3])}.` : "" };
  }
  return { title: name ? `Baue ${name}` : "Baue das Molekül", formula: undefined, detail: text };
}

/**
 * Die Arbeitsfläche zeigt so viel Raster, wie in ihren Kasten passt: Auf dem
 * Telefon wird sie hochkant, statt alles zu schrumpfen.
 */
function useBoardSize(frame, crowd) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const node = frame.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      // Drei Atome übereinander (320 Einheiten) passen immer, auch auf eine flache Fläche.
      const scale = Math.max(0.5, Math.min(1.2, Math.max(0.7, width / 700), height / 320)) / crowd;
      flushSync(() => setSize({ width: Math.round(width / scale), height: Math.round(height / scale), scale }));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [frame, crowd]);
  return size;
}

/** Welche Atome laut Formel noch fehlen, Wasserstoff zuletzt. */
function missingAtoms(challenge, atoms) {
  const have = countAtomsByType(atoms);
  return Object.entries(countAtomsByType(challenge?.target_atoms))
    .map(([type, n]) => ({ type, n: n - (have[type] ?? 0), symbol: elementOf(type).symbol }))
    .filter(({ n }) => n > 0)
    .sort((a, b) => (a.type === "hydrogen") - (b.type === "hydrogen"));
}

/** Alles, was weiterhilft, an einem Ort: Hinweise vom Kleinen zum Großen und die Anleitung. */
function Help({ challenge, onReadManual }) {
  const hints = useMemo(() => buildHints(challenge), [challenge]);
  const [index, setIndex] = useState(0);
  const hint = hints[index];
  return (
    <Popover
      side="top"
      className="w-[min(20rem,calc(100vw-2.5rem))] p-5"
      trigger={(props) => (
        <button {...props} className="btn-quiet -ml-3">
          <Icon name="bulb" />
          Hilfe
        </button>
      )}
    >
      {(close) => (
        <>
          <div aria-live="polite">
            <p key={index}>{hint.text}</p>
            {hint.picture && <CutOut challenge={challenge} state="done" bare letters width={280} height={180} maxScale={0.8} className="mt-4" />}
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-x-5">
            {index < hints.length - 1 && (
              <button type="button" className="link min-h-[44px]" onClick={() => setIndex(index + 1)}>
                Mehr verraten
              </button>
            )}
            {onReadManual && (
              <button
                type="button"
                className="link min-h-[44px]"
                onClick={() => {
                  close({ restoreFocus: true });
                  onReadManual();
                }}
              >
                Anleitung lesen
              </button>
            )}
          </div>
        </>
      )}
    </Popover>
  );
}

export default function MoleculeBuilder({
  challenge,
  name,
  draft = null,
  sound = false,
  xpReward = 30,
  onward = null,
  onReadManual,
  onChange,
  onProgress,
  onBuilt,
  onComplete,
  free = false, // ohne Aufgabe: bauen, was man will, und im Raum ansehen
  onShow, // (Molekül) → Hinweis, warum es noch nicht geht, oder nichts; fehlt es, gibt es kein 3D
}) {
  const { question, palette_atoms, target_atoms } = challenge ?? {};
  const preplaced = challenge?.preplaced_atoms ?? NO_ATOMS;
  const pegs = useId();
  const frame = useRef(null);
  const canvas = useRef(null);

  // --- Ziel ---------------------------------------------------------------
  const task = useMemo(() => readQuestion(question, name), [question, name]);
  const model = useMemo(() => modelForChallenge(challenge), [challenge]);
  const target = useMemo(() => {
    const atoms = target_atoms?.length ? target_atoms : model?.atoms ?? [];
    const bonds = challenge?.target_bonds ?? model?.bonds.reduce((sum, bond) => sum + bond.order, 0) ?? 0;
    return { atoms, parts: atoms.length + bonds };
  }, [challenge, model, target_atoms]);
  const palette = useMemo(() => paletteFor(palette_atoms, target.atoms), [palette_atoms, target.atoms]);
  const orders = ORDERS.filter(({ value }) => free || value < 3 || challenge?.target_smiles?.includes("#"));

  // --- Zustand ------------------------------------------------------------
  const [state, dispatch] = useReducer(boardReducer, null, () => initialBoard({ preplaced, draft }));
  const { atoms, bonds } = state;
  const [picked, setPicked] = useState(null); // { kind: "atom" | "bond", id }
  const [bondMode, setBondMode] = useState(false);
  const [order, setOrder] = useState(1);
  const [drag, setDrag] = useState(null); // { id, point, dx, dy }
  const [reach, setReach] = useState(null); // Verbinder, der vom ersten Atom zum Finger gespannt ist
  const [carry, setCarry] = useState(null); // { item, point } aus der Ablage
  const [byKey, setByKey] = useState(false);
  const [notice, setNotice] = useState({ text: "", id: null, turn: 0 });
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const solved = Boolean(result?.correct);

  const size = useBoardSize(frame, free ? 1.35 : Math.max(1, Math.sqrt(target.atoms.length / 10)));
  const scale = size?.scale ?? 1;
  const view = useMemo(() => (size ? viewOf(size) : { x: 0, y: 0, ...WORLD }), [size]);
  const bounds = useMemo(() => boundsOfView(view), [view]);

  const toWorld = (event) => {
    const box = canvas.current?.getBoundingClientRect();
    if (!event || !box?.width || !box.height) return null;
    return {
      x: view.x + ((event.clientX - box.left) / box.width) * view.width,
      y: view.y + ((event.clientY - box.top) / box.height) * view.height,
    };
  };
  const onBoard = (p) => p && p.x >= view.x && p.x <= view.x + view.width && p.y >= view.y && p.y <= view.y + view.height;

  // --- Was gerade zu sehen ist --------------------------------------------
  const plan = drag ? planDrop(state, drag.id, drag.point, bounds) : null;
  const adding = carry && onBoard(carry.point) ? planAdd(state, carry.item, carry.point, bounds) : null;
  const dragged = drag?.id ?? null;
  const held = useMemo(() => (dragged ? grabbed(dragged, bonds) : NOTHING), [dragged, bonds]);
  const [dx, dy] = [drag?.dx ?? 0, drag?.dy ?? 0];
  const laid = useMemo(
    () =>
      held.size === 0
        ? atoms
        : atoms.map((atom) => (held.has(atom.id) ? { ...atom, x: Math.round(atom.x + dx), y: Math.round(atom.y + dy) } : atom)),
    [atoms, held, dx, dy]
  );
  const torn = plan?.pulled ? dragged : null;
  const joined = useMemo(
    () =>
      bonds
        .filter((bond) => bond.atom1 !== torn && bond.atom2 !== torn)
        .map((bond) => ({ ...bond, key: bondKey(bond), order: bond.order ?? 1 })),
    [bonds, torn]
  );
  const place = new Map(laid.map((atom) => [atom.id, atom]));
  const glide = useGlide({ atoms: laid, bonds: joined, held, instant: byKey });

  // --- Nach außen melden --------------------------------------------------
  const first = useRef(true);
  const report = useEvent((edited) => {
    const strokes = bonds.reduce((sum, bond) => sum + (bond.order ?? 1), 0);
    onProgress?.(target.parts ? Math.min(1, (atoms.length + strokes) / target.parts) : 0);
    if (edited) onChange?.({ atoms, bonds });
  });
  useEffect(() => {
    report(!first.current);
    first.current = false;
  }, [atoms, bonds, report]);

  const joints = useRef(bonds.length);
  useEffect(() => {
    if (sound && bonds.length !== joints.current) {
      klack(bonds.length > joints.current ? undefined : { pitch: 0.7, volume: 0.6 });
    }
    joints.current = bonds.length;
  }, [bonds.length, sound]);

  // --- Handeln ------------------------------------------------------------
  const hush = () => setNotice((last) => (last.text ? { ...last, text: "", id: null } : last));
  const change = (action) => {
    setResult(null);
    hush();
    dispatch(action);
  };

  const connect = (id1, id2, strength) => {
    const refusal = refuseBond(id1, id2, strength, state);
    if (refusal) setNotice((last) => ({ text: refusal.message, id: refusal.id, turn: last.turn + 1 }));
    else change({ type: "connect", id1, id2, order: strength });
  };

  const lastWell = useRef(null);
  const add = (item, well) => {
    // Angetippt fliegt die Kugel herüber und steckt sich an, wie beim Ziehen. Mit der
    // Tastatur liegt sie sofort da und wird mit der orangen Linie verbunden.
    setByKey(!well);
    if (!well) lastWell.current = document.activeElement;
    const anchorId = picked?.kind === "atom" ? picked.id : null;
    const id = `atom-${state.count}`;
    if (well) glide.launch(id, toWorld(well), { flies: true });
    change({ type: "add", element: item, bounds, anchorId, snap: Boolean(well) });
    // Wasserstoff ist immer ein Ende: Gewählt bleibt das Atom, an dem weitergebaut wird.
    if (!bondMode && maxValenceOf(item.type) > 1) setPicked({ kind: "atom", id });
  };

  // --- Zeiger -------------------------------------------------------------
  // press lebt außerhalb des Zustands: Bewegungen kommen öfter als Bilder.
  const press = useRef(null);
  const tick = useRef(0);
  useEffect(() => () => cancelAnimationFrame(tick.current), []);

  const pickAtom = (id) => {
    if (!bondMode) {
      setPicked({ kind: "atom", id });
      return;
    }
    const from = picked?.kind === "atom" ? picked.id : null;
    if (from && from !== id) connect(from, id, order);
    setPicked(from ? null : { kind: "atom", id });
  };

  const downAtom = useEvent((event, id) => {
    event.stopPropagation();
    if (event.button > 0) return;
    setByKey(false);
    hush();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const start = toWorld(event);
    press.current = bondMode && picked ? null : { id, start, last: start, moved: false, stretch: bondMode };
    pickAtom(id);
  });

  const moveOn = (event) => {
    const hand = press.current;
    const point = hand && toWorld(event);
    if (!point) return;
    hand.start ??= point;
    hand.last = point;
    if (!hand.moved && Math.hypot(point.x - hand.start.x, point.y - hand.start.y) < 6) return;
    hand.moved = true;
    if (tick.current) return;
    tick.current = requestAnimationFrame(() => {
      tick.current = 0;
      const now = press.current;
      if (!now) return;
      if (now.stretch) setReach({ id: now.id, point: now.last });
      else setDrag({ id: now.id, point: now.last, dx: now.last.x - now.start.x, dy: now.last.y - now.start.y });
    });
  };

  const release = (cancelled) => {
    const hand = press.current;
    press.current = null;
    cancelAnimationFrame(tick.current);
    tick.current = 0;
    setDrag(null);
    setReach(null);
    if (!hand?.moved || cancelled) return;
    if (hand.stretch) {
      const goal = atoms.find(
        (atom) => atom.id !== hand.id && Math.hypot(atom.x - hand.last.x, atom.y - hand.last.y) < elementOf(atom.type, atom).radius + 16
      );
      if (goal) {
        connect(hand.id, goal.id, order);
        setPicked(null);
      }
      return;
    }
    const plan = planDrop(state, hand.id, hand.last, bounds);
    if (plan) change({ type: "drop", plan });
  };

  const downStick = useEvent((event, id) => {
    event.stopPropagation();
    setBondMode(false);
    setPicked((last) => (last?.id === id ? null : { kind: "bond", id }));
  });

  // --- Tastatur -----------------------------------------------------------
  const remove = () => {
    if (picked?.kind === "bond") change({ type: "remove-bond", key: picked.id });
    if (picked?.kind === "atom") change({ type: "remove-atom", id: picked.id });
    setPicked(null);
  };

  const nudge = (id, [stepX, stepY]) => {
    const moving = grabbed(id, bonds);
    const moves = {};
    atoms.forEach((atom) => {
      if (moving.has(atom.id)) moves[atom.id] = { x: atom.x + stepX, y: atom.y + stepY };
    });
    const free = Object.values(moves).every(
      (p) =>
        p.x >= bounds.left && p.x <= bounds.right && p.y >= bounds.top && p.y <= bounds.bottom &&
        atoms.every((atom) => moving.has(atom.id) || Math.hypot(atom.x - p.x, atom.y - p.y) >= 64)
    );
    if (free) change({ type: "drop", plan: { moves, bonds } });
  };

  const keyAtom = useEvent((event, id) => {
    const step = { ArrowLeft: [-GRID, 0], ArrowRight: [GRID, 0], ArrowUp: [0, -GRID], ArrowDown: [0, GRID] }[event.key];
    const erase = event.key === "Delete" || event.key === "Backspace";
    if (!step && !erase && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    setByKey(true);
    if (step) nudge(id, step);
    else if (erase) {
      change({ type: "remove-atom", id });
      setPicked(null);
    } else pickAtom(id);
  });

  const keyBoard = (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
      event.preventDefault();
      setByKey(true);
      change({ type: "undo" });
    }
    if (event.key === "Escape" && (bondMode || picked)) {
      event.stopPropagation(); // Erst die Auswahl aufheben, dann einen Dialog darum herum schließen.
      setBondMode(false);
      setPicked(null);
    }
  };

  // --- Prüfen -------------------------------------------------------------
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** Was auf der Fläche liegt, in Fensterpixeln: So kann es in der nächsten Ansicht am selben Fleck liegen. */
  const snapshot = () => {
    const index = new Map(atoms.map((atom, i) => [atom.id, i]));
    const box = canvas.current.getBoundingClientRect();
    const unit = box.width ? box.width / view.width : 1;
    return {
      unit,
      atoms: atoms.map(({ type, symbol, x, y }) => ({
        type,
        symbol,
        x: box.left + (x - view.x) * unit,
        y: box.top + (y - view.y) * unit,
      })),
      bonds: bonds.map((bond) => ({ a: index.get(bond.atom1), b: index.get(bond.atom2), order: bond.order ?? 1 })),
    };
  };
  const show = () => {
    const problem = onShow(snapshot());
    if (problem) setNotice((last) => ({ text: problem, id: null, turn: last.turn + 1 }));
  };

  const judge = useEvent(() => {
    const outcome = checkMolecule(state, challenge);
    setChecking(false);
    setBondMode(false);
    hush();
    setResult((last) => ({ ...outcome, turn: (last?.turn ?? 0) + 1 }));
    if (!outcome.correct) return;
    onBuilt?.(snapshot());
    onComplete?.(xpReward);
  });

  const check = () => {
    if (checking || solved) return;
    setChecking(true);
    setPicked(null);
    timer.current = setTimeout(judge, 300);
  };

  const pairs = possibleBonds({ atoms: laid, bonds: joined });
  const facing = (id) =>
    pairs.filter((pair) => pair.atom1 === id || pair.atom2 === id).map((pair) => place.get(pair.atom1 === id ? pair.atom2 : pair.atom1));
  const offers = !drag && !carry && !bondMode && !solved ? pairs : [];
  const closed = isClosed(state);
  const pickedAtom = picked?.kind === "atom" ? atoms.find((atom) => atom.id === picked.id) : null;
  const pickedBond = picked?.kind === "bond" ? joined.find((bond) => bond.key === picked.id) : null;
  const seat = plan?.joined ? { from: plan.partner, to: plan.moves[drag.id], type: place.get(drag.id).type } : adding?.partner ? { from: adding.partner, to: adding.place, type: carry.item.type } : null;
  const flagged = new Set([...(result?.atoms ?? []), ...(notice.id ? [notice.id] : [])]);
  const nameOf = (id) => elementOf(place.get(id)?.type, place.get(id)).name;

  // Die Bindungsstärken erscheinen unter der Fläche; auf niedrigen Telefonen erst holen.
  const tools = useRef(null);
  const wantsTools = bondMode || Boolean(pickedBond);
  useEffect(() => {
    if (wantsTools) tools.current?.scrollIntoView?.({ block: "nearest" });
  }, [wantsTools]);

  // Eine Zeile, die immer sagt, was als Nächstes geht.
  let coach = "";
  const missing = missingAtoms(challenge, atoms);
  const needsOrder = model && Math.max(0, ...model.bonds.map((bond) => bond.order));
  if (notice.text) coach = notice.text;
  else if (bondMode) coach = pickedAtom ? "Wähle jetzt das zweite Atom." : "Wähle zuerst ein Atom aus.";
  else if (solved) coach = "";
  else if (atoms.length === 0) coach = "Tippe unten auf ein Atom.";
  else if (offers.length) coach = offers.length > 1 ? "Tippe auf die orangen Linien." : "Tippe auf die orange Linie.";
  else if (free) coach = closed || fragmentOf(atoms[0].id, bonds).size === atoms.length ? (onShow ? "Fehlender Wasserstoff kommt in 3D dazu." : "Wasserstoffe darfst du weglassen.") : "Noch sind nicht alle Atome verbunden.";
  else if (closed) coach = "Fertig? Dann lass es prüfen.";
  else if (needsOrder > 1 && joined.length > 0 && joined.every((bond) => bond.order === 1) && !missing.some(({ type }) => type !== "hydrogen"))
    coach = pickedBond
      ? `Wähle jetzt unten die ${needsOrder === 2 ? "zwei" : "drei"} Striche.`
      : `Tippe auf den Stab und mach daraus eine ${needsOrder === 2 ? "Doppelbindung" : "Dreifachbindung"}.`;
  else if (missing.length) {
    const verb = missing.length === 1 && missing[0].n === 1 ? "Es fehlt" : "Es fehlen";
    coach = `${bonds.length ? `${verb} noch` : `Tippe unten auf ein Atom. ${verb}`} ${missing.map(({ n, symbol }) => `${n} ${symbol}`).join(" und ")}.`;
  } else if (challenge) coach = "Noch sind nicht alle Atome verbunden.";

  const shaking = result && !result.correct ? (result.turn % 2 ? "shake" : "shake-again") : "";
  const jolt = notice.turn % 2 ? "shake" : "shake-again";

  return (
    <div className={`builder mx-auto grid w-full gap-y-4 ${free ? "is-free" : "max-w-[60rem] px-5 sm:px-8"}`} onKeyDown={keyBoard}>
      {!free && <div>
        <h1 className="title sm:text-[1.75rem] sm:tracking-[-0.01em]">
          {task.title}
          {task.formula && <span className="ml-3 whitespace-nowrap font-[650] text-mute">{task.formula}</span>}
        </h1>
        <p className="mt-1 text-mute sm:text-lead">{task.detail}</p>
      </div>}

      {/* Der freie Baukasten kann über einer Lektion liegen; jeden Namen darf es nur einmal geben. */}
      <div className="board recess relative" style={free ? undefined : { viewTransitionName: "molecule" }}>
        {/* Sagt immer, was als Nächstes geht. Feste Höhe, damit die Atome liegen bleiben. */}
        <div role="status" className="board-status pointer-events-none relative z-20 h-14 shrink-0 pl-5 pr-28 pt-4 font-[600] leading-5 sm:h-16 sm:pl-6 sm:pt-5">
          {solved ? (
            <p className="name verdict flex items-center gap-2 text-ok">
              <Icon name="check" strokeWidth={3} />
              Richtig!
            </p>
          ) : result ? (
            <p className="verdict">
              <span className="name text-bad">Noch nicht ganz richtig</span>
              <span className="block">{result.reason}</span>
            </p>
          ) : (
            <p key={coach}>{coach}</p>
          )}
        </div>
        <div ref={frame} className="board-frame">
          <svg
            ref={canvas}
            viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
            className={`absolute inset-0 h-full w-full touch-none overflow-visible ${solved ? "pointer-events-none" : ""}`}
            role="group"
            aria-label="Arbeitsfläche"
            onPointerDown={(event) => {
              if (event.target !== event.currentTarget && !event.target.dataset?.ground) return;
              setPicked(null);
              hush();
              setBondMode(false);
            }}
            onPointerMove={moveOn}
            onPointerUp={() => release(false)}
            onPointerCancel={() => release(true)}
          >
            <defs>
              <Pegs id={pegs} />
            </defs>
            <rect data-ground="1" x={view.x} y={view.y} width={view.width} height={view.height} fill="transparent" />
            <rect
              data-ground="1"
              x={bounds.left - GRID / 2}
              y={bounds.top - GRID / 2}
              width={Math.max(0, bounds.right - bounds.left) + GRID}
              height={Math.max(0, bounds.bottom - bounds.top) + GRID}
              fill={`url(#${pegs})`}
            />

            {seat && (
              <>
                <EmptyGroove preview p={place.get(seat.from.id) ?? seat.from} q={seat.to} />
                <circle cx={seat.to.x} cy={seat.to.y} r={elementOf(seat.type).radius + 3} fill="oklch(var(--core))" />
              </>
            )}
            {offers.map(({ atom1, atom2 }) => (
              <EmptyGroove
                key={`${atom1}|${atom2}`}
                p={place.get(atom1)}
                q={place.get(atom2)}
                label={`${nameOf(atom1)} und ${nameOf(atom2)} verbinden`}
                onPick={(byKeyboard) => {
                  setPicked(null);
                  connect(atom1, atom2, 1);
                  // Die Linie verschwindet; weiter geht es bei dem Atom, das zuletzt dazukam.
                  if (byKeyboard) lastWell.current?.focus();
                }}
              />
            ))}
            {reach && (
              <path
                d={`M${place.get(reach.id).x} ${place.get(reach.id).y}L${reach.point.x} ${reach.point.y}`}
                stroke="oklch(var(--core))"
                strokeWidth="13"
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}

            <g className={shaking}>
              {joined.map((bond) => {
                const [p, q] = [place.get(bond.atom1), place.get(bond.atom2)];
                return (
                  <BoardStick
                    key={`${bond.key}-${bond.order}`}
                    id={bond.key}
                    x1={p.x}
                    y1={p.y}
                    x2={q.x}
                    y2={q.y}
                    order={bond.order}
                    selected={pickedBond?.key === bond.key}
                    nodeRef={glide.stick}
                    onDown={downStick}
                  />
                );
              })}
              {laid.map((atom) => (
                <g key={atom.id} className={notice.id === atom.id ? jolt : ""}>
                  <BoardAtom
                    id={atom.id}
                    type={atom.type}
                    symbol={elementOf(atom.type, atom).symbol}
                    x={atom.x}
                    y={atom.y}
                    holes={holeAngles(atom, laid, joined, facing(atom.id)).join(" ")}
                    label={`${elementOf(atom.type, atom).name}, ${usedSites(atom.id, bonds)} von ${maxValenceOf(atom.type)} Bindungsstellen besetzt`}
                    selected={pickedAtom?.id === atom.id}
                    picking={bondMode}
                    flagged={flagged.has(atom.id)}
                    lifted={held.has(atom.id)}
                    hit={22 / scale}
                    nodeRef={glide.atom}
                    onDown={downAtom}
                    onKey={keyAtom}
                  />
                </g>
              ))}
            </g>
          </svg>
        </div>

        <div className="absolute right-2 top-1.5 z-20 flex text-mute sm:right-3 sm:top-2.5">
          <button type="button" className="btn-quiet" aria-label="Rückgängig" title="Rückgängig" disabled={!state.past.length} onClick={() => { setByKey(false); setPicked(null); change({ type: "undo" }); }}>
            <Icon name="undo" />
          </button>
          <button type="button" className="btn-quiet" aria-label="Zurücksetzen" title="Fläche leeren" disabled={!atoms.some((atom) => !atom.locked) && !bonds.length} onClick={() => { setPicked(null); change({ type: "reset" }); }}>
            <Icon name="repeat" />
          </button>
        </div>

        <div className="board-controls flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-3 pb-3 sm:px-5 sm:pb-4">
          <Tray
            items={palette}
            scale={scale}
            plain={free}
            onAdd={add}
            onCarry={(item, event) => setCarry({ item, point: toWorld(event) })}
            onDrop={(item, event) => {
              const point = toWorld(event);
              setCarry(null);
              setByKey(false);
              if (!onBoard(point)) return;
              glide.launch(`atom-${state.count}`, point);
              change({ type: "add", element: item, bounds, point });
            }}
          />
          <div ref={tools} className="board-tools ml-2 flex h-14 items-center gap-1 sm:ml-0 sm:h-[5.25rem]">
            <button
              type="button"
              className="btn-quiet aria-pressed:bg-ink aria-pressed:text-foam"
              aria-label="Atome verbinden"
              aria-pressed={bondMode}
              onClick={() => {
                setPicked(null);
                hush();
                setBondMode((on) => !on);
              }}
            >
              <Icon name="bond" />
              {/* Auf dem Telefon macht die Beschriftung den Bindungsstärken Platz. */}
              <span className={bondMode || pickedBond ? "hidden sm:inline" : ""}>Verbinden</span>
            </button>
            {(pickedBond || (pickedAtom && !pickedAtom.locked && !bondMode)) && (
              <button type="button" className="btn-quiet" aria-label="Entfernen" title="Auswahl entfernen" onClick={remove}>
                <Icon name="trash" />
              </button>
            )}
            {(bondMode || pickedBond) && (
              <div role="group" aria-label="Bindungsstärke" className="flex">
                {orders.map(({ value, label, lines }) => {
                  const on = (pickedBond ? pickedBond.order : order) === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-label={label}
                      title={label}
                      aria-pressed={on}
                      className="btn-quiet aria-pressed:bg-ink/15"
                      onClick={() => {
                        setOrder(value);
                        if (pickedBond && pickedBond.order !== value) connect(pickedBond.atom1, pickedBond.atom2, value);
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                        <path d={lines} />
                      </svg>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {free ? onShow && (
        <button type="button" className={`btn btn-lg w-full sm:w-auto sm:justify-self-end ${atoms.length ? "btn-core" : "btn-foam"}`} onClick={show}>
          <Icon name="rotate" />
          In 3D ansehen
        </button>
      ) : (
      <div className="builder-foot">
        <Help challenge={challenge} onReadManual={onReadManual} />
        {onward ? (
          <button type="button" className="btn btn-lg btn-core grow sm:grow-0" disabled={onward.busy} onClick={onward.go}>
            {onward.label}
            {!onward.busy && <Icon name="arrow-right" />}
          </button>
        ) : (
          <button
            type="button"
            className={`btn btn-lg grow sm:min-w-[13rem] sm:grow-0 ${closed ? "btn-core" : "btn-foam"}`}
            aria-busy={checking}
            disabled={solved}
            onClick={check}
          >
            Überprüfen
          </button>
        )}
      </div>
      )}
    </div>
  );
}
