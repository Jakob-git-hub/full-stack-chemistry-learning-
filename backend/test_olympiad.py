"""Tests für das Olympiade-Training (`olympiad.py`), mit einer kleinen Appwrite-Attrappe."""

import copy
import json
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
from appwrite.exception import AppwriteException

# Setzt die Umgebungsvariablen und lädt main.
from test_main import ADMIN_HEADERS, APPWRITE_ADMIN_HEADERS as LEARNER, client, main

import olympiad

PROFILES = main.APPWRITE_PROFILES_COLLECTION_ID
ME = "test-admin-user"

PROBLEM = {
    "title": "Ammoniaksynthese",
    "area": "physikalisch",
    "minutes": 20,
    "points": 9.5,
    "content": {
        "intro": "Stickstoff und Wasserstoff reagieren.",
        "parts": [
            {"id": "a", "type": "equation", "points": 2, "topic": "p-1", "prompt": "Gleichung?"},
            {"id": "b", "type": "number", "points": 3, "topic": "p-1", "prompt": "Wie viel?", "unit": "mol", "carry": "Weiter mit: 0,25 mol"},
            {
                "id": "c", "type": "choice", "points": 1.5, "topic": "p-2", "prompt": "Was stimmt?", "multiple": True,
                "options": [{"id": "1", "text": "x"}, {"id": "2", "text": "y"}],
            },
            {"id": "d", "type": "self", "points": 3, "topic": "p-2", "prompt": "Begründe."},
        ],
    },
    "solution": {
        "a": {"equation": "N2 + 3 H2 -> 2 NH3", "explanation": "Atome zählen."},
        "b": {"value": 0.25, "carried": 0.3, "explanation": "n = m / M"},
        "c": {"correct": ["1"], "explanation": "Nur x."},
        "d": {"checklist": [{"text": "x", "points": 1}, {"text": "y", "points": 2}], "explanation": "Le Chatelier"},
    },
}


class FakeDatabases:
    """Hält Zeilen im Speicher und versteht die Abfragen, die olympiad.py stellt."""

    def __init__(self):
        self.rows = {olympiad.PROBLEMS: {}, olympiad.ATTEMPTS: {}, PROFILES: {}}
        self.fail = None

    def _table(self, collection_id):
        if self.fail == collection_id:
            raise RuntimeError("secret detail")
        return self.rows[collection_id]

    def list_documents(self, database_id, collection_id, queries):
        rows = list(self._table(collection_id).values())
        limit = 25
        for query in map(json.loads, queries):
            method, values = query["method"], query.get("values")
            if method == "equal":
                rows = [row for row in rows if row.get(query["attribute"]) in values]
            elif method == "cursorAfter":
                rows = rows[[row["$id"] for row in rows].index(values[0]) + 1:]
            elif method == "limit":
                limit = values[0]
        return {"documents": copy.deepcopy(rows[:limit])}

    def get_document(self, database_id, collection_id, document_id):
        if document_id not in self._table(collection_id):
            raise AppwriteException("not found", 404, "document_not_found")
        return dict(self.rows[collection_id][document_id])

    def create_document(self, database_id, collection_id, document_id, data, permissions=None):
        assert not permissions or collection_id == PROFILES
        table = self._table(collection_id)
        row = {"$id": f"{collection_id}-{len(table)}", **data}
        table[row["$id"]] = row
        return dict(row)

    def update_document(self, database_id, collection_id, document_id, data):
        self._table(collection_id)[document_id].update(data)
        return dict(self.rows[collection_id][document_id])

    def delete_document(self, database_id, collection_id, document_id):
        self.get_document(database_id, collection_id, document_id)
        del self.rows[collection_id][document_id]


@pytest.fixture(autouse=True)
def session():
    main._rate_limit_state.clear()
    with patch("main.Account.get", return_value={"$id": ME}):
        yield


@pytest.fixture
def db():
    fake = FakeDatabases()
    fake.rows[PROFILES]["p"] = {"$id": "p", "user_id": ME, "xp": 95, "streak": 0, "last_lesson_date": None}
    with patch("main.get_databases", return_value=fake):
        yield fake


