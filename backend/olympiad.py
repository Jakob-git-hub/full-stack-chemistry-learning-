"""
Olympiade-Training: Aufgaben und Versuche.

Beide Appwrite-Tabellen haben keine Rechte für Clients, nur dieses Modul liest und
schreibt sie. Lösungen verlassen den Server für Lernende erst mit der Abgabe. Bewertet wird
hier (`grading.py`); aus der App kommen nur Punkte, die Lernende sich selbst geben, und die
bringen keine XP.

`main.py` bindet den Router am Ende ein, darum kommt alles Gemeinsame von `main`.
"""

import json
import os
from datetime import datetime, timedelta, timezone
from typing import Annotated, Any, Literal, Optional, Union

from appwrite.id import ID
from appwrite.query import Query
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

import grading
import main

PROBLEMS = os.getenv("APPWRITE_PROBLEMS_COLLECTION_ID", "problems")
ATTEMPTS = os.getenv("APPWRITE_ATTEMPTS_COLLECTION_ID", "attempts")

PROBLEM_XP = 50
PAGE = 100
MAX_ANSWERS_CHARS = 200_000

# Probeklausur wie in der 2. Runde. Reihenfolge und Mischung stehen auch im Frontend (utils/exam.js).
EXAM_TIME = timedelta(minutes=180)
EXAM_GRACE = timedelta(minutes=2)
EXAM_MIX = {"gemischt": 1, "anorganisch": 2, "physikalisch": 2, "organik": 2, "analytik": 1}

router = APIRouter(prefix="/olympiad", tags=["olympiad"])


# ---------------------------------------------------------------------------
# Aufbau einer Aufgabe
# ---------------------------------------------------------------------------
class Strict(BaseModel):
    """Unbekannte Felder sind Fehler: So landet keine Lösung aus Versehen im `content`."""

    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


Text = Annotated[str, Field(min_length=1)]
Points = Annotated[float, Field(gt=0, le=100, multiple_of=0.5)]


class Part(Strict):
    id: str = Field(pattern=r"^[a-z][a-z0-9]{0,3}$")
    points: Points
    topic: Text
    prompt: Text
    carry: Optional[Text] = None


class Option(Strict):
    id: Text
    text: Text


class ChoicePart(Part):
    type: Literal["choice"]
    options: list[Option] = Field(min_length=2)
    multiple: bool = False

    @model_validator(mode="after")
    def _distinct_options(self):
        if len({option.id for option in self.options}) != len(self.options):
            raise ValueError("Zwei Antworten haben dieselbe id")
        return self


class NumberPart(Part):
    type: Literal["number"]
    unit: str = ""


class EquationPart(Part):
    type: Literal["equation"]


class ShortPart(Part):
    type: Literal["short"]


class StructurePart(Part):
    type: Literal["structure"]
    # Atomsorten im Baukasten; ohne Angabe alle
    palette: Optional[list[Text]] = Field(None, min_length=1)


class SelfPart(Part):
    type: Literal["self"]


AnyPart = Annotated[
    Union[ChoicePart, NumberPart, EquationPart, ShortPart, StructurePart, SelfPart],
    Field(discriminator="type"),
]


class Content(Strict):
    intro: Text
    parts: list[AnyPart] = Field(min_length=1, max_length=20)


class Solution(Strict):
    explanation: Text


class ChoiceSolution(Solution):
    correct: list[Text] = Field(min_length=1)


class NumberSolution(Solution):
    value: float
    tolerance: float = Field(0.02, ge=0, le=0.5)
    carried: Optional[float] = None


class EquationSolution(Solution):
    equation: Text
    alternatives: list[Text] = []


class ShortSolution(Solution):
    accepted: list[Text] = Field(min_length=1)


class StructureSolution(Solution):
    target_smiles: Text
    alternatives: list[Text] = []


class ChecklistItem(Strict):
    text: Text
    points: Points


class SelfSolution(Solution):
    checklist: list[ChecklistItem] = Field(min_length=1)


