"""
Bewertet Olympiade-Antworten. Über XP entscheidet nur diese Bewertung.

Dieselben Regeln stehen in `frontend/src/utils/grading/`, für die Vorschau in der
Redaktion und den Demo-Modus. `grading_cases.json` prüft beide mit denselben Beispielen:
Wer hier eine Regel ändert, ändert sie auch dort und ergänzt ein Beispiel.
"""

import math
import re
import unicodedata
from typing import Any, Optional

MAX_TEXT = 2000
MAX_ATOMS = 200
# So viele Zuordnungen probiert der Strukturvergleich höchstens.
MAX_STEPS = 50_000

SHARE = {"right": 1, "half": 0.5, "wrong": 0, "empty": 0, "unreadable": 0}


# ---------------------------------------------------------------------------
# Zahlen
# ---------------------------------------------------------------------------
POWER = re.compile(r"(.*?)(?:e|(^|[·*x×⋅])10\^?(?=[+-]?[0-9]))([+-]?[0-9]+)", re.IGNORECASE)


def _plain_number(text: str) -> Optional[str]:
    """Dezimal- und Tausenderzeichen: Kommen beide vor, ist das letzte das Komma."""
    last = max(text.rfind(","), text.rfind("."))
    if last < 0:
        return text
    mark = text[last]
    other = "." if mark == "," else ","
    if text.count(mark) > 1:
        if other in text:
            return None
        groups, digits = text.split(mark), ""
    else:
        groups, digits = text[:last].split(other), text[last + 1 :]
    if len(groups) > 1 and (
        not re.fullmatch(r"[0-9]{1,3}", groups[0])
        or any(not re.fullmatch(r"[0-9]{3}", group) for group in groups[1:])
    ):
        return None
    return ("".join(groups) or "0") + (f".{digits}" if digits else "")


def parse_number(text: str) -> Optional[float]:
    """Die Zahl in einer Eingabe, oder None, wenn dort keine (oder mehr als eine) steht."""
    text = re.sub(r"\s", "", unicodedata.normalize("NFKC", text))
    text = re.sub("[−–]", "-", text)
    sign = -1 if text.startswith("-") else 1
    bare = re.sub(r"^[+-]", "", text)
    mantissa, exponent = bare, "0"
    power = POWER.fullmatch(bare)
    # Allein stehendes 10^-3 meint 1·10^-3, eine schlichte 105 dagegen die Zahl.
    if power and power[2] == "":
        if "^" in bare:
            mantissa, exponent = "1", power[3]
    elif power:
        mantissa, exponent = power[1], power[3]
    if not re.fullmatch(r"[0-9.,]*[0-9][.,]?", mantissa):
        return None
    value = _plain_number(re.sub(r"[.,]$", "", mantissa))
    if value is None or not re.fullmatch(r"[0-9]+(\.[0-9]+)?", value):
        return None
    return sign * float(f"{value}e{exponent}")


def _close_to(value: float, target: float, tolerance: float) -> bool:
    """Bei 0 gilt die Toleranz als absoluter Abstand."""
    room = tolerance if target == 0 else abs(target) * tolerance
    return abs(value - target) <= room * (1 + 1e-9)


# ---------------------------------------------------------------------------
# Reaktionsgleichungen
# ---------------------------------------------------------------------------
ARROW = re.compile(r"<=+>|<-+>|<--+|-+>|=+>|[⇌⇄⇋↔⟷⟶→]|=")
STATE = re.compile(r"\((?:s|l|g|aq|f|fl)\)")
SPECIES = re.compile(r"[A-Z\[(][A-Za-z0-9()\[\]·+-]*")
TERM = re.compile(r"\s*([0-9]+/[0-9]+|[0-9]+(?:[.,][0-9]+)?)?\s*(.*)", re.DOTALL)


def _plain_formula(text: str) -> str:
    text = re.sub("[−–]", "-", unicodedata.normalize("NFKC", text))
    return re.sub("[*•⋅.]", "·", re.sub(r"[\^{}_\s]", "", text))


def _split_terms(side: str) -> list[str]:
    """Trennt an jedem Plus, das keine Ladung ist."""
    terms = [""]
    for i, sign in enumerate(side):
        rest = side[i + 1 :].lstrip()
        charge = (
            sign == "+"
            and i > 0
            and not side[i - 1].isspace()
            and terms[-1].strip() != ""
            and (not rest or rest[0] in "+)]}")
        )
        if sign == "+" and not charge:
            terms.append("")
        else:
            terms[-1] += sign
    return terms


def _parse_side(side: str) -> Optional[dict[str, float]]:
    found: dict[str, float] = {}
    for term in _split_terms(side):
        amount, name = TERM.fullmatch(term).groups()
        species = _plain_formula(name)
        if species != "e-" and not SPECIES.fullmatch(species):
            return None
        top, _, bottom = (amount or "1").replace(",", ".").partition("/")
        if float(bottom or 1) == 0:
            return None
        count = float(top) / float(bottom or 1)
        if not count > 0 or math.isinf(count):
            return None
        found[species] = found.get(species, 0) + count
    return found