@pytest.fixture
def problem(db):
    """Eine veröffentlichte Aufgabe."""
    row = {"$id": "g1", **olympiad.read_problem(PROBLEM), "status": "published"}
    db.rows[olympiad.PROBLEMS]["g1"] = row
    return row


def _import(data):
    return client.post("/olympiad/admin/problems", json={"json_text": json.dumps(data)}, headers=ADMIN_HEADERS)


def _changed(*path, value=None, drop=False):
    data = copy.deepcopy(PROBLEM)
    place = data
    for step in path[:-1]:
        place = place[step]
    if drop:
        del place[path[-1]]
    else:
        place[path[-1]] = value
    return data


# ---------------------------------------------------------------------------
# Redaktion
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/olympiad/admin/problems"),
        ("post", "/olympiad/admin/problems"),
        ("post", "/olympiad/admin/problems/x/publish"),
        ("delete", "/olympiad/admin/problems/x"),
    ],
)
def test_admin_endpoints_need_admin(db, monkeypatch, method, path):
    body = {"json": {"json_text": "{}"}} if path.endswith("problems") and method == "post" else {}
    assert client.request(method, path, **body).status_code == 401
    monkeypatch.setattr(main, "APPWRITE_ADMIN_USER_IDS", set())
    assert client.request(method, path, headers=LEARNER, **body).status_code == 403


def test_import_publish_delete(db):
    created = _import(PROBLEM)
    assert created.status_code == 201
    draft = created.json()
    assert draft["status"] == "draft"
    assert draft["points"] == 9.5
    assert draft["topics"] == ["p-1", "p-2"]
    assert draft["solution"]["b"]["tolerance"] == 0.02
    assert client.get("/olympiad/problems", headers=LEARNER).json() == []
    assert client.get(f"/olympiad/problems/{draft['id']}", headers=LEARNER).status_code == 404
    assert client.post("/olympiad/attempts", json={"problem_id": draft["id"]}, headers=LEARNER).status_code == 404

    assert client.post(f"/olympiad/admin/problems/{draft['id']}/publish", headers=ADMIN_HEADERS).status_code == 200
    assert [entry["title"] for entry in client.get("/olympiad/problems", headers=LEARNER).json()] == ["Ammoniaksynthese"]
    listed = client.get("/olympiad/admin/problems", headers=ADMIN_HEADERS).json()
    assert listed[0]["status"] == "published" and listed[0]["solution"]["c"]["correct"] == ["1"]

    assert client.delete(f"/olympiad/admin/problems/{draft['id']}", headers=ADMIN_HEADERS).status_code == 200
    assert client.delete(f"/olympiad/admin/problems/{draft['id']}", headers=ADMIN_HEADERS).status_code == 404


def test_draft_must_solve_itself(db, problem):
    broken = _changed("solution", "a", "equation", value="N2 + 3 H2")
    problem.update(olympiad.read_problem(broken), status="draft")
    response = client.post("/olympiad/admin/problems/g1/publish", headers=ADMIN_HEADERS)
    assert response.status_code == 422
    assert "Teilaufgabe a: Die eigene Lösung erreicht nur 0 von 2 Punkten" in response.json()["detail"]


def test_broken_draft_is_not_published(db, problem):
    problem.update(status="draft", solution="{}")
    response = client.post("/olympiad/admin/problems/g1/publish", headers=ADMIN_HEADERS)
    assert response.status_code == 422
    assert problem["status"] == "draft"