SOLUTIONS = {
    "choice": ChoiceSolution,
    "number": NumberSolution,
    "equation": EquationSolution,
    "short": ShortSolution,
    "structure": StructureSolution,
    "self": SelfSolution,
}


class Problem(Strict):
    title: str = Field(min_length=1, max_length=255)
    area: Literal["organik", "analytik", "physikalisch", "anorganisch", "gemischt"]
    minutes: int = Field(20, ge=1, le=180)
    order: int = Field(0, ge=0)
    points: Optional[float] = None
    content: Content
    solution: dict[str, Any]


def _message(err: dict[str, Any]) -> str:
    kind = err.get("type")
    if kind == "value_error":
        return str(err["msg"]).removeprefix("Value error, ")
    if kind == "extra_forbidden":
        return "dieses Feld gibt es nicht"
    if kind == "union_tag_invalid":
        return f"unbekannter Typ (erlaubt: {', '.join(SOLUTIONS)})"
    if kind == "union_tag_not_found":
        return "type fehlt"
    return main._format_error_message(err)


def _place(loc: tuple[Any, ...], raw: dict[str, Any]) -> str:
    """„Teilaufgabe b, options“ statt `content.parts.1.choice.options`."""
    names: list[str] = []
    rest = list(loc)
    if loc[:2] == ("content", "parts") and len(loc) > 2:
        part = raw["content"]["parts"][loc[2]]
        name = part.get("id") if isinstance(part, dict) else None
        names.append(f"Teilaufgabe {name or loc[2] + 1}")
        rest = [step for step in loc[3:4] if step not in SOLUTIONS] + list(loc[4:])
    names += [f"Eintrag {step + 1}" if isinstance(step, int) else str(step) for step in rest]
    return ", ".join(names) or "Aufgabe"


def _check_solution(part: Part, raw: Any) -> tuple[dict[str, Any], list[str]]:
    """Die Lösung einer Teilaufgabe und was daran nicht stimmt."""
    where = f"Teilaufgabe {part.id}, Lösung"
    if raw is None:
        return {}, [f"{where}: fehlt"]
    try:
        solution = SOLUTIONS[part.type].model_validate(raw)
    except ValidationError as exc:
        return {}, [
            ", ".join(filter(None, [where, _place(err["loc"], {}) if err["loc"] else ""]))
            + f": {_message(err)}"
            for err in exc.errors()
        ]
    errors = []
    if isinstance(solution, ChoiceSolution):
        unknown = set(solution.correct) - {option.id for option in part.options}
        if unknown:
            errors.append(f"{where}: Antwort {', '.join(sorted(unknown))} gibt es nicht")
        if len(set(solution.correct)) != len(solution.correct):
            errors.append(f"{where}: Eine Antwort steht doppelt da")
        if not part.multiple and len(solution.correct) != 1:
            errors.append(f"{where}: Ohne multiple gibt es genau eine richtige Antwort")
    if isinstance(solution, SelfSolution):
        total = sum(item.points for item in solution.checklist)
        if total != part.points:
            errors.append(f"{where}: Die Liste ergibt {total:g} statt {part.points:g} Punkte")
    return solution.model_dump(exclude_none=True), errors


def read_problem(raw: dict[str, Any]) -> dict[str, Any]:
    """Prüft eine Aufgabe und gibt die Felder für Appwrite zurück.

    Ob die eigene Lösung die volle Punktzahl erreicht, steht in der Vorschau und wird
    beim Veröffentlichen geprüft.
    """
    try:
        problem = Problem.model_validate(raw)
    except ValidationError as exc:
        errors = [f"{_place(err['loc'], raw)}: {_message(err)}" for err in exc.errors()]
        raise ValueError("\n".join(errors)) from None

    parts = problem.content.parts
    ids = [part.id for part in parts]
    errors = [f"Teilaufgabe {id_} gibt es doppelt" for id_ in sorted(set(ids)) if ids.count(id_) > 1]
    errors += [f"Lösung {id_}: Diese Teilaufgabe gibt es nicht" for id_ in problem.solution if id_ not in ids]
    total = sum(part.points for part in parts)
    if problem.points is not None and problem.points != total:
        errors.append(f"points: Die Teilaufgaben ergeben {total:g}, nicht {problem.points:g}")
    solutions = {}
    for part in parts:
        solutions[part.id], found = _check_solution(part, problem.solution.get(part.id))
        errors += found
    if errors:
        raise ValueError("\n".join(errors))
    return {
        "title": problem.title,
        "area": problem.area,
        "minutes": problem.minutes,
        "order": problem.order,
        "points": total,
        "topics": json.dumps(list(dict.fromkeys(part.topic for part in parts))),
        "content": json.dumps(problem.content.model_dump(exclude_none=True), ensure_ascii=False),
        "solution": json.dumps(solutions, ensure_ascii=False),
    }


