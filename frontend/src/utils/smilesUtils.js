// ---------------------------------------------------------------------------
// Einfacher SMILES-Parser für die Molekül-Validierung
//
// Unterstützt eine Teilmenge von SMILES, ausreichend für organische
// Chemie-Lektionen:
//   - Atome: C, O, N, H, Halogene F, Cl, Br, I (zweibuchstabige Elemente wie Cl, Br)
//   - Bindungen: - (einfach), = (doppel), # (dreifach), Default = einfach
//   - Verzweigungen in Klammern: z. B. CC(C)O
//   - Ringverschlüsse (Ziffern): erzeugen schließende Bindungen, z. B. C1CCCCC1
//     oder C=1CCCCC=1 (Bindungssymbol vor der Ziffer)
// ---------------------------------------------------------------------------

// SMILES-Bindungssymbol → Bindungsreihenfolge
const BOND_ORDER = {
  "-": 1,
  "=": 2,
  "#": 3,
  ":": 1, // aromatisch, vereinfacht als einfach
};

// SMILES-Element-Symbol → interner Atom-Typ (wie in MoleculeBuilder und im Backend verwendet)
const SMILES_TO_ATOM_TYPE = {
  C: "carbon",
  O: "oxygen",
  N: "nitrogen",
  H: "hydrogen",
  F: "halogen",
  Cl: "halogen",
  Br: "halogen",
  I: "halogen",
};

/**
 * Parst einen SMILES-String zu einem Graphen (Atome + Bindungen).
 *
 * @param {string} smiles - z. B. "C=C", "CCO", "CC(C)O"
 * @returns {{ atoms: Array<{ id: number, symbol: string, type: string }>,
 *            bonds: Array<{ a: number, b: number, order: number }> }}
 * @throws {Error} wenn der SMILES-String nicht parst werden kann
 */
export function parseSmiles(smiles) {
  if (!smiles || typeof smiles !== "string") {
    throw new Error("SMILES-String ist leer oder ungültig.");
  }

  const s = smiles.trim();
  if (s.length === 0) {
    throw new Error("SMILES-String ist leer.");
  }

  let index = 0;
  const atoms = [];
  const bonds = [];
  const ringOpenings = new Map(); // digit -> { atomId, bondOrder }

  function peek() {
    return s[index];
  }

  // Liest ein Element-Symbol (z. B. C, O, Cl, Br).
  function parseAtomSymbol() {
    const start = index;
    if (index >= s.length) {
      throw new Error("Unerwartetes Ende des SMILES-Strings.");
    }
    const ch = s[index];
    if (!/[A-Z]/.test(ch)) {
      throw new Error(
        `Erwartet ein Element-Symbol an Position ${index}, gefunden: "${ch}".`
      );
    }
    index++;
    if (index < s.length && /[a-z]/.test(s[index])) {
      index++; // zweiter Buchstabe (z. B. Cl, Br)
    }
    return s.slice(start, index);
  }

  // Liest optionales Bindungssymbol; null, wenn keins angegeben ist.
  function parseBond() {
    const ch = peek();
    if (ch in BOND_ORDER) {
      index++;
      return BOND_ORDER[ch];
    }
    return null;
  }

  // Parst eine Kette von Atomen; jedes neue Atom wird an `current` angebunden.
  // parent = null bei der Top-Level-Kette (erster Atom ohne Vorgänger).
  function parseChain(parent) {
    let current = parent;
    while (index < s.length) {
      const ch = peek();
      if (ch === ")") {
        break; // Ende einer Verzweigung
      }
      if (ch === "(") {
        index++; // '(' überspringen
        parseChain(current); // Verzweigung hängt am aktuellen Atom
        if (peek() !== ")") {
          throw new Error("Nicht geschlossene Klammer im SMILES-String.");
        }
        index++; // ')' überspringen
        continue;
      }
      const explicitOrder = parseBond();
      const next = peek();
      if (/[0-9]/.test(next)) {
        const digit = next;
        index++;
        const pending = ringOpenings.get(digit);
        if (pending === undefined) {
          // Erstes Auftreten dieser Ziffer: Ringöffnung merken
          ringOpenings.set(digit, { atomId: current, bondOrder: explicitOrder });
        } else {
          // Zweites Auftreten: schließende Bindung erstellen
          const ringBondOrder = pending.bondOrder ?? explicitOrder ?? 1;
          if (current !== null && pending.atomId !== null) {
            bonds.push({ a: pending.atomId, b: current, order: ringBondOrder });
          }
          ringOpenings.delete(digit);
        }
        continue;
      }
      const symbol = parseAtomSymbol();
      const type = SMILES_TO_ATOM_TYPE[symbol];
      if (type === undefined) {
        throw new Error(`Nicht unterstütztes Element im SMILES: "${symbol}".`);
      }
      const id = atoms.length;
      atoms.push({ id, symbol, type });
      if (current !== null) {
        bonds.push({ a: current, b: id, order: explicitOrder ?? 1 });
      }
      current = id;
    }
    return current;
  }

  parseChain(null);

  if (index < s.length) {
    throw new Error(
      `Unerwartete Zeichen am Ende des SMILES-Strings: "${s.slice(index)}".`
    );
  }

  return { atoms, bonds };
}