@pytest.mark.parametrize(
    ("data", "message"),
    [
        (_changed("solution", "b", drop=True), "Teilaufgabe b, Lösung: fehlt"),
        (_changed("solution", "b", "value", drop=True), "Teilaufgabe b, Lösung, value: fehlt"),
        (_changed("solution", "a", "explanation", drop=True), "Teilaufgabe a, Lösung, explanation: fehlt"),
        (_changed("solution", "z", value={}), "Lösung z: Diese Teilaufgabe gibt es nicht"),
        (_changed("points", value=20), "points: Die Teilaufgaben ergeben 9.5, nicht 20"),
        (_changed("content", "parts", 1, "type", value="essay"), "Teilaufgabe b: unbekannter Typ"),
        (_changed("content", "parts", 1, "type", drop=True), "Teilaufgabe b: type fehlt"),
        (_changed("content", "parts", 1, "id", value="a"), "Teilaufgabe a gibt es doppelt"),
        (_changed("content", "parts", 1, "topic", drop=True), "Teilaufgabe b, topic: fehlt"),
        (_changed("content", "parts", 1, value="b"), "Teilaufgabe 2"),
        # Eine Lösung im sichtbaren Teil wäre verraten.
        (_changed("content", "parts", 1, "value", value=0.25), "Teilaufgabe b, value: dieses Feld gibt es nicht"),
        (_changed("content", "parts", 2, "options", 1, "id", value="1"), "Zwei Antworten haben dieselbe id"),
        (_changed("content", "parts", 2, "options", 1, "text", drop=True), "Teilaufgabe c, options, Eintrag 2, text: fehlt"),
        (_changed("content", "parts", 2, "multiple", value=False) | {"solution": PROBLEM["solution"] | {"c": {"correct": ["1", "2"], "explanation": "x"}}}, "genau eine richtige Antwort"),
        (_changed("solution", "c", "correct", value=["9"]), "Teilaufgabe c, Lösung: Antwort 9 gibt es nicht"),
        (_changed("solution", "d", "checklist", 0, "points", value=2), "Die Liste ergibt 4 statt 3 Punkte"),
        (_changed("solution", "d", "checklist", 0, "text", drop=True), "Teilaufgabe d, Lösung, checklist, Eintrag 1, text: fehlt"),
        (_changed("area", value="bio"), "area: ungültiger Wert"),
        (_changed("content", value=None), "content: falscher Typ"),
    ],
)
def test_import_names_the_error(db, data, message):
    response = _import(data)
    assert response.status_code == 422
    assert message in response.json()["detail"]
    assert db.rows[olympiad.PROBLEMS] == {}


def test_import_needs_json(db):
    response = client.post("/olympiad/admin/problems", json={"json_text": "hallo"}, headers=ADMIN_HEADERS)
    assert response.status_code == 422
    assert "der Aufgabe" in response.json()["detail"]


# ---------------------------------------------------------------------------
# Üben
# ---------------------------------------------------------------------------
def _start():
    return client.post("/olympiad/attempts", json={"problem_id": "g1"}, headers=LEARNER)


def _submit(attempt_id):
    return client.post(f"/olympiad/attempts/{attempt_id}/submit", headers=LEARNER)


def _save(attempt_id, answers):
    return client.patch(f"/olympiad/attempts/{attempt_id}", json={"answers": answers}, headers=LEARNER)


RIGHT = {"a": {"text": "N2 + 3 H2 -> 2 NH3"}, "b": {"text": "0,25"}, "c": {"selected": ["1"]}}


def _result(attempt_id, problem_id="g1", **parts):
    body = {"self_points": {problem_id: parts}}
    return client.put(f"/olympiad/attempts/{attempt_id}/result", json=body, headers=LEARNER)


def _hand_in(**answers):
    attempt_id = _start().json()["id"]
    _save(attempt_id, {"g1": answers})
    return _submit(attempt_id).json()


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("get", "/olympiad/problems", None),
        ("get", "/olympiad/problems/g1", None),
        ("get", "/olympiad/attempts", None),
        ("post", "/olympiad/attempts", {"problem_id": "g1"}),
        ("patch", "/olympiad/attempts/x", {"answers": {}}),
        ("post", "/olympiad/attempts/x/submit", None),
        ("put", "/olympiad/attempts/x/result", {"self_points": {}}),
        ("post", "/olympiad/exams", None),
        ("get", "/olympiad/exams/x", None),
        ("delete", "/olympiad/exams/x", None),
    ],
)
def test_learners_need_a_session(db, method, path, body):
    assert client.request(method, path, json=body).status_code == 401