# ---------------------------------------------------------------------------
# Appwrite
# ---------------------------------------------------------------------------
def _database():
    if not main.APPWRITE_PROJECT_ID or not main.APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Appwrite is not configured",
        )
    return main.get_databases()


async def _call(method: str, collection: str, failure: str, **arguments) -> dict[str, Any]:
    fn = getattr(_database(), method)
    try:
        return await main.run_appwrite(
            fn,
            database_id=main.APPWRITE_DATABASE_ID,
            collection_id=collection,
            **arguments,
        )
    except Exception as exc:  # noqa: BLE001
        # 400: Die ID hat nicht einmal die Form einer ID.
        by_id = method in ("get_document", "delete_document")
        if getattr(exc, "code", None) == 404 or by_id and getattr(exc, "code", None) == 400:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Das gibt es nicht (mehr)."
            ) from None
        raise main._api_error(status.HTTP_502_BAD_GATEWAY, failure, exc)


async def _all(collection: str, failure: str, queries: list[str]) -> list[dict[str, Any]]:
    """Alle Zeilen, auch über mehrere Seiten."""
    rows: list[dict[str, Any]] = []
    while True:
        after = [Query.cursor_after(rows[-1]["$id"])] if rows else []
        page = await _call(
            "list_documents", collection, failure, queries=[*queries, Query.limit(PAGE), *after]
        )
        rows += page["documents"]
        if len(page["documents"]) < PAGE:
            return rows


# ---------------------------------------------------------------------------
# Aufgaben
# ---------------------------------------------------------------------------
PROBLEMS_FAILED = "Aufgaben konnten nicht geladen werden"
SUMMARY = ("title", "area", "minutes", "points", "order")


def _summary(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["$id"],
        **{key: row.get(key) for key in SUMMARY},
        "topics": main._parse_json(row.get("topics")) or [],
    }


def _for_admin(row: dict[str, Any]) -> dict[str, Any]:
    return {
        **_summary(row),
        "status": row.get("status"),
        "createdAt": row.get("$createdAt"),
        "content": main._parse_json(row.get("content")),
        "solution": main._parse_json(row.get("solution")),
    }


async def _published(problem_id: str) -> dict[str, Any]:
    row = await _call("get_document", PROBLEMS, PROBLEMS_FAILED, document_id=problem_id)
    if row.get("status") != "published":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Das gibt es nicht (mehr)."
        )
    return row


class ImportProblemRequest(BaseModel):
    json_text: str = Field(max_length=main.MAX_IMPORT_JSON_CHARS)


@router.get("/admin/problems", dependencies=[Depends(main.require_admin_mutation)])
async def list_all_problems():
    """Alle Aufgaben samt Lösung, für die Redaktion."""
    rows = await _all(PROBLEMS, PROBLEMS_FAILED, [Query.order_asc("order")])
    return [_for_admin(row) for row in rows]


@router.post(
    "/admin/problems",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(main.require_admin_mutation)],
)
async def import_problem(request: ImportProblemRequest):
    """Prüft eine eingefügte Aufgabe und speichert sie als Entwurf."""
    try:
        data = read_problem(main.parse_lesson_json(request.json_text))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc).replace("der Lektion", "der Aufgabe"),
        ) from None
    row = await _call(
        "create_document",
        PROBLEMS,
        "Aufgabe konnte nicht gespeichert werden",
        document_id=ID.unique(),
        data={**data, "status": "draft"},
    )
    return _for_admin(row)