def parse_equation(text: str) -> Optional[tuple[dict[str, float], dict[str, float]]]:
    text = STATE.sub("", text.replace("\u2044", "/").replace("½", "1/2"))
    sides = ARROW.split(re.sub("[↑↓]", "", text))
    if len(sides) != 2:
        return None
    left, right = _parse_side(sides[0]), _parse_side(sides[1])
    return (left, right) if left and right else None


def _compare_equations(mine, target) -> str:
    if any(set(a) != set(b) for a, b in zip(mine, target)):
        return "wrong"
    ratios = [a[species] / count for a, b in zip(mine, target) for species, count in b.items()]
    return "right" if all(abs(ratio / ratios[0] - 1) < 1e-6 for ratio in ratios) else "half"


# ---------------------------------------------------------------------------
# Strukturen
# ---------------------------------------------------------------------------
BOND_ORDER = {"-": 1, "=": 2, "#": 3, ":": 1}
ATOMS = {
    "C": "carbon", "O": "oxygen", "N": "nitrogen", "H": "hydrogen", "S": "sulfur",
    "P": "phosphorus", "F": "fluorine", "Cl": "chlorine", "Br": "bromine", "I": "iodine",
}  # fmt: skip
HALOGENS = {"fluorine", "chlorine", "bromine", "iodine", "halogen"}
MAX_VALENCE = {
    "carbon": 4, "oxygen": 2, "nitrogen": 3, "hydrogen": 1, "sulfur": 6, "phosphorus": 5,
    **dict.fromkeys(HALOGENS, 1),
}  # fmt: skip

Graph = tuple[list[str], list[tuple[int, int, float]]]


def parse_smiles(smiles: str) -> Graph:
    """Atomsorten und Bindungen; ValueError, wenn der Text keine einfache SMILES ist."""
    atoms: list[str] = []
    bonds: list[tuple[int, int, float]] = []
    rings: dict[str, tuple[int, Optional[int]]] = {}
    branches: list[int] = []
    current: Optional[int] = None
    order: Optional[int] = None
    for token in re.findall(r"[A-Z][a-z]?|.", smiles.strip(), re.DOTALL):
        if token in BOND_ORDER and order is None:
            order = BOND_ORDER[token]
        elif token in ATOMS:
            atoms.append(ATOMS[token])
            if current is not None:
                bonds.append((current, len(atoms) - 1, order or 1))
            current, order = len(atoms) - 1, None
        elif token in "0123456789" and current is not None:
            if token in rings:
                start, opened = rings.pop(token)
                bonds.append((start, current, opened or order or 1))
            else:
                rings[token] = (current, order)
            order = None
        elif token == "(" and current is not None and order is None:
            branches.append(current)
        elif token == ")" and branches and order is None:
            current = branches.pop()
        else:
            raise ValueError(f"SMILES nicht lesbar bei {token!r}")
    if not atoms or branches or rings or order is not None:
        raise ValueError("SMILES endet zu früh")
    return atoms, bonds


def _neighbours(graph: Graph) -> list[dict[int, float]]:
    atoms, bonds = graph
    found: list[dict[int, float]] = [{} for _ in atoms]
    for a, b, order in bonds:
        found[a][b] = found[b][a] = order
    return found


def _same_molecule(mine: Graph, target: Graph) -> bool:
    if len(mine[0]) != len(target[0]) or len(mine[1]) != len(target[1]):
        return False
    if "halogen" in mine[0] + target[0]:
        mine, target = (
            ([("halogen" if atom in HALOGENS else atom) for atom in atoms], bonds)
            for atoms, bonds in (mine, target)
        )
    near, wanted = _neighbours(mine), _neighbours(target)

    # Entlang der Bindungen, damit jede Zuordnung sofort am Nachbarn geprüft wird.
    path = [0]
    for i in path:
        path += [j for j in near[i] if j not in path]
    if len(path) != len(mine[0]):
        return False  # nicht zusammenhängend

    steps = 0
    placed: dict[int, int] = {}

    def fits(i: int, j: int) -> bool:
        return (
            mine[0][i] == target[0][j]
            and len(near[i]) == len(wanted[j])
            and all(wanted[j].get(placed[k]) == order for k, order in near[i].items() if k in placed)
        )

    def place(at: int) -> bool:
        nonlocal steps
        if at == len(path):
            return True
        i = path[at]
        anchor = next((placed[k] for k in near[i] if k in placed), None)
        for j in range(len(target[0])) if anchor is None else wanted[anchor]:
            steps += 1
            if steps > MAX_STEPS:
                return False
            if j in placed.values() or not fits(i, j):
                continue
            placed[i] = j
            if place(at + 1):
                return True
            del placed[i]
        return False

    return place(0)


def _built(answer: dict[str, Any]) -> Graph:
    """Das Gerüst aus dem Baukasten. Wasserstoffe dürfen fehlen, auch einzelne."""
    atoms = [atom for atom in answer["atoms"] if atom["type"] != "hydrogen"]
    index = {atom["id"]: i for i, atom in enumerate(atoms)}
    bonds = [
        (index[bond["atom1"]], index[bond["atom2"]], bond.get("order", 1))
        for bond in answer.get("bonds") or []
        if bond["atom1"] in index and bond["atom2"] in index
    ]
    return [atom["type"] for atom in atoms], bonds