def test_solutions_come_only_with_the_submission(db, problem):
    before = [
        client.get("/olympiad/problems", headers=LEARNER),
        client.get("/olympiad/problems/g1", headers=LEARNER),
        _start(),
        client.get("/olympiad/attempts", headers=LEARNER),
    ]
    attempt_id = before[2].json()["id"]
    before.append(_save(attempt_id, {"g1": {"b": {"text": "0,25"}}}))
    for response in before:
        assert response.status_code == 200
        assert not any(word in response.text for word in ("solution", "Le Chatelier", "2 NH3", "carried"))
    assert len(before[1].json()["content"]["parts"]) == 4

    first = _submit(attempt_id)
    assert first.status_code == 200
    assert first.json()["solutions"]["g1"]["b"]["value"] == 0.25
    assert first.json()["answers"] == {"g1": {"b": {"text": "0,25"}}}
    assert first.json()["maxPoints"] == 9.5
    assert _submit(attempt_id).json() == {**first.json(), "profile": None}


def test_open_attempt_is_continued(db, problem):
    first = _start().json()["id"]
    _save(first, {"g1": {"a": {"text": "x"}}})
    again = _start().json()
    assert again["id"] == first and again["answers"] == {"g1": {"a": {"text": "x"}}}
    _submit(first)
    assert _start().json()["id"] != first


def test_saving_one_part_keeps_the_others(db, problem):
    attempt_id = _start().json()["id"]
    _save(attempt_id, {"g1": {"a": {"text": "x"}, "b": {"text": "1"}}})
    saved = _save(attempt_id, {"g1": {"b": {"text": "2"}}}).json()
    assert saved["answers"] == {"g1": {"a": {"text": "x"}, "b": {"text": "2"}}}


@pytest.mark.parametrize("broken", [PROFILES, olympiad.ATTEMPTS])
def test_xp_is_paid_exactly_once_after_an_error(db, problem, broken):
    attempt_id = _start().json()["id"]
    _save(attempt_id, {"g1": RIGHT})
    update = db.update_document

    def failing(database_id, collection_id, document_id, data):
        if collection_id == broken:
            db.update_document = update
            raise RuntimeError("down")
        return update(database_id, collection_id, document_id, data)

    db.update_document = failing
    assert _submit(attempt_id).status_code == 502
    assert db.rows[PROFILES]["p"]["xp"] == 95
    # Der Versuch ist noch offen, die Antworten sind noch da.
    assert _start().json()["answers"] == {"g1": RIGHT}
    assert _submit(attempt_id).json()["xpEarned"] == 50
    assert _submit(attempt_id).status_code == 200
    assert db.rows[PROFILES]["p"]["xp"] == 145


def test_answers_are_final_after_submitting(db, problem):
    attempt_id = _start().json()["id"]
    assert _result(attempt_id, a=2).status_code == 409
    _submit(attempt_id)
    assert _save(attempt_id, {"g1": {}}).status_code == 409


def test_answers_must_fit_the_attempt(db, problem):
    attempt_id = _start().json()["id"]
    assert _save(attempt_id, {"andere": {}}).status_code == 422
    assert _save(attempt_id, {"g1": {"a": {"text": "x" * olympiad.MAX_ANSWERS_CHARS}}}).status_code == 422


def test_foreign_attempts_look_missing(db, problem):
    attempt_id = _start().json()["id"]
    with patch("main.Account.get", return_value={"$id": "jemand"}):
        assert client.get("/olympiad/attempts", headers=LEARNER).json() == []
        assert _save(attempt_id, {}).status_code == 404
        assert _submit(attempt_id).status_code == 404
        assert _result(attempt_id).status_code == 404


def test_submitting_counts_for_the_streak(db, problem):
    _submit(_start().json()["id"])
    today = datetime.now(timezone.utc).date().isoformat()
    profile = db.rows[PROFILES]["p"]
    assert (profile["streak"], profile["last_lesson_date"], profile["xp"]) == (1, today, 95)


def test_the_server_scores_the_answers(db, problem):
    done = _hand_in(a={"text": "N2 + H2 -> NH3"}, b={"text": "0,3"}, d={"text": "Notiz"})
    states = {id_: (part["points"], part["kind"], part["state"]) for id_, part in done["result"]["g1"].items()}
    assert states == {
        "a": (1, "auto", "half"),
        "b": (3, "auto", "right"),
        "c": (0, "auto", "empty"),
        "d": (0, "self", "empty"),
    }
    assert (done["points"], done["maxPoints"]) == (4, 9.5)


