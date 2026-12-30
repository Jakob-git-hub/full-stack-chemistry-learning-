"""Tests für `grading.py`. Die Beispiele teilt sich das Backend mit dem Frontend."""

import json
import time
from pathlib import Path

import pytest

import grading

CASES = json.loads((Path(__file__).parent / "grading_cases.json").read_text(encoding="utf-8"))


def _built(answer):
    if not answer or "smiles" not in answer:
        return answer
    return grading._model_answer({"type": "structure"}, {"target_smiles": answer["smiles"]})


def _state(part, solution, answer):
    return grading.grade_part({"id": "a", "points": 2, **part}, solution, answer)["state"]


@pytest.mark.parametrize(("text", "value"), CASES["numbers"])
def test_numbers(text, value):
    assert grading.parse_number(text) == (None if value is None else pytest.approx(value))


@pytest.mark.parametrize("text", CASES["unreadableEquations"])
def test_unreadable_equations(text):
    assert grading.parse_equation(text) is None


@pytest.mark.parametrize("smiles", CASES["smiles"]["readable"])
def test_readable_smiles(smiles):
    grading.parse_smiles(smiles)


@pytest.mark.parametrize("smiles", CASES["smiles"]["unreadable"])
def test_unreadable_smiles(smiles):
    with pytest.raises(ValueError):
        grading.parse_smiles(smiles)


@pytest.mark.parametrize(
    ("part", "solution", "answer", "expected"),
    [(case["part"], case["solution"], *answer) for case in CASES["parts"] for answer in case["answers"]],
)
def test_parts(part, solution, answer, expected):
    assert _state(part, solution, _built(answer)) == expected


@pytest.mark.parametrize(
    ("kind", "solution"),
    [
        ("choice", {"correct": ["a"]}),
        ("number", {"value": 1}),
        ("equation", {"equation": "H2 -> H2"}),
        ("short", {"accepted": ["CO"]}),
        ("structure", {"target_smiles": "CO"}),
    ],
)
@pytest.mark.parametrize(
    "answer",
    [
        "x", 3, [], {"text": 5}, {"text": ["x"]}, {"text": "9" * 100_000}, {"selected": 4}, {"selected": [["a"]]},
        {"selected": "b"}, {"atoms": 3}, {"atoms": ["x"]}, {"atoms": [{}]}, {"atoms": [{"id": [], "type": "carbon"}]},
        {"atoms": [{"id": 1, "type": ["x"]}]}, {"atoms": [{"id": 1, "type": "gold"}], "bonds": 7},
        {"atoms": [{"id": 1, "type": "carbon"}], "bonds": [{"atom1": 1, "atom2": 1, "order": "x"}]},
    ],
)
def test_nonsense_never_crashes_or_scores(kind, solution, answer):
    assert _state({"type": kind}, solution, answer) in ("empty", "unreadable", "wrong")


def test_large_symmetric_molecules_stay_fast():
    # Zwei gleich große Käfige, die sich nur an einer Stelle unterscheiden
    target = "C" + "C(C)(C)" * 30 + "C"
    other = "C" + "C(C)(C)" * 29 + "C(CC)" + "C"
    start = time.perf_counter()
    assert _state({"type": "structure"}, {"target_smiles": target}, _built({"smiles": target})) == "right"
    assert _state({"type": "structure"}, {"target_smiles": target}, _built({"smiles": other})) == "wrong"
    assert time.perf_counter() - start < 2


def test_self_check_names_the_part():
    parts = [
        {"id": "a", "type": "number", "points": 1},
        {"id": "b", "type": "structure", "points": 2},
        {"id": "c", "type": "equation", "points": 1.5},
        {"id": "d", "type": "self", "points": 1},
    ]
    solutions = {"a": {"value": 1.8e-5}, "b": {"target_smiles": "C[Mg]Br"}, "c": {"equation": "N2 + H2"}, "d": {}}
    errors = grading.self_check({"parts": parts}, solutions)
    assert [error[:14] for error in errors] == ["Teilaufgabe b:", "Teilaufgabe c:"]