# ---------------------------------------------------------------------------
# Teilaufgaben
# ---------------------------------------------------------------------------
def _choice(part, solution, answer) -> str:
    chosen = set(answer.get("selected") or [])
    if not chosen:
        return "empty"
    slips = len(chosen ^ set(solution["correct"]))
    if slips == 0:
        return "right"
    return "half" if part.get("multiple") and slips == 1 else "wrong"


def _number(part, solution, answer) -> str:
    mine = parse_number(answer["text"])
    if mine is None:
        return "unreadable"
    targets = [solution["value"], solution.get("carried")]
    tolerance = solution.get("tolerance", 0.02)
    near = any(target is not None and _close_to(mine, target, tolerance) for target in targets)
    return "right" if near else "wrong"


def _equation(part, solution, answer) -> str:
    mine = parse_equation(answer["text"])
    if mine is None:
        return "unreadable"
    targets = map(parse_equation, [solution["equation"], *solution.get("alternatives", [])])
    verdicts = [_compare_equations(mine, target) for target in targets if target]
    return next((verdict for verdict in ("right", "half") if verdict in verdicts), "wrong")


def _is_name(text: str) -> bool:
    """Namen erkennt man an drei Kleinbuchstaben am Stück; bei Formeln zählt groß und klein (Co, CO)."""
    return "lll" in "".join("l" if unicodedata.category(sign) == "Ll" else "-" for sign in text)


def _plain_name(text: str) -> str:
    return re.sub(r"[−–\-\s]", "", unicodedata.normalize("NFKC", text).lower())


def _short(part, solution, answer) -> str:
    for text in solution["accepted"]:
        plain = _plain_name if _is_name(text) else _plain_formula
        if plain(text) == plain(answer["text"]):
            return "right"
    return "wrong"


def _structure(part, solution, answer) -> str:
    if not answer.get("atoms"):
        return "empty"
    if len(answer["atoms"]) > MAX_ATOMS or len(answer.get("bonds") or []) > MAX_ATOMS:
        return "wrong"
    mine = _built(answer)
    if not mine[0]:
        return "wrong"
    used = [0.0] * len(mine[0])
    for a, b, order in mine[1]:
        used[a] += order
        used[b] += order
    if any(count > MAX_VALENCE.get(atom, 4) for atom, count in zip(mine[0], used)):
        return "wrong"
    targets = [solution["target_smiles"], *solution.get("alternatives", [])]
    return "right" if any(_same_molecule(mine, parse_smiles(smiles)) for smiles in targets) else "wrong"


JUDGES = {
    "choice": _choice,
    "number": _number,
    "equation": _equation,
    "short": _short,
    "structure": _structure,
}


def grade_part(part: dict[str, Any], solution: dict[str, Any], answer: Any) -> dict[str, Any]:
    """Punkte und Zustand einer automatisch bewerteten Teilaufgabe.

    Die Antwort kommt ungeprüft aus dem Browser: Was nicht passt, ist unlesbar, kein Absturz.
    """
    state = "empty"
    if isinstance(answer, dict):
        text = answer.get("text")
        if part["type"] in ("choice", "structure") or isinstance(text, str) and text.strip():
            try:
                too_long = isinstance(text, str) and len(text) > MAX_TEXT
                state = "unreadable" if too_long else JUDGES[part["type"]](part, solution, answer)
            except (TypeError, KeyError, AttributeError, ValueError, IndexError):
                state = "unreadable"
    return {"points": part["points"] * SHARE[state], "kind": "auto", "state": state}


def _model_answer(part: dict[str, Any], solution: dict[str, Any]) -> dict[str, Any]:
    """Die Musterlösung als Antwort, wie Lernende sie eingeben würden."""
    if part["type"] == "choice":
        return {"selected": solution["correct"]}
    if part["type"] == "structure":
        atoms, bonds = parse_smiles(solution["target_smiles"])
        return {
            "atoms": [{"id": i, "type": atom} for i, atom in enumerate(atoms)],
            "bonds": [{"atom1": a, "atom2": b, "order": order} for a, b, order in bonds],
        }
    if part["type"] == "number":
        return {"text": str(solution["value"])}
    return {"text": solution["equation"] if part["type"] == "equation" else solution["accepted"][0]}


def self_check(content: dict[str, Any], solutions: dict[str, Any]) -> list[str]:
    """Jede Musterlösung muss die volle Punktzahl erreichen."""
    errors = []
    for part in content["parts"]:
        if part["type"] == "self":
            continue
        solution = solutions[part["id"]]
        try:
            points = grade_part(part, solution, _model_answer(part, solution))["points"]
        except ValueError:
            points = 0
        if points != part["points"]:
            errors.append(
                f"Teilaufgabe {part['id']}: Die eigene Lösung erreicht nur {points:g} von {part['points']:g} Punkten"
            )
    return errors