def test_half_the_automatic_points_pay_once(db, problem):
    # Automatisch gibt es 6,5 Punkte.
    assert _hand_in(b={"text": "0,25"})["xpEarned"] == 0
    second = _hand_in(a=RIGHT["a"], c=RIGHT["c"])
    assert (second["points"], second["xpEarned"]) == (3.5, 50)
    assert (second["profile"]["xp"], second["profile"]["level"]) == (145, 2)
    assert _hand_in(**RIGHT)["xpEarned"] == 0
    assert db.rows[PROFILES]["p"]["xp"] == 145


def test_own_points_count_but_never_pay_xp(db, problem):
    done = _hand_in(a=RIGHT["a"])
    saved = _result(done["id"], b=3, c=1.5, d=3).json()
    assert saved["points"] == 9.5
    assert saved["result"]["g1"]["a"]["kind"] == "auto"
    assert saved["result"]["g1"]["b"] == {"points": 3, "kind": "self", "state": "empty"}
    # Zurückgenommen: Es gilt wieder die automatische Bewertung.
    assert _result(done["id"], d=1).json()["points"] == 3
    assert db.rows[PROFILES]["p"]["xp"] == 95


def test_checked_lines_are_remembered(db, problem):
    attempt_id = _hand_in()["id"]
    body = {"self_points": {"g1": {"d": 2}}, "checked": {"g1": {"d": [1, 1], "z": [0]}}}
    url = f"/olympiad/attempts/{attempt_id}/result"
    assert client.put(url, json=body, headers=LEARNER).status_code == 200
    result = _submit(attempt_id).json()["result"]["g1"]
    assert result["d"] == {"points": 2, "kind": "self", "state": "empty", "checked": [1]}
    assert "z" not in result
    body["checked"] = {"g1": {"d": [-1]}}
    assert client.put(url, json=body, headers=LEARNER).status_code == 422


@pytest.mark.parametrize("parts", [{"a": 2.5}, {"z": 1}, {"a": -1}, {"problem_id": "andere", "a": 1}])
def test_own_points_must_fit_the_problem(db, problem, parts):
    done = _hand_in()
    assert _result(done["id"], **parts).status_code == 422
    assert db.rows[olympiad.ATTEMPTS][done["id"]]["points"] == 0


# ---------------------------------------------------------------------------
# Probeklausur
# ---------------------------------------------------------------------------
@pytest.fixture
def collection(db):
    """Genau eine Klausur, dazu eine dritte organische Aufgabe."""
    areas = [area for area, count in olympiad.EXAM_MIX.items() for _ in range(count)] + ["organik"]
    for i, area in enumerate(areas):
        data = {**PROBLEM, "area": area, "order": i}
        db.rows[olympiad.PROBLEMS][f"k{i}"] = {"$id": f"k{i}", **olympiad.read_problem(data), "status": "published"}
    return areas


def _exam():
    return client.post("/olympiad/exams", headers=LEARNER)


def _age(db, attempt_id, **age):
    then = datetime.now(timezone.utc) - timedelta(**age)
    db.rows[olympiad.ATTEMPTS][attempt_id]["started_at"] = then.isoformat()


def test_exam_needs_the_whole_mix(db, collection):
    db.rows[olympiad.PROBLEMS]["k0"]["status"] = "draft"
    assert _exam().status_code == 409
    assert db.rows[olympiad.ATTEMPTS] == {}


def test_exam_starts_once_and_hides_solutions(db, collection):
    response = _exam()
    exam = response.json()
    assert response.status_code == 200
    assert [problem["area"] for problem in exam["problems"]] == collection[:8]
    assert 10790 <= exam["secondsLeft"] <= 10800
    assert "solution" not in response.text and "Atome zählen" not in response.text
    assert _exam().json()["id"] == exam["id"]
    assert client.get(f"/olympiad/exams/{exam['id']}", headers=LEARNER).json()["problems"] == exam["problems"]