/**
 * Prüft, ob zwei Molekül-Graphen isomorph sind (gleiche Atome, gleiche
 * Bindungen incl. Reihenfolge, passendes Atom-Typen-Matching).
 *
 * @param {Array} atoms1 - [{ id, type, ... }]
 * @param {Array} bonds1 - [{ a, b, order }]
 * @param {Array} atoms2
 * @param {Array} bonds2
 * @returns {boolean}
 */
export function moleculesAreIsomorphic(atoms1, bonds1, atoms2, bonds2) {
  if (atoms1.length !== atoms2.length) return false;
  if (bonds1.length !== bonds2.length) return false;
  const n = atoms1.length;
  if (n === 0) return true;

  const adj1 = buildAdjacency(n, bonds1);
  const adj2 = buildAdjacency(n, bonds2);

  // Am stärksten eingeschränkte Knoten zuerst (höchster Grad).
  const degree1 = atoms1.map((_, i) => adj1[i].length);
  const order = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => degree1[b] - degree1[a]
  );

  const mapping = Array(n).fill(-1); // mapping[i] = Index in atoms2
  const used = Array(n).fill(false);

  function bondExists(adj, u, v, orderVal) {
    return adj[u].some((e) => e.to === v && e.order === orderVal);
  }

  function consistent(i, j) {
    // Bereits zugeordnete Nachbarn von i brauchen eine passende Bindung zu j.
    for (const { to: k, order: ord } of adj1[i]) {
      const kj = mapping[k];
      if (kj === -1) continue;
      if (!bondExists(adj2, kj, j, ord)) return false;
    }
    // Umgekehrt: bereits zugeordnete Nachbarn von j brauchen eine passende
    // Bindung in Graph1 (verhindert überzählige Bindungen).
    for (const { to: l, order: ord } of adj2[j]) {
      const li = mapping.indexOf(l);
      if (li === -1) continue;
      if (!bondExists(adj1, li, i, ord)) return false;
    }
    return true;
  }

  function backtrack(pos) {
    if (pos === n) return true;
    const i = order[pos];
    for (let j = 0; j < n; j++) {
      if (used[j]) continue;
      if (!isSameElement(atoms1[i], atoms2[j])) continue;
      if (!consistent(i, j)) continue;
      mapping[i] = j;
      used[j] = true;
      if (backtrack(pos + 1)) return true;
      mapping[i] = -1;
      used[j] = false;
    }
    return false;
  }

  return backtrack(0);
}

// "halogen" ist ein Sammeltyp: nur dort entscheidet zusätzlich das Symbol (z. B. Cl oder Br),
// sofern beide Atome eines haben.
function isSameElement(a, b) {
  if (a.type !== b.type) return false;
  return a.type !== "halogen" || !a.symbol || !b.symbol || a.symbol === b.symbol;
}

function buildAdjacency(n, bonds) {
  const adj = Array.from({ length: n }, () => []);
  for (const { a, b, order } of bonds) {
    adj[a].push({ to: b, order });
    adj[b].push({ to: a, order });
  }
  return adj;
}
