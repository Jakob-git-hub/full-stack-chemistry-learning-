import { useState, useCallback, useRef, useMemo, useEffect, memo } from "react";
import { countAtomsByType } from "../utils/formatUtils";
import { parseSmiles, moleculesAreIsomorphic } from "../utils/smilesUtils";
import { difficultyLabel } from "../utils/labels";

// ---------------------------------------------------------------------------
// Atom-Typen und ihre Eigenschaften
// ---------------------------------------------------------------------------
const ATOM_TYPES = {
  carbon: { symbol: "C", name: "Kohlenstoff", color: "var(--chemvibe-ink)", radius: 18 },
  hydrogen: { symbol: "H", name: "Wasserstoff", color: "var(--chemvibe-card)", radius: 12 },
  oxygen: { symbol: "O", name: "Sauerstoff", color: "var(--chemvibe-rose)", radius: 16 },
  nitrogen: { symbol: "N", name: "Stickstoff", color: "var(--chemvibe-indigo)", radius: 16 },
  // Sammeltyp für F, Cl, Br, I; das konkrete Element steht im Atom-Symbol.
  halogen: { symbol: "X", name: "Halogen", color: "var(--chemvibe-emerald)", radius: 16 },
};

// Maximale Valenz pro Element-Typ (gebundene Elektronenpaare)
const MAX_VALENCY = {
  carbon: 4,
  hydrogen: 1,
  oxygen: 2,
  nitrogen: 3,
  halogen: 1,
};

const BOND_COLOR = "var(--chemvibe-muted)";
const BOND_STROKE_WIDTH = 4;

// ---------------------------------------------------------------------------
// SVG-Icons für UI-Aktionen (stroke-basiert, currentColor)
// ---------------------------------------------------------------------------
const CheckIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const CrossIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const LinkIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);

const SearchIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const TrashIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);
const BOND_ORDERS = [
  { value: 1, label: "Einfachbindung" },
  { value: 2, label: "Doppelbindung" },
  { value: 3, label: "Dreifachbindung" },
];
// Versatz der Bindungslinien in Vielfachen von BOND_STROKE_WIDTH (Linien bleiben optisch getrennt)
const BOND_LINE_OFFSETS = {
  1: [0],
  2: [-1, 1],
  3: [-2, 0, 2],
};
const CANVAS_WIDTH = 700;
const CANVAS_HEIGHT = 500;
const GRID_SIZE = 40;

// Stabiler Default-Wert für preplaced_atoms, damit das Array nicht bei jedem
// Render eine neue Referenz bekommt (würde den useEffect in eine Endlosschleife treiben).
const DEFAULT_PREPLACED_ATOMS = [];

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------
function snapToGrid(value) {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

function createPreplacedAtoms(preplacedAtoms) {
  return preplacedAtoms.map((atom, index) => ({
    id: `pre-${index}`,
    type: atom.type,
    symbol: atom.symbol,
    x: atom.x ?? 200 + index * 60,
    y: atom.y ?? 200,
    locked: true,
  }));
}

// ---------------------------------------------------------------------------
// Memoisiertes Atom-Item: wird nur neu gerendert, wenn sich die eigenen Props
// ändern (Position, Auswahl, Drag-Status). Verhindert, dass beim Ziehen eines
// Atoms alle anderen Atome und Bindungen mitrerendern.
// ---------------------------------------------------------------------------
const AtomItem = memo(function AtomItem({
  atom,
  typeInfo,
  selectedAtomId,
  draggingAtomId,
  bondMode,
  bondOrder,
  onBondToggle,
  onSelect,
  onStartDrag,
  onRemove,
}) {
  const isSelected = selectedAtomId === atom.id;
  const isLocked = atom.locked;
  const isDragging = draggingAtomId === atom.id;

  return (
    <g
      transform={`translate(${atom.x},${atom.y})`}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (bondMode) {
          if (selectedAtomId && selectedAtomId !== atom.id) {
            onBondToggle(selectedAtomId, atom.id, bondOrder);
          } else if (!selectedAtomId) {
            onSelect(atom.id);
          }
          return;
        }
        if (!isLocked) {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          onSelect(atom.id);
          onStartDrag(atom.id);
        }
      }}
      style={{ cursor: isLocked ? "default" : isDragging ? "grabbing" : "move" }}
    >
      <circle
        r={typeInfo.radius}
        fill={typeInfo.color}
        stroke={isSelected ? "var(--chemvibe-amber)" : "var(--chemvibe-ink-secondary)"}
        strokeWidth={isSelected ? 3 : 2}
        filter="url(#atomShadow)"
      />
      <text
        x={0}
        y={4}
        textAnchor="middle"
        fill={atom.type === "hydrogen" ? "var(--chemvibe-ink-secondary)" : "var(--chemvibe-card)"}
        fontSize={typeInfo.radius * 0.6}
        fontWeight="bold"
        fontFamily="system-ui, sans-serif"
        pointerEvents="none"
      >
        {atom.symbol ?? typeInfo.symbol}
      </text>
      {!isLocked && (
        <circle
          cx={typeInfo.radius - 6}
          cy={-typeInfo.radius + 6}
          r={6}
          fill="var(--chemvibe-rose)"
          // Ohne stopPropagation würde der Atom-Handler den Zeiger einfangen und der
          // Klick auf den Punkt ginge an das Atom statt an diesen Handler.
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(atom.id);
          }}
          style={{ cursor: "pointer" }}
        />
      )}
    </g>
  );
});
AtomItem.displayName = "AtomItem";