@router.post(
    "/admin/problems/{problem_id}/publish",
    dependencies=[Depends(main.require_admin_mutation)],
)
async def publish_problem(problem_id: str):
    """Gibt eine Aufgabe für Lernende frei. Geprüft wird noch einmal, was gespeichert ist."""
    row = await _call("get_document", PROBLEMS, PROBLEMS_FAILED, document_id=problem_id)
    draft = _for_admin(row)
    try:
        read_problem({key: draft[key] for key in (*SUMMARY, "content", "solution")})
        errors = grading.self_check(draft["content"], draft["solution"])
        if errors:
            raise ValueError("\n".join(errors))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from None
    row = await _call(
        "update_document",
        PROBLEMS,
        "Aufgabe konnte nicht veröffentlicht werden",
        document_id=problem_id,
        data={"status": "published"},
    )
    return {"id": problem_id, "status": "published"}


@router.delete(
    "/admin/problems/{problem_id}", dependencies=[Depends(main.require_admin_mutation)]
)
async def delete_problem(problem_id: str):
    await _call(
        "delete_document", PROBLEMS, "Aufgabe konnte nicht gelöscht werden", document_id=problem_id
    )
    return {"id": problem_id, "deleted": True}


Learner = Annotated[dict[str, Any], Depends(main.get_authenticated_appwrite_user)]


@router.get("/problems")
async def list_problems(user: Learner):
    """Die veröffentlichten Aufgaben, ohne Inhalt."""
    rows = await _all(
        PROBLEMS,
        PROBLEMS_FAILED,
        [Query.equal("status", "published"), Query.order_asc("order")],
    )
    return [_summary(row) for row in rows]


@router.get("/problems/{problem_id}")
async def get_problem(problem_id: str, user: Learner):
    """Eine Aufgabe ohne Lösung."""
    row = await _published(problem_id)
    return {**_summary(row), "content": main._parse_json(row["content"])}


# ---------------------------------------------------------------------------
# Versuche
# ---------------------------------------------------------------------------
ATTEMPT_FAILED = "Versuch konnte nicht gespeichert werden"
ATTEMPTS_FAILED = "Versuche konnten nicht geladen werden"


class StartRequest(BaseModel):
    problem_id: str = Field(min_length=1, max_length=64)


class AnswersRequest(BaseModel):
    # Aufgabe -> Teilaufgabe -> Antwort, wie die Bewertung im Frontend sie liest
    answers: dict[str, dict[str, dict[str, Any]]]


class ResultRequest(BaseModel):
    # Aufgabe -> Teilaufgabe -> Punkte, die sich Lernende selbst geben: abgehakt nach der
    # Musterlösung oder mit „Meine Antwort stimmt“
    self_points: dict[str, dict[str, Annotated[float, Field(ge=0, allow_inf_nan=False)]]]
    # Welche Zeilen der Punkteliste abgehakt sind, damit sie beim nächsten Öffnen wieder so dasteht
    checked: dict[str, dict[str, list[Annotated[int, Field(ge=0, lt=100)]]]] = {}


def attempts_lock(user_id: str):
    """Ein Vorgang nach dem anderen je Nutzer. Immer vor dem Lock des Profils nehmen."""
    return main._get_completion_lock(f"olympiad:{user_id}")


def _overtime(row: dict[str, Any]) -> timedelta:
    """Wie weit eine Klausur über der Zeit ist; negativ, solange sie läuft. Es zählt die Serveruhr."""
    started = datetime.fromisoformat(row["started_at"].replace("Z", "+00:00"))
    return datetime.now(timezone.utc) - started - EXAM_TIME


def _is_open_exam(row: dict[str, Any]) -> bool:
    return row.get("kind") == "exam" and not row.get("submitted_at")


def _attempt(row: dict[str, Any]) -> dict[str, Any]:
    left = {"secondsLeft": max(0, -int(_overtime(row).total_seconds()))} if _is_open_exam(row) else {}
    return {
        "id": row["$id"],
        "kind": row.get("kind"),
        "problemIds": main._parse_json(row.get("problem_ids")) or [],
        "startedAt": row.get("started_at"),
        "submittedAt": row.get("submitted_at"),
        "points": row.get("points"),
        "maxPoints": row.get("max_points"),
        **left,
    }