def test_exam_prefers_what_was_not_solved_yet(db, collection):
    practice = client.post("/olympiad/attempts", json={"problem_id": "k5"}, headers=LEARNER).json()
    assert client.get(f"/olympiad/exams/{practice['id']}", headers=LEARNER).status_code == 404
    first = _exam().json()
    assert "k5" not in first["problemIds"] and {"k6", "k8"} <= set(first["problemIds"])
    _submit(first["id"])
    assert "k5" in _exam().json()["problemIds"]


def test_exam_answers_count_until_shortly_after_the_end(db, collection):
    exam = _exam().json()
    answers = {"k0": {"b": {"text": "0,25"}}}
    _age(db, exam["id"], minutes=181)
    saved = _save(exam["id"], answers)
    assert saved.status_code == 200 and saved.json()["secondsLeft"] == 0
    _age(db, exam["id"], minutes=183)
    late = _save(exam["id"], {"k1": {"b": {"text": "0,25"}}})
    assert late.status_code == 409 and "Zeit" in late.json()["detail"]
    # Abgeben geht immer: Es zählt, was gespeichert ist.
    done = _submit(exam["id"]).json()
    assert (done["points"], done["maxPoints"]) == (3, 76)
    assert "secondsLeft" not in done and len(done["problems"]) == 8


def test_exam_pays_each_problem(db, collection):
    exam = _exam().json()
    right = {"a": {"text": "N2 + 3 H2 -> 2 NH3"}, "b": {"text": "0,25"}}
    _save(exam["id"], {"k0": right, "k1": right})
    assert _submit(exam["id"]).json()["xpEarned"] == 100


def test_exam_survives_a_deleted_problem(db, collection):
    exam = _exam().json()
    del db.rows[olympiad.PROBLEMS]["k0"]
    done = _submit(exam["id"]).json()
    assert done["maxPoints"] == 66.5 and "k0" not in done["result"]


def test_exam_problems_are_rated_one_by_one(db, collection):
    exam = _exam().json()
    _submit(exam["id"])
    _result(exam["id"], "k0", d=2)
    both = _result(exam["id"], "k1", d=1).json()
    assert (both["points"], both["result"]["k0"]["d"]["points"]) == (3, 2)
    assert _result(exam["id"], "k0").json()["points"] == 1


def test_only_a_running_exam_can_be_cancelled(db, collection):
    exam = _exam().json()
    url = f"/olympiad/exams/{exam['id']}"
    with patch("main.Account.get", return_value={"$id": "jemand"}):
        assert client.delete(url, headers=LEARNER).status_code == 404
    assert client.delete(url, headers=LEARNER).status_code == 200
    assert db.rows[olympiad.ATTEMPTS] == {}
    exam = _exam().json()
    _submit(exam["id"])
    assert client.delete(f"/olympiad/exams/{exam['id']}", headers=LEARNER).status_code == 409


def test_more_than_a_page_of_attempts(db, problem):
    for i in range(250):
        db.rows[olympiad.ATTEMPTS][f"v{i}"] = {"$id": f"v{i}", "user_id": ME, "kind": "practice", "problem_ids": '["g1"]', "submitted_at": "x"}
    db.rows[olympiad.ATTEMPTS]["v249"]["rewarded"] = '["g1"]'
    db.rows[olympiad.ATTEMPTS]["fremd"] = {"$id": "fremd", "user_id": "jemand"}
    assert len(client.get("/olympiad/attempts", headers=LEARNER).json()) == 250
    assert _hand_in(**RIGHT)["xpEarned"] == 0
    assert client.post("/profile/reset", headers=LEARNER).status_code == 200
    assert list(db.rows[olympiad.ATTEMPTS]) == ["fremd"]
    assert db.rows[PROFILES]["p"]["xp"] == 0


def test_errors_stay_private(db, problem):
    db.fail = olympiad.PROBLEMS
    response = client.get("/olympiad/problems", headers=LEARNER)
    assert response.status_code == 502
    assert "secret" not in response.text


def test_without_appwrite(db, monkeypatch):
    monkeypatch.setattr(main, "APPWRITE_API_KEY", "")
    assert client.get("/olympiad/problems", headers=LEARNER).status_code == 503