// ---------------------------------------------------------------------------
// MoleculeBuilder Komponente
// ---------------------------------------------------------------------------
export default function MoleculeBuilder({
  challenge,
  onComplete,
  xpReward = 30,
}) {
  const {
    question,
    target_smiles,
    target_atoms = [],
    target_bonds = null,
    preplaced_atoms = DEFAULT_PREPLACED_ATOMS,
    palette_atoms = [
      { type: "carbon", symbol: "C", name: "Kohlenstoff" },
      { type: "hydrogen", symbol: "H", name: "Wasserstoff" },
      { type: "oxygen", symbol: "O", name: "Sauerstoff" },
      { type: "nitrogen", symbol: "N", name: "Stickstoff" },
    ],
    difficulty = "medium",
  } = challenge || {};

  const svgRef = useRef(null);

  // -------------------------------------------------------------------------
  // Drag-Performance: Die Atom-Position wird nicht bei jedem Pointer-Event
  // (hunderte pro Sekunde) ins State geschrieben, sondern maximal einmal pro
  // Animation Frame (~60 fps) gedrosselt. Das verhindert einen kompletten
  // Komponenten-Render (alle Atome + Bindungen + Palette neu rendern) während
  // des Ziehens und macht die Interaktion spürbar flüssiger.
  // -------------------------------------------------------------------------
  const dragFrameRef = useRef(null);
  const dragTargetRef = useRef(null);

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  const [atoms, setAtoms] = useState(() => createPreplacedAtoms(preplaced_atoms));

  // Ref, damit addAtom immer auf den aktuellsten Stand zugreift und nicht auf eine
  // veraltete Closure (wichtig beim schnellen Hinzufügen mehrerer Atome ohne Koordinaten).
  const atomsRef = useRef(atoms);
  useEffect(() => {
    atomsRef.current = atoms;
  }, [atoms]);
  const [bonds, setBonds] = useState([]);
  const [bondOrder, setBondOrder] = useState(1);
  const [selectedAtomId, setSelectedAtomId] = useState(null);
  const [draggingAtomId, setDraggingAtomId] = useState(null);
  const [bondMode, setBondMode] = useState(false);
  const [validationResult, setValidationResult] = useState(null); // null | "correct" | "incorrect"
  const [validationMessage, setValidationMessage] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [xpAwarded, setXpAwarded] = useState(false);

  // prefers-reduced-motion respektieren: Animationen nur bei Bedarf.
  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    []
  );

  // -------------------------------------------------------------------------
  // Atom zum Canvas hinzufügen
  // -------------------------------------------------------------------------
  const addAtom = useCallback(
    (type, x, y, symbol) => {
      // Wenn keine Koordinaten angegeben, platziere den Atom nicht stapelnd
      // (verschiebe ihn leicht vom letzten Atom oder in die Mitte)
      let placeX = x;
      let placeY = y;
      if (x === undefined || y === undefined) {
        const last = atomsRef.current[atomsRef.current.length - 1];
        placeX = last ? last.x + 60 : CANVAS_WIDTH / 2;
        placeY = last ? last.y : CANVAS_HEIGHT / 2;
      }
      const newAtom = {
        id: `atom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type,
        symbol,
        x: snapToGrid(placeX),
        y: snapToGrid(placeY),
        locked: false,
      };
      setAtoms((prev) => [...prev, newAtom]);
      setSelectedAtomId(newAtom.id);
    },
    []
  );

  // -------------------------------------------------------------------------
  // Atom position aktualisieren (Drag)
  // -------------------------------------------------------------------------
  const updateAtomPosition = useCallback((id, x, y) => {
    setAtoms((prev) =>
      prev.map((atom) =>
        atom.id === id ? { ...atom, x: snapToGrid(x), y: snapToGrid(y) } : atom
      )
    );
  }, []);

  // Schreibt die zuletzt angepeilte Drag-Position maximal einmal pro Frame ins State.
  const flushDrag = useCallback(() => {
    dragFrameRef.current = null;
    const target = dragTargetRef.current;
    dragTargetRef.current = null;
    if (target) {
      updateAtomPosition(target.id, target.x, target.y);
    }
  }, [updateAtomPosition]);

  // Beim Komponenten-Unmount einen offenen Frame abbrechen (kein State-Update auf unmounted tree).
  useEffect(() => {
    return () => {
      if (dragFrameRef.current) {
        cancelAnimationFrame(dragFrameRef.current);
        dragFrameRef.current = null;
      }
    };
  }, []);

  // -------------------------------------------------------------------------
  // Atom löschen
  // -------------------------------------------------------------------------
  const removeAtom = useCallback((id) => {
    setAtoms((prev) => prev.filter((a) => a.id !== id));
    setBonds((prev) =>
      prev.filter((b) => b.atom1 !== id && b.atom2 !== id)
    );
    setSelectedAtomId(null);
  }, []);

  // -------------------------------------------------------------------------
  // Bindung zwischen zwei Atomen erstellen / entfernen
  // -------------------------------------------------------------------------
  const toggleBond = useCallback((id1, id2, order) => {
    if (id1 === id2) return;

    setBonds((prev) => {
      const existingIndex = prev.findIndex(
        (bond) =>
          (bond.atom1 === id1 && bond.atom2 === id2) ||
          (bond.atom1 === id2 && bond.atom2 === id1)
      );
      if (existingIndex === -1) {
        return [...prev, { atom1: id1, atom2: id2, order }];
      }

      if ((prev[existingIndex].order ?? 1) === order) {
        return prev.filter((_, index) => index !== existingIndex);
      }

      return prev.map((bond, index) =>
        index === existingIndex ? { ...bond, order } : bond
      );
    });
    setSelectedAtomId(null);
  }, []);

  // -------------------------------------------------------------------------
  // Validierung gegen Zielstruktur
  // -------------------------------------------------------------------------
  const validateMolecule = useCallback(() => {
    setIsValidating(true);

    // Kurze Verzögerung für visuelles Feedback
    setTimeout(() => {
      let isCorrect = false;
      let message = "";
      const bondOrderCount = bonds.reduce((count, bond) => count + (bond.order ?? 1), 0);

      // --- Bindungsprüfung: jede Bindung muss zwei verschiedene, existierende
      //     Atome verbinden; die Summe der Bindungsordnungen zwischen zwei
      //     Atomen darf deren maximale Mehrfachbindung (max. 3, begrenzt durch
      //     die kleinere Element-Valenz) nicht überschreiten ---
      const atomById = new Map(atoms.map((atom) => [atom.id, atom]));
      let bondsOk = true;
      let bondsMessage = "";
      const failsBonds = (msg) => {
        if (bondsOk) bondsMessage = msg;
        bondsOk = false;
      };
      const pairBondOrder = new Map();
      const validBonds = [];
      bonds.forEach((bond) => {
        const order = bond.order ?? 1;
        const a = bond.atom1;
        const b = bond.atom2;
        if (!atomById.has(a) || !atomById.has(b)) {
          failsBonds("Eine Bindung verweist auf ein Atom, das nicht mehr existiert.");
          return;
        }
        if (a === b) {
          failsBonds("Ein Atom kann nicht mit sich selbst verbunden werden.");
          return;
        }
        if (!Number.isInteger(order) || order < 1 || order > 3) {
          failsBonds("Ungültige Bindungsart (nur Einfach-, Doppel- oder Dreifachbindungen).");
          return;
        }
        const pairKey = a < b ? `${a}::${b}` : `${b}::${a}`;
        pairBondOrder.set(pairKey, (pairBondOrder.get(pairKey) || 0) + order);
        validBonds.push({ a, b, order });
      });
      pairBondOrder.forEach((total, pairKey) => {
        const [a, b] = pairKey.split("::");
        const maxPairOrder = Math.min(
          3,
          MAX_VALENCY[atomById.get(a)?.type] ?? 4,
          MAX_VALENCY[atomById.get(b)?.type] ?? 4
        );
        if (total > maxPairOrder) {
          failsBonds(
            `Zwischen zwei Atomen sind höchstens ${maxPairOrder} Bindungsordnungen möglich (gefunden: ${total}).`
          );
        }
      });

      // --- Valenzprüfung: Gesamtbindungsordnung pro Atom darf das für den
      //     Element-Typ zulässige Maximum nicht überschreiten ---
      const atomBondOrder = {};
      validBonds.forEach(({ a, b, order }) => {
        atomBondOrder[a] = (atomBondOrder[a] || 0) + order;
        atomBondOrder[b] = (atomBondOrder[b] || 0) + order;
      });

      let valencyOk = true;
      let valencyMessage = "";
      atoms.forEach((atom) => {
        const maxValency = MAX_VALENCY[atom.type] ?? 4;
        const used = atomBondOrder[atom.id] || 0;
        if (used > maxValency) {
          valencyOk = false;
          const symbol = atom.symbol ?? ATOM_TYPES[atom.type]?.symbol ?? "?";
          valencyMessage = `Ein Atom (${symbol}) hat zu viele Bindungen (${used} > ${maxValency}).`;
        }
      });

      // --- Konnektivitätsprüfung: alle Atome müssen Teil der verbundenen
      //     Struktur sein (außer bei Einzel-Atom-Molekülen) ---
      let connectivityOk = true;
      let connectivityMessage = "";
      if (bondsOk && atoms.length > 1) {
        const adjacency = {};
        atoms.forEach((atom) => {
          adjacency[atom.id] = [];
        });
        validBonds.forEach(({ a, b }) => {
          adjacency[a].push(b);
          adjacency[b].push(a);
        });
        const visited = new Set([atoms[0].id]);
        const stack = [atoms[0].id];
        while (stack.length) {
          const current = stack.pop();
          for (const neighbor of adjacency[current]) {
            if (!visited.has(neighbor)) {
              visited.add(neighbor);
              stack.push(neighbor);
            }
          }
        }
        if (visited.size !== atoms.length) {
          connectivityOk = false;
          connectivityMessage = "Alle Atome müssen miteinander verbunden sein.";
        }
      }

      const structureOk = bondsOk && valencyOk && connectivityOk;

      if (target_smiles) {
        // Ziel-SMILES validieren: die aufgebaute Struktur muss (bis auf
        // Isomorphie) exakt mit der Ziel-SMILES übereinstimmen, nicht nur
        // die Atom- und Bindungsanzahl treffen. Dadurch werden konstitutionelle
        // Isomere (z. B. "CCO" vs. "COC") zuverlässig abgelehnt.
        let smilesParseOk = true;
        let smilesMessage = "";
        let targetGraph = null;
        try {
          targetGraph = parseSmiles(target_smiles);
        } catch (e) {
          smilesParseOk = false;
          smilesMessage = e.message;
        }

        if (!smilesParseOk) {
          isCorrect = false;
          message = `Ungültige Ziel-SMILES: ${smilesMessage}`;
        } else {
          // Atome und Bindungen des selbstgebauten Moleküls als Graph
          const atomIndexById = new Map(atoms.map((atom, i) => [atom.id, i]));
          const userAtoms = atoms.map((atom) => ({
            id: atom.id,
            type: atom.type,
            symbol: atom.symbol,
          }));
          const userBonds = bonds
            .map((bond) => {
              const a = atomIndexById.get(bond.atom1);
              const b = atomIndexById.get(bond.atom2);
              if (a === undefined || b === undefined) return null;
              return { a, b, order: bond.order ?? 1 };
            })
            .filter((bond) => bond !== null);

          // Für den Isomorphie-Check gegen das SMILES-Graph werden Wasserstoff-
          // Atome ausgefiltert, wenn target_atoms sie explizit auflistet (SMILES
          // enthält nur implizite Wasserstoffe). Sonst würde z. B. Methan (C mit
          // 4 expliziten H) nie dem SMILES-Graph "C" (1 Atom, 0 Bindungen)
          // isomorph sein.
          let isoUserAtoms = userAtoms;
          let isoUserBonds = userBonds;
          if (target_atoms && target_atoms.length > 0) {
            const hydroIndices = new Set();
            userAtoms.forEach((ua, i) => { if (ua.type === "hydrogen") hydroIndices.add(i); });
            const indexMap = new Map();
            let ni = 0;
            userAtoms.forEach((ua, i) => { if (!hydroIndices.has(i)) indexMap.set(i, ni++); });
            isoUserAtoms = userAtoms.filter((_, i) => !hydroIndices.has(i));
            isoUserBonds = userBonds
              .filter((b) => !hydroIndices.has(b.a) && !hydroIndices.has(b.b))
              .map((b) => ({ a: indexMap.get(b.a), b: indexMap.get(b.b), order: b.order }));
          }

          const isomorphic = moleculesAreIsomorphic(
            isoUserAtoms,
            isoUserBonds,
            targetGraph.atoms,
            targetGraph.bonds
          );

          // Wenn target_atoms angegeben ist, zusätzlich die Atom- und
          // Bindungsanzahl gegen die explizite Zielstruktur prüfen (z. B.
          // explizite Wasserstoffe in target_atoms, die im SMILES implizit sind).
          let atomBondMatch = true;
          if (target_atoms && target_atoms.length > 0) {
            const userAtomCounts = countAtomsByType(atoms);
            const targetAtomCounts = countAtomsByType(target_atoms);

            const atomsMatch = Object.keys({
              ...userAtomCounts,
              ...targetAtomCounts,
            }).every(
              (key) => (userAtomCounts[key] || 0) === (targetAtomCounts[key] || 0)
            );
            const bondsMatch =
              target_bonds === null || bondOrderCount === target_bonds;
            atomBondMatch = atomsMatch && bondsMatch;
          }

          isCorrect = isomorphic && structureOk && atomBondMatch;

          if (!bondsOk) {
            message = bondsMessage;
          } else if (!valencyOk) {
            message = valencyMessage || "Prüfe die Valenz der Atome.";
          } else if (!connectivityOk) {
            message = connectivityMessage;
          } else if (isCorrect) {
            message = "Das Molekül wurde korrekt aufgebaut.";
          } else if (!isomorphic) {
            message = "Die Struktur stimmt nicht mit der Ziel-SMILES überein.";
          } else {
            message = "Anzahl der Atome oder Bindungen stimmt nicht mit der Zielangabe überein.";
          }
        }
      } else if (target_atoms && target_atoms.length > 0) {
        // Validierung über target_atoms / target_bonds
        const userAtomCounts = countAtomsByType(atoms);
        const targetAtomCounts = countAtomsByType(target_atoms);

        const atomsMatch = Object.keys({ ...userAtomCounts, ...targetAtomCounts }).every(
          (key) => (userAtomCounts[key] || 0) === (targetAtomCounts[key] || 0)
        );
        const bondsMatch = target_bonds === null || bondOrderCount === target_bonds;

        isCorrect = atomsMatch && bondsMatch && structureOk;

        if (!bondsOk) {
          message = bondsMessage;
        } else if (!valencyOk) {
          message = valencyMessage || "Prüfe die Valenz der Atome.";
        } else if (!connectivityOk) {
          message = connectivityMessage;
        } else {
          message = isCorrect
            ? "Das Molekül wurde korrekt aufgebaut."
            : "Prüfe die Struktur.";
        }
      } else {
        isCorrect = false;
        message = "Keine Zielstruktur definiert.";
      }

      setValidationResult(isCorrect ? "correct" : "incorrect");
      setValidationMessage(message);

      if (isCorrect && !xpAwarded && onComplete) {
        setXpAwarded(true);
        onComplete(xpReward);
      }

      setIsValidating(false);
    }, 300);
  }, [atoms, bonds, target_smiles, target_atoms, target_bonds, xpReward, xpAwarded, onComplete]);

  // -------------------------------------------------------------------------
  // Beim Lektions-/Challenge-Wechsel den Baukasten zurücksetzen, statt die
  // Komponente über key={lessonKey} komplett neu zu mounten (sonst würden
  // SVG-DOM und Event-Listener jedes Mal zerstört und neu aufgebaut).
  // -------------------------------------------------------------------------
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setAtoms(createPreplacedAtoms(preplaced_atoms));
      setBonds([]);
      setSelectedAtomId(null);
      setValidationResult(null);
      setValidationMessage("");
      setXpAwarded(false);
      setBondMode(false);
      setBondOrder(1);
    });
    return () => cancelAnimationFrame(id);
  }, [challenge?.target_smiles, preplaced_atoms]);

  // -------------------------------------------------------------------------
  // Reset / Neubau
  // -------------------------------------------------------------------------
  const resetMolecule = useCallback(() => {
    setAtoms(createPreplacedAtoms(preplaced_atoms));
    setBonds([]);
    setSelectedAtomId(null);
    setValidationResult(null);
    setValidationMessage("");
    setXpAwarded(false);
    setBondMode(false);
    setBondOrder(1);
  }, [preplaced_atoms]);

  // Atom-Positionen einmal pro Render als Map, statt pro Bindung ein .find()
  // über alle Atome zu laufen (O(bonds * atoms) -> O(bonds)).
  const atomPositionMap = useMemo(
    () => new Map(atoms.map((a) => [a.id, { x: a.x, y: a.y }])),
    [atoms]
  );

  // -------------------------------------------------------------------------
  // Render: Bindungs-Linien (memoisiert, neu erstellt nur bei Bond-Änderungen)
  // -------------------------------------------------------------------------
  const renderBonds = useCallback(() => {
    return bonds.map((bond, index) => {
      const atom1 = atomPositionMap.get(bond.atom1);
      const atom2 = atomPositionMap.get(bond.atom2);
      if (!atom1 || !atom2) return null;

      const dx = atom2.x - atom1.x;
      const dy = atom2.y - atom1.y;
      const length = Math.hypot(dx, dy) || 1;
      const offsetX = (-dy / length) * BOND_STROKE_WIDTH;
      const offsetY = (dx / length) * BOND_STROKE_WIDTH;
      const offsets = BOND_LINE_OFFSETS[bond.order ?? 1] ?? [0];

      return offsets.map((offset) => (
        <line
          key={`bond-${index}-${offset}`}
          x1={atom1.x + offsetX * offset}
          y1={atom1.y + offsetY * offset}
          x2={atom2.x + offsetX * offset}
          y2={atom2.y + offsetY * offset}
          stroke={BOND_COLOR}
          strokeWidth={BOND_STROKE_WIDTH}
          strokeLinecap="round"
        />
      ));
    });
  }, [bonds, atomPositionMap]);

  // -------------------------------------------------------------------------
  // Render-Handler für einzelne Atome: delegiert an das memoisierte AtomItem.
  // Wird per useCallback stabil gehalten, damit AtomItem nicht unnötig re-rendert.
  // -------------------------------------------------------------------------
  const renderAtom = useCallback(
    (atom) => (
      <AtomItem
        key={atom.id}
        atom={atom}
        typeInfo={ATOM_TYPES[atom.type] || ATOM_TYPES.carbon}
        selectedAtomId={selectedAtomId}
        draggingAtomId={draggingAtomId}
        bondMode={bondMode}
        bondOrder={bondOrder}
        onBondToggle={toggleBond}
        onSelect={setSelectedAtomId}
        onStartDrag={setDraggingAtomId}
        onRemove={removeAtom}
      />
    ),
    [selectedAtomId, draggingAtomId, bondMode, bondOrder, toggleBond, removeAtom]
  );

  // -------------------------------------------------------------------------
  // Render: Atom-Palette (memoisiert)
  // -------------------------------------------------------------------------
  const renderPalette = useCallback(() => {
    return (
      <div className="chemvibe-slide p-3">
        {palette_atoms.map((atomType) => {
          const typeInfo = ATOM_TYPES[atomType.type] || ATOM_TYPES.carbon;
          return (
            <button
              key={atomType.symbol ?? atomType.type}
              onClick={() => addAtom(atomType.type, undefined, undefined, atomType.symbol)}
              className={`w-12 h-12 rounded-[var(--chemvibe-radius-sm)] flex items-center justify-center border-2 transition-all ${
                selectedAtomId && bondMode
                  ? "border-[var(--chemvibe-amber)] bg-[var(--chemvibe-amber-soft)]"
                  : "border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] hover:border-[var(--chemvibe-border-hover)]"
              }`}
              aria-label={`${atomType.name} hinzufügen`}
              title={atomType.name}
            >
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{
                  backgroundColor: typeInfo.color,
                  boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
                }}
              >
                <span
                  className={`font-bold text-sm ${
                    atomType.type === "hydrogen"
                      ? "text-[var(--chemvibe-ink-secondary)]"
                      : "text-[var(--chemvibe-card)]"
                  }`}
                >
                  {atomType.symbol ?? typeInfo.symbol}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  }, [palette_atoms, selectedAtomId, bondMode, addAtom]);

  // -------------------------------------------------------------------------
  // Render: Validierungs-Feedback (memoisiert)
  // -------------------------------------------------------------------------
  const renderFeedback = useCallback(() => {
    if (!validationResult) return null;

    const isCorrect = validationResult === "correct";
    return (
      <div
        className={`px-6 py-3 rounded-xl font-semibold flex items-center gap-3 ${
          !prefersReducedMotion && "animate-bounce"
        } ${
          isCorrect
            ? "bg-[var(--chemvibe-emerald-soft)] text-[var(--chemvibe-emerald)] border border-[var(--chemvibe-emerald-soft)]"
            : "bg-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)] border border-[var(--chemvibe-rose-soft)]"
        }`}
      >
        {isCorrect ? <CheckIcon /> : <CrossIcon />}
        <div className="flex flex-col">
          <span>
            {isCorrect
              ? `Richtig! ${xpReward} XP verdient.`
              : "Noch nicht ganz richtig. Versuche es erneut."}
          </span>
          {validationMessage && (
            <span className="text-sm font-normal">{validationMessage}</span>
          )}
        </div>
      </div>
    );
  }, [validationResult, validationMessage, xpReward, prefersReducedMotion]);

  // -------------------------------------------------------------------------
  // Haupt-Render
  // -------------------------------------------------------------------------
  return (
    <div className="chemvibe-page overflow-hidden flex flex-col h-full">
      {/* Kopfbereich: Frage */}
      <div className="p-4 sm:p-6 bg-[var(--chemvibe-bg-secondary)] border-b border-[var(--chemvibe-border)]">
        <div className="flex items-center gap-3 mb-2">
          <span className="text-[var(--chemvibe-amber)] font-bold text-sm uppercase tracking-wider">
            Molekül-Baukasten
          </span>
          <span className="px-2 py-1 rounded-full text-xs font-semibold bg-[var(--chemvibe-card)] border border-[var(--chemvibe-border)]">
            {difficultyLabel(difficulty)}
          </span>
        </div>
        <h3 className="text-lg font-semibold text-[var(--chemvibe-ink)]">{question}</h3>
        {target_smiles && (
          <p className="text-sm text-[var(--chemvibe-ink-secondary)] mt-1">
            Ziel-SMILES: <code className="bg-[var(--chemvibe-bg-secondary)] px-1.5 py-0.5 rounded">{target_smiles}</code>
          </p>
        )}
      </div>

      {/* Arbeitsfläche */}
      <div className="flex-1 bg-[var(--chemvibe-bg-secondary)] p-3 sm:p-6 overflow-auto">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
          className="block h-auto w-full touch-none bg-[var(--chemvibe-card)] rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-border)] shadow-sm"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedAtomId(null);
              setBondMode(false);
              setDraggingAtomId(null);
            }
          }}
          onPointerMove={(e) => {
            if (draggingAtomId) {
              const rect = svgRef.current?.getBoundingClientRect();
              if (rect?.width > 0 && rect.height > 0) {
                const atom = atoms.find((a) => a.id === draggingAtomId);
                if (atom && !atom.locked) {
                  const newX = Math.max(
                    0,
                    Math.min(
                      CANVAS_WIDTH,
                      snapToGrid(((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH)
                    )
                  );
                  const newY = Math.max(
                    0,
                    Math.min(
                      CANVAS_HEIGHT,
                      snapToGrid(((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT)
                    )
                  );
                  // Zielposition merken; den eigentlichen State-Update drosseln.
                  dragTargetRef.current = { id: draggingAtomId, x: newX, y: newY };
                  if (!dragFrameRef.current) {
                    dragFrameRef.current = requestAnimationFrame(flushDrag);
                  }
                }
              }
            }
          }}
          onPointerUp={() => {
            if (dragFrameRef.current) {
              cancelAnimationFrame(dragFrameRef.current);
              dragFrameRef.current = null;
            }
            flushDrag();
            setDraggingAtomId(null);
          }}
          onPointerCancel={() => {
            if (dragFrameRef.current) {
              cancelAnimationFrame(dragFrameRef.current);
              dragFrameRef.current = null;
            }
            flushDrag();
            setDraggingAtomId(null);
          }}
        >
          <defs>
            <filter id="atomShadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation={3} floodOpacity={0.15} />
            </filter>
          </defs>

          {/* Grid-Hintergrund */}
          <pattern
            id="grid"
            width={GRID_SIZE}
            height={GRID_SIZE}
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="var(--chemvibe-border)"
              strokeWidth="1"
            />
          </pattern>
          <rect width="100%" height="100%" fill="url(#grid)" />

          {/* Bindungen */}
          {renderBonds()}

          {/* Atome */}
          {atoms.map(renderAtom)}
        </svg>

        <div className="mt-3 flex flex-wrap gap-2 sm:gap-3">
          <button
            onClick={() => {
              setSelectedAtomId(null);
              setDraggingAtomId(null);
              setBondMode((prev) => !prev);
            }}
            aria-pressed={bondMode}
            className={`min-h-11 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              bondMode
                ? "bg-[var(--chemvibe-amber)] text-white shadow-md"
                : "bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)] border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-bg-secondary)]"
            }`}
          >
            {bondMode ? (
              <>
                <CheckIcon className="mr-1" /> Atome verbinden
              </>
            ) : (
              <>
                <LinkIcon className="mr-1" /> Atome verbinden
              </>
            )}
          </button>
          <p aria-live="polite" className="basis-full text-sm text-[var(--chemvibe-ink-secondary)]">
            {bondMode
              ? selectedAtomId
                ? "Wähle jetzt das zweite Atom."
                : "Wähle zuerst ein Atom aus."
              : "Zum Verbinden: Modus aktivieren und nacheinander zwei Atome antippen."}
          </p>
          {bondMode && (
            <div role="group" aria-label="Bindungsordnung" className="flex flex-wrap gap-2">
              {BOND_ORDERS.map((bond) => (
                <button
                  key={bond.value}
                  type="button"
                  aria-pressed={bondOrder === bond.value}
                  onClick={() => setBondOrder(bond.value)}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-semibold ${
                    bondOrder === bond.value
                      ? "border-[var(--chemvibe-indigo)] bg-[var(--chemvibe-indigo)] text-white"
                      : "border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)]"
                  }`}
                >
                  {bond.label}
                </button>
              ))}
            </div>
          )}
          <button
            onClick={resetMolecule}
            className="min-h-11 px-4 py-2 rounded-lg text-sm font-semibold text-[var(--chemvibe-rose)] bg-[var(--chemvibe-card)] border border-[var(--chemvibe-rose-soft)] hover:bg-[var(--chemvibe-rose-soft)]"
          >
            <>
              <TrashIcon className="mr-1" /> Zurücksetzen
            </>
          </button>
        </div>
      </div>

      {/* Untere Leiste: Palette + Validierung */}
      <div className="p-4 sm:p-6 border-t border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)]">
        <div className="flex flex-col lg:flex-row gap-6 items-start lg:items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--chemvibe-muted)] uppercase tracking-wider mb-2">
              Bausteine
            </p>
            {renderPalette()}
          </div>

          <div className="flex flex-col gap-3 w-full lg:w-auto">
            {renderFeedback()}
            <button
              onClick={validateMolecule}
              disabled={isValidating}
              className={`w-full lg:w-auto px-8 py-3 rounded-xl font-bold text-lg transition-all shadow-lg ${
                validationResult === "correct"
                  ? "bg-[var(--chemvibe-emerald)] text-white disabled:opacity-60 btn-press"
                  : isValidating
                  ? "bg-[var(--chemvibe-muted-soft)] text-[var(--chemvibe-muted)] cursor-not-allowed"
                  : "bg-[var(--chemvibe-indigo)] text-white hover:bg-[var(--chemvibe-indigo)]/90 hover:shadow-[var(--chemvibe-shadow-hover)] btn-press"
              }`}
            >
              {isValidating ? "Prüfe..." : (
                <>
                  <SearchIcon className="mr-1" /> Überprüfen
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}