def _with_answers(row: dict[str, Any]) -> dict[str, Any]:
    return {
        **_attempt(row),
        "answers": main._parse_json(row.get("answers")) or {},
        "result": main._parse_json(row.get("result")),
    }


def _attempts_of(user_id: str):
    return _all(
        ATTEMPTS,
        ATTEMPTS_FAILED,
        [Query.equal("user_id", user_id), Query.order_desc("$createdAt")],
    )


async def _own_attempt(attempt_id: str, user_id: str) -> dict[str, Any]:
    row = await _call("get_document", ATTEMPTS, ATTEMPTS_FAILED, document_id=attempt_id)
    if row.get("user_id") != user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Das gibt es nicht (mehr)."
        )
    return row


async def _save_attempt(row: dict[str, Any], data: dict[str, Any]) -> dict[str, Any]:
    await _call("update_document", ATTEMPTS, ATTEMPT_FAILED, document_id=row["$id"], data=data)
    return {**row, **data}


async def _problems_of(row: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Die Aufgaben eines Versuchs, mit Lösung. Auch, wenn sie inzwischen zurückgezogen sind."""
    ids = _attempt(row)["problemIds"]
    if row.get("kind") == "exam":
        # Eine gelöschte Aufgabe darf nicht die ganze Klausur unabgebbar machen.
        rows = await _all(PROBLEMS, PROBLEMS_FAILED, [Query.equal("$id", ids)])
        found = {item["$id"]: _for_admin(item) for item in rows}
        return {problem_id: found[problem_id] for problem_id in ids if problem_id in found}
    return {
        problem_id: _for_admin(
            await _call("get_document", PROBLEMS, PROBLEMS_FAILED, document_id=problem_id)
        )
        for problem_id in ids
    }


def _without_solutions(problems: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    keys = ("id", *SUMMARY, "topics", "content")
    return [{key: problem[key] for key in keys} for problem in problems.values()]


@router.get("/attempts")
async def list_attempts(user: Learner):
    """Die eigenen Versuche, neueste zuerst, ohne Antworten."""
    return [_attempt(row) for row in await _attempts_of(user["$id"])]


@router.post("/attempts")
async def start_attempt(request: StartRequest, user: Learner):
    """Beginnt eine Aufgabe oder setzt den offenen Versuch fort."""
    user_id = user["$id"]
    await _published(request.problem_id)
    async with attempts_lock(user_id):
        for row in await _attempts_of(user_id):
            open_ = row.get("kind") == "practice" and not row.get("submitted_at")
            if open_ and _attempt(row)["problemIds"] == [request.problem_id]:
                return _with_answers(row)
        row = await _call(
            "create_document",
            ATTEMPTS,
            ATTEMPT_FAILED,
            document_id=ID.unique(),
            data={
                "user_id": user_id,
                "kind": "practice",
                "problem_ids": json.dumps([request.problem_id]),
                "answers": "{}",
                "started_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        return _with_answers(row)


def _pick_exam(problems: list[dict[str, Any]], attempts: list[dict[str, Any]]) -> list[str]:
    """Noch nie bearbeitete Aufgaben zuerst, dann die am längsten zurückliegenden."""
    last: dict[str, str] = {}
    for attempt in attempts:
        for problem_id in main._parse_json(attempt.get("problem_ids")) or []:
            last[problem_id] = max(last.get(problem_id, ""), attempt.get("started_at") or "")
    picked: list[str] = []
    for area, count in EXAM_MIX.items():
        fitting = [row for row in problems if row.get("area") == area]
        fitting.sort(key=lambda row: last.get(row["$id"], ""))
        if len(fitting) < count:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Für eine Probeklausur gibt es noch nicht genug Aufgaben.",
            )
        picked += [row["$id"] for row in fitting[:count]]
    return picked


async def _exam(row: dict[str, Any]) -> dict[str, Any]:
    return {**_with_answers(row), "problems": _without_solutions(await _problems_of(row))}


@router.post("/exams")
async def start_exam(user: Learner):
    """Beginnt eine Probeklausur oder setzt die laufende fort. Es läuft höchstens eine."""
    user_id = user["$id"]
    async with attempts_lock(user_id):
        attempts = await _attempts_of(user_id)
        for row in attempts:
            if _is_open_exam(row):
                return await _exam(row)
        published = await _all(
            PROBLEMS,
            PROBLEMS_FAILED,
            [Query.equal("status", "published"), Query.order_asc("order")],
        )
        row = await _call(
            "create_document",
            ATTEMPTS,
            ATTEMPT_FAILED,
            document_id=ID.unique(),
            data={
                "user_id": user_id,
                "kind": "exam",
                "problem_ids": json.dumps(_pick_exam(published, attempts)),
                "answers": "{}",
                "started_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        return await _exam(row)


@router.get("/exams/{attempt_id}")
async def get_exam(attempt_id: str, user: Learner):
    """Eine Klausur mit ihren Aufgaben, ohne Lösungen."""
    row = await _own_attempt(attempt_id, user["$id"])
    if row.get("kind") != "exam":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Das gibt es nicht (mehr)."
        )
    return await _exam(row)


@router.delete("/exams/{attempt_id}")
async def cancel_exam(attempt_id: str, user: Learner):
    """Bricht eine laufende Klausur ab. Abgegebene bleiben."""
    async with attempts_lock(user["$id"]):
        row = await _own_attempt(attempt_id, user["$id"])
        if not _is_open_exam(row):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Diese Klausur läuft nicht mehr."
            )
        await _call("delete_document", ATTEMPTS, ATTEMPT_FAILED, document_id=attempt_id)
        return {"id": attempt_id, "deleted": True}


@router.patch("/attempts/{attempt_id}")
async def save_answers(attempt_id: str, request: AnswersRequest, user: Learner):
    """Speichert Antworten zwischendurch."""
    async with attempts_lock(user["$id"]):
        row = await _own_attempt(attempt_id, user["$id"])
        if row.get("submitted_at"):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Diese Aufgabe ist schon abgegeben."
            )
        if _is_open_exam(row) and _overtime(row) > EXAM_GRACE:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Die Zeit für diese Klausur ist um."
            )
        known = set(_attempt(row)["problemIds"])
        stored = _with_answers(row)["answers"]
        # Je Teilaufgabe zusammenführen: Die App darf auch nur die geänderte schicken.
        merged = {
            problem_id: {**stored.get(problem_id, {}), **request.answers.get(problem_id, {})}
            for problem_id in {**stored, **request.answers}
        }
        answers = json.dumps(merged, ensure_ascii=False)
        if set(request.answers) - known or len(answers) > MAX_ANSWERS_CHARS:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Diese Antworten lassen sich nicht speichern.",
            )
        return _with_answers(await _save_attempt(row, {"answers": answers}))


def _graded(
    problems: dict[str, dict[str, Any]], answers: dict[str, Any]
) -> dict[str, dict[str, dict[str, Any]]]:
    """Automatische Punkte je Teilaufgabe. Selbst bewertete stehen auf 0, bis Lernende abhaken."""
    return {
        problem_id: {
            part["id"]: {"points": 0, "kind": "self", "state": "empty"}
            if part["type"] == "self"
            else grading.grade_part(
                part, problem["solution"][part["id"]], answers.get(problem_id, {}).get(part["id"])
            )
            for part in problem["content"]["parts"]
        }
        for problem_id, problem in problems.items()
    }


def _total(result: dict[str, dict[str, dict[str, Any]]]) -> float:
    return sum(part["points"] for parts in result.values() for part in parts.values())


def _earned(problems: dict[str, dict[str, Any]], result) -> list[str]:
    """Aufgaben mit mindestens der Hälfte der automatisch bewerteten Punkte."""
    earned = []
    for problem_id, problem in problems.items():
        possible = sum(part["points"] for part in problem["content"]["parts"] if part["type"] != "self")
        if possible and _total({problem_id: result[problem_id]}) >= possible / 2:
            earned.append(problem_id)
    return earned


async def _hand_in(
    row: dict[str, Any], problems: dict[str, dict[str, Any]], user: dict[str, Any]
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Bewertet, sperrt den Versuch und schreibt Streak und XP gut. XP gibt es je Aufgabe einmal."""
    now = datetime.now(timezone.utc)
    result = _graded(problems, _with_answers(row)["answers"])
    paid = {
        problem_id
        for other in await _attempts_of(user["$id"])
        for problem_id in main._parse_json(other.get("rewarded")) or []
    }
    fresh = [problem_id for problem_id in _earned(problems, result) if problem_id not in paid]
    data = {
        "submitted_at": now.isoformat(),
        "max_points": sum(problem["points"] for problem in problems.values()),
        "points": _total(result),
        "result": json.dumps(result),
        "rewarded": json.dumps(fresh),
    }
    row = await _save_attempt(row, data)

    def learned(profile: dict[str, Any]) -> dict[str, Any]:
        xp = int(profile.get("xp") or 0) + PROBLEM_XP * len(fresh)
        return {
            "xp": xp,
            "level": xp // 100 + 1,
            "streak": main._next_streak(profile, now.date()),
            "last_lesson_date": now.date().isoformat(),
        }

    # Erst der Versuch, dann das Profil: So zahlt ein neuer Anlauf nicht doppelt.
    # Klappt die Gutschrift nicht, ist der Versuch wieder offen, und Abgeben geht noch mal.
    try:
        profile = await main._change_profile(user, learned)
    except HTTPException:
        await _save_attempt(row, dict.fromkeys(data))
        raise
    return row, profile


@router.post("/attempts/{attempt_id}/submit")
async def submit_attempt(attempt_id: str, user: Learner):
    """Gibt ab: Die Antworten stehen fest, Punkte und Lösungen kommen zurück."""
    async with attempts_lock(user["$id"]):
        row = await _own_attempt(attempt_id, user["$id"])
        problems = await _problems_of(row)
        profile = None
        if not row.get("submitted_at"):
            row, profile = await _hand_in(row, problems, user)
        return {
            **_with_answers(row),
            "problems": _without_solutions(problems),
            "solutions": {id_: problem["solution"] for id_, problem in problems.items()},
            "xpEarned": PROBLEM_XP * len(main._parse_json(row.get("rewarded")) or []),
            # Nur beim ersten Mal, danach steht das Profil unverändert in der App.
            "profile": profile,
        }


@router.put("/attempts/{attempt_id}/result")
async def save_result(attempt_id: str, request: ResultRequest, user: Learner):
    """Speichert die selbst vergebenen Punkte. Automatische Punkte und XP ändern sich nicht."""
    async with attempts_lock(user["$id"]):
        row = await _own_attempt(attempt_id, user["$id"])
        if not row.get("submitted_at"):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Gib die Aufgabe zuerst ab."
            )
        problems = await _problems_of(row)
        # In der Klausur bewertet man Aufgabe für Aufgabe: Was hier fehlt, bleibt, wie es ist.
        stored = main._parse_json(row.get("result")) or {}
        graded = _graded(problems, _with_answers(row)["answers"])
        result = {**stored, **{id_: graded[id_] for id_ in request.self_points if id_ in graded}}
        limits = {
            (problem_id, part["id"]): part["points"]
            for problem_id, problem in problems.items()
            for part in problem["content"]["parts"]
        }
        for problem_id, parts in request.self_points.items():
            for part_id, points in parts.items():
                if points > limits.get((problem_id, part_id), -1):
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail="Diese Punkte passen nicht zur Aufgabe.",
                    )
                result[problem_id][part_id].update(points=points, kind="self")
                checked = request.checked.get(problem_id, {}).get(part_id)
                if checked:
                    result[problem_id][part_id]["checked"] = sorted(set(checked))
        row = await _save_attempt(row, {"result": json.dumps(result), "points": _total(result)})
        return _with_answers(row)
