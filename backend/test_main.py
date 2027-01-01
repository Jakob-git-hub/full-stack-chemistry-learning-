"""
ChemVibe Backend Tests

Comprehensive test suite for ``backend/main.py`` covering:

* API endpoints: ``/``, ``/health``, ``/generate-agent-lesson``,
  ``/lessons``, ``/lessons/drafts``, ``/lessons/{id}``,
  ``/lessons/{id}/publish``, ``/api/scraped-data``
* Workflow unit functions (all with mocked externals):
  ``plan_scraping``, ``fetch_with_zyte``, ``structure_lesson``,
  ``save_lesson_to_appwrite``
* Pydantic model validation
* Environment configuration (missing API keys)
* Edge cases: empty / whitespace / long / special-character topics,
  concurrent lesson generation, partial Zyte success

All external calls (LangChain LLM, Zyte via httpx, Appwrite SDK) are
mocked — no real network requests are made.
"""

import asyncio
from datetime import datetime, timedelta, timezone
import json
import os
import socket
import time
from concurrent.futures import ThreadPoolExecutor
from langchain_core.messages import HumanMessage, SystemMessage
from unittest.mock import ANY, AsyncMock, MagicMock, call, patch

import httpx
import pytest
from appwrite.exception import AppwriteException
from appwrite.query import Query as AppwriteQuery
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from starlette import status

# ---------------------------------------------------------------------------
# Environment variables must be set before importing `main` so that
# ``load_dotenv()`` (which never overrides existing variables) picks up
# the test values below. No real API keys are ever used.
# ---------------------------------------------------------------------------
os.environ.setdefault("APPWRITE_ENDPOINT", "https://cloud.appwrite.io/v1")
os.environ.setdefault("APPWRITE_PROJECT_ID", "test-project")
os.environ.setdefault("APPWRITE_API_KEY", "test-key")
os.environ.setdefault("APPWRITE_DATABASE_ID", "chemvibe")
os.environ.setdefault("APPWRITE_COLLECTION_ID", "lessons")
os.environ.setdefault("ADMIN_USER_IDS", "test-admin-user")
os.environ.setdefault("ZYTE_API_KEY", "test-zyte-key")
os.environ.setdefault("LLM_API_KEY", "test-llm-key")
os.environ.setdefault("LLM_MODEL", "gpt-4o-mini")
os.environ.setdefault("ADMIN_API_KEY", "test-admin-key")
os.environ.setdefault("SPIDER_API_KEY", "test-spider-key")

# Headers for protected endpoints (ADMIN_API_KEY / SPIDER_API_KEY are set above).
ADMIN_HEADERS = {"X-Admin-API-Key": "test-admin-key"}
APPWRITE_ADMIN_HEADERS = {"X-Appwrite-JWT": "test-appwrite-jwt"}
SPIDER_HEADERS = {"X-Spider-API-Key": "test-spider-key"}

import main  # noqa: E402
from main import (  # noqa: E402
    APPWRITE_API_KEY,
    APPWRITE_PROJECT_ID,
    Challenge,
    GenerateLessonRequest,
    LLM_API_KEY,
    LessonResponse,
    LessonStructure,
    MAX_INGEST_ITEMS,
    ScrapedDataRequest,
    Section,
    ZYTE_API_KEY,
    app,
    fetch_with_zyte,
    format_validation_errors,
    get_databases,
    get_llm,
    parse_lesson_json,
    plan_scraping,
    save_lesson_to_appwrite,
    structure_lesson,
    validate_challenge,
    validate_lesson,
)

client = TestClient(app)


class _GenerationResult:
    """Duck-typed stand-in for a synchronous 201 response."""

    def __init__(self, status_code, payload):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload


def run_generation(url="/generate-agent-lesson", headers=None, **kwargs):
    """POST to a generation endpoint and resolve the async job.

    The endpoints return 202 + job_id; the heavy lifting runs as a background
    task (which Starlette's TestClient awaits before returning), so the job
    is already finished by the time we poll it.
    """
    resp = client.post(url, headers=headers, **kwargs)
    if resp.status_code != status.HTTP_202_ACCEPTED:
        return resp
    job_id = resp.json()["job_id"]
    job = client.get(
        f"/generate-jobs/{job_id}",
        headers=headers or APPWRITE_ADMIN_HEADERS,
    ).json()
    if job["status"] == "done":
        return _GenerationResult(status.HTTP_201_CREATED, job["lesson"])
    return _GenerationResult(
        job.get("status_code", 500),
        {"detail": job.get("error", "Fehler bei der Lektions-Generierung")},
    )


@pytest.fixture(autouse=True)
def _isolate_generation_jobs(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "GENERATION_JOBS_DIR", tmp_path / "generation-jobs")
    main._rate_limit_state.clear()
    yield
    main._rate_limit_state.clear()



# ---------------------------------------------------------------------------
# Test fixtures / helpers
# ---------------------------------------------------------------------------
def _json_response(status_code=200, json_data=None, text=""):
    """Build a MagicMock behaving like an ``httpx.Response``."""
    response = MagicMock()
    response.status_code = status_code
    response.json.return_value = json_data if json_data is not None else {}
    response.text = text
    return response


LESSON_JSON = {
    "title": "Nukleophile Substitution (SN2)",
    "category": "Reaktionsmechanismen",
    "theory": "Bei einer SN2-Reaktion greift das Nukleophil das Substrat von der Rueckseite an.",
    "challenge": {
        "type": "molecule_builder",
        "question": "Baue das Produkt der SN2-Reaktion von Chlormethan mit Hydroxid-Ion.",
        "difficulty": "medium",
        "target_smiles": "CO",
        "target_atoms": [
            {"type": "carbon", "x": 200, "y": 200},
            {"type": "oxygen", "x": 280, "y": 200},
        ],
        "target_bonds": 1,
        "preplaced_atoms": [],
        "palette_atoms": [
            {"type": "carbon", "symbol": "C", "name": "Kohlenstoff"},
            {"type": "oxygen", "symbol": "O", "name": "Sauerstoff"},
            {"type": "hydrogen", "symbol": "H", "name": "Wasserstoff"},
        ],
    },
}

LESSON_JSON_STR = json.dumps(LESSON_JSON)
URLS_JSON_STR = json.dumps(["https://en.wikipedia.org/wiki/Test", "https://example.com"])


def test_validate_challenge_rejects_unknown_atom_type():
    challenge = Challenge(
        question="Build a molecule",
        difficulty="easy",
        target_atoms=[{"type": "uranium", "x": 100, "y": 100}],
        target_bonds=0,
        palette_atoms=[
            {"type": "carbon", "symbol": "C", "name": "Carbon"},
        ],
    )
    with pytest.raises(ValueError, match="Unsupported atom types"):
        validate_challenge(challenge)


def test_validate_challenge_accepts_supported_molecule():
    challenge = Challenge(
        question="Build methane",
        difficulty="easy",
        target_smiles="C",
        target_atoms=[
            {"type": "carbon", "x": 200, "y": 200},
            {"type": "hydrogen", "x": 200, "y": 100},
        ],
        target_bonds=1,
        palette_atoms=[
            {"type": "carbon", "symbol": "C", "name": "Carbon"},
            {"type": "hydrogen", "symbol": "H", "name": "Hydrogen"},
        ],
    )
    validate_challenge(challenge)


def test_validate_challenge_accepts_tutorial_steps():
    challenge = Challenge(
        type="tutorial",
        question="Learn the reaction steps",
        difficulty="easy",
        steps=[
            {"title": "Observe", "content": "Identify the reactants."},
            {"title": "Apply", "content": "Predict the product."},
        ],
    )
    validate_challenge(challenge)


def test_validate_challenge_rejects_quiz_with_unknown_correct_option():
    challenge = Challenge(
        type="quiz",
        question="Which is water?",
        difficulty="easy",
        options=[{"id": "a", "text": "H2O"}, {"id": "b", "text": "CO2"}],
        correct_option_id="c",
        explanation="Water is H2O.",
    )
    with pytest.raises(ValueError, match="correct option"):
        validate_challenge(challenge)


def test_validate_challenge_accepts_reaction_arrow():
    challenge = Challenge(
        type="reaction_arrow",
        question="Vervollständige die Veresterung.",
        difficulty="easy",
        reaction_smiles="CC(=O)O.CCO>>CC(=O)OCC.O",
        components=[
            {"role": "reactant", "smiles": "CC(=O)O", "label": "Essigsäure"},
            {"role": "product", "smiles": "CC(=O)OCC", "label": "Ethylacetat"},
        ],
    )
    validate_challenge(challenge)


def test_validate_challenge_rejects_reaction_arrow_missing_component_role():
    challenge = Challenge(
        type="reaction_arrow",
        question="Vervollständige die Veresterung.",
        difficulty="easy",
        reaction_smiles="CC(=O)O.CCO>>CC(=O)OCC.O",
        components=[{"role": "reactant", "smiles": "CC(=O)O", "label": "Essigsäure"}],
    )
    with pytest.raises(ValueError, match="reactant and product"):
        validate_challenge(challenge)


def test_validate_challenge_accepts_mechanism_step():
    challenge = Challenge(
        type="mechanism_step",
        question="Zeige den SN2-Mechanismus.",
        difficulty="hard",
        canvas_smiles="C[Cl]",
        nucleophile_smiles="[OH-]",
        steps=[
            {"title": "Nukleofilangriff", "content": "Das Hydroxid greift das Carbonyl-Kohlenstoff an."},
        ],
        target_product_smiles="CO",
        show_lone_pairs=True,
    )
    validate_challenge(challenge)


def test_validate_challenge_rejects_mechanism_step_missing_steps():
    challenge = Challenge(
        type="mechanism_step",
        question="Zeige den Mechanismus.",
        difficulty="hard",
        canvas_smiles="C[Cl]",
        nucleophile_smiles="[OH-]",
    )
    with pytest.raises(ValueError, match="at least one mechanism step"):
        validate_challenge(challenge)


def test_validate_challenge_accepts_multiple_choice():
    challenge = Challenge(
        type="multiple_choice",
        question="Was ist das Hauptprodukt?",
        difficulty="easy",
        options=[
            {"id": "A", "text": "1-Brompropan"},
            {"id": "B", "text": "2-Brompropan"},
        ],
        correct="B",
        explanation="Markownikow-Regel.",
    )
    validate_challenge(challenge)


def test_validate_challenge_rejects_multiple_choice_unknown_correct():
    challenge = Challenge(
        type="multiple_choice",
        question="Was ist das Hauptprodukt?",
        difficulty="easy",
        options=[{"id": "A", "text": "1-Brompropan"}, {"id": "B", "text": "2-Brompropan"}],
        correct="Z",
        explanation="Markownikow-Regel.",
    )
    with pytest.raises(ValueError, match="correct option"):
        validate_challenge(challenge)


def test_validate_challenge_accepts_drag_drop_groups():
    challenge = Challenge(
        type="drag_drop_groups",
        question="Ordne die Gruppen zu.",
        difficulty="medium",
        groups=[
            {"id": "alcohol", "name": "Alkohol (-OH)", "smarts": "[OX2H]"},
            {"id": "aldehyde", "name": "Aldehyd (-CHO)", "smarts": "[CX3H1](=O)[#6]"},
        ],
        compounds=[
            {"id": "c1", "name": "Ethanol", "smiles": "CCO"},
            {"id": "c2", "name": "Acetaldehyd", "smiles": "CC=O"},
        ],
        matches={"c1": "alcohol", "c2": "aldehyde"},
    )
    validate_challenge(challenge)


def test_validate_challenge_accepts_spectroscopy_match():
    challenge = Challenge(
        type="spectroscopy_match",
        question="Welche Struktur passt zum NMR?",
        difficulty="hard",
        spectrum_type="hnmr",
        peaks=[
            {"shift": 1.2, "multiplicity": "t", "integration": 3},
            {"shift": 3.7, "multiplicity": "s", "integration": 3},
        ],
        options=[
            {"id": "A", "text": "Ethylmethylether"},
            {"id": "B", "text": "Methylpropanoat"},
        ],
        correct="B",
    )
    validate_challenge(challenge)


def test_validate_challenge_rejects_spectroscopy_match_bad_spectrum_type():
    challenge = Challenge(
        type="spectroscopy_match",
        question="Welche Struktur passt?",
        difficulty="hard",
        spectrum_type="uv-vis",
        peaks=[{"shift": 1.2, "multiplicity": "t", "integration": 3}],
        options=[{"id": "A", "text": "X"}],
        correct="A",
    )
    with pytest.raises(ValueError, match="valid spectrum_type"):
        validate_challenge(challenge)


def test_validate_challenge_accepts_retrosynthesis():
    challenge = Challenge(
        type="retrosynthesis",
        question="Plane die Retrosynthese.",
        difficulty="hard",
        target_smiles="CC(C)C(=O)O",
        allowed_reactions=["friedel_crafts_acylation", "grignard"],
        max_steps=4,
        starting_materials=["benzene", "propanoic_acid"],
    )
    validate_challenge(challenge)


def test_validate_challenge_rejects_retrosynthesis_missing_target():
    challenge = Challenge(
        type="retrosynthesis",
        question="Plane die Retrosynthese.",
        difficulty="hard",
        allowed_reactions=["grignard"],
    )
    with pytest.raises(ValueError, match="target_smiles"):
        validate_challenge(challenge)


@pytest.fixture
def mock_llm():
    """Factory returning a mock ChatOpenAI whose chain ``ainvoke`` returns canned content.

    Usage::

        llm = mock_llm("content")                 # every invoke() returns content
        llm = mock_llm(["content1", "content2"])  # invoke() returns items in order
    """

    def factory(contents):
        llm = MagicMock()
        chain = MagicMock()
        if isinstance(contents, (list, tuple)):
            responses = list(contents)
            chain.invoke.side_effect = responses
            chain.ainvoke = AsyncMock(side_effect=responses.copy())
        else:
            chain.invoke.return_value = contents
            chain.ainvoke = AsyncMock(return_value=contents)
        # ``llm | StrOutputParser()`` returns ``chain``
        llm.__or__.return_value = chain
        return llm

    return factory


@pytest.fixture
def zyte_mock():
    """Factory patching ``main.httpx.AsyncClient`` with canned POST responses.

    Usage::

        patcher, _ = zyte_mock([_json_response(200, {...})])
        with patcher:
            ...

    Each entry may be a MagicMock response (returned in order) or an exception
    instance raised by the mocked ``post()``.
    """

    def factory(responses):
        mock_client = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__.return_value = mock_client
        mock_cm.__aexit__.return_value = False
        mock_client.post = AsyncMock(side_effect=responses)
        return patch("main.httpx.AsyncClient", return_value=mock_cm), mock_client

    return factory


@pytest.fixture
def appwrite_db():
    """Patch ``main.get_databases`` with a mock Databases instance for the test."""
    db = MagicMock()
    with patch("main.get_databases", return_value=db):
        yield db


@pytest.fixture(autouse=True)
def mock_appwrite_session(monkeypatch):
    """Treat the test JWT as an authenticated allowlisted Appwrite user."""
    monkeypatch.setattr(main, "APPWRITE_ADMIN_USER_IDS", {"test-admin-user"})
    with patch("main.Account.get", return_value={"$id": "test-admin-user"}):
        yield


# ---------------------------------------------------------------------------
# 1. API endpoint integration tests
# ---------------------------------------------------------------------------
def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["service"] == "ChemVibe Backend"
    assert data["version"] == "2.1.0"
    assert isinstance(data["endpoints"], list)
    assert "/generate-agent-lesson" in str(data["endpoints"])


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == {"status": "healthy", "service": "chemvibe-backend"}


def test_generate_agent_lesson_happy_path(mock_llm, zyte_mock, appwrite_db):
    """Full workflow with every external call mocked."""
    llm = mock_llm([URLS_JSON_STR, LESSON_JSON_STR])
    appwrite_db.create_document.return_value = {"$id": "lesson-abc-123"}
    zyte_patcher, _ = zyte_mock([_json_response(200, {"extract": "mocked zyte data"})])

    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = run_generation(
            "/generate-agent-lesson",
            json={"topic": "Nukleophile Substitution", "difficulty": "medium"},
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()
    assert data["id"] == "lesson-abc-123"
    assert data["title"] == LESSON_JSON["title"]
    assert data["category"] == LESSON_JSON["category"]
    assert data["lesson_type"] == "molecule_builder"
    assert data["status"] == "draft"
    assert "created_at" in data

    appwrite_db.create_document.assert_called_once()
    create_kwargs = appwrite_db.create_document.call_args.kwargs
    assert create_kwargs["database_id"] == "chemvibe"
    assert create_kwargs["collection_id"] == "lessons"
    assert create_kwargs["data"]["status"] == "draft"
    assert create_kwargs["data"]["topic"] == "Nukleophile Substitution"


def test_generate_agent_lesson_difficulty_default(mock_llm, zyte_mock, appwrite_db):
    """Missing difficulty defaults to 'medium' and the endpoint still succeeds."""
    llm = mock_llm([URLS_JSON_STR, LESSON_JSON_STR])
    appwrite_db.create_document.return_value = {"$id": "lesson-default"}
    zyte_patcher, _ = zyte_mock([_json_response(200, {})])

    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = run_generation(
            "/generate-agent-lesson",
            json={"topic": "Säure-Base-Reaktion"},
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["lesson_type"] == "molecule_builder"
    assert response.json()["status"] == "draft"


def test_generate_agent_lesson_forwards_selected_type(appwrite_db):
    tutorial_lesson = LessonStructure(
        title="Säure-Base-Titration",
        category="Analytische Chemie",
        theory="Eine Titration bestimmt die Konzentration einer Lösung.",
        challenge=Challenge(
            type="tutorial",
            question="Führe die Schritte einer Titration gedanklich durch.",
            difficulty="easy",
            steps=[
                {"title": "Vorbereiten", "content": "Fülle die Bürette."},
                {"title": "Titrieren", "content": "Gib Maßlösung tropfenweise hinzu."},
            ],
        ),
    )
    structure_mock = AsyncMock(return_value=tutorial_lesson)
    appwrite_db.create_document.return_value = {"$id": "tutorial-lesson"}

    with patch("main.plan_scraping", new=AsyncMock(return_value=[])), patch(
        "main.fetch_with_zyte",
        new=AsyncMock(return_value=[{"status": "success", "data": {}}]),
    ), patch("main.structure_lesson", new=structure_mock):
        response = run_generation(
            "/generate-agent-lesson",
            json={
                "topic": "Säure-Base-Titration",
                "difficulty": "easy",
                "lesson_type": "tutorial",
            },
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["lesson_type"] == "tutorial"
    structure_mock.assert_awaited_once_with(
        "Säure-Base-Titration",
        [{"status": "success", "data": {}}],
        "easy",
        "tutorial",
        "single",
        None,
    )
    saved = appwrite_db.create_document.call_args.kwargs["data"]["challenge"]
    assert json.loads(saved)["type"] == "tutorial"


def test_generate_agent_lesson_missing_topic_field():
    """Topic is required -> 422 validation error."""
    response = run_generation(
        "/generate-agent-lesson", json={}, headers=APPWRITE_ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


def test_generate_agent_lesson_empty_topic():
    response = run_generation(
        "/generate-agent-lesson", json={"topic": ""}, headers=APPWRITE_ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_generate_agent_lesson_whitespace_only_topic():
    """Whitespace-only topic is rejected after ``.strip()``."""
    response = run_generation(
        "/generate-agent-lesson", json={"topic": "   \t  "}, headers=APPWRITE_ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_generate_agent_llm_failure_returns_502(appwrite_db):
    """LangChain LLM failure during planning -> 502 Bad Gateway."""
    llm = MagicMock()
    chain = MagicMock()
    chain.ainvoke = AsyncMock(side_effect=Exception("LLM connection refused"))
    llm.__or__.return_value = chain
    with patch("main.get_llm", return_value=llm):
        response = run_generation(
            "/generate-agent-lesson", json={"topic": "Foo"}, headers=APPWRITE_ADMIN_HEADERS
        )
    assert response.status_code == status.HTTP_502_BAD_GATEWAY


def test_generate_agent_zyte_missing_key_returns_500(monkeypatch, appwrite_db):
    """Missing ZYTE_API_KEY -> fetch_with_zyte raises 500 -> endpoint 500."""
    monkeypatch.setattr(main, "ZYTE_API_KEY", "")
    # Build LLM mock inline (fixtures cannot be called directly)
    llm = MagicMock()
    chain = MagicMock()
    chain.invoke.return_value = URLS_JSON_STR
    chain.ainvoke = AsyncMock(return_value=URLS_JSON_STR)
    llm.__or__.return_value = chain
    with patch("main.get_llm", return_value=llm):
        response = run_generation(
            "/generate-agent-lesson", json={"topic": "Foo"}, headers=APPWRITE_ADMIN_HEADERS
        )
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


def test_generate_agent_appwrite_failure_returns_500(mock_llm, zyte_mock, appwrite_db):
    """Appwrite create_document failure -> 500."""
    llm = mock_llm([URLS_JSON_STR, LESSON_JSON_STR])
    appwrite_db.create_document.side_effect = Exception("Appwrite is down")
    zyte_patcher, _ = zyte_mock([_json_response(200, {})])

    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = run_generation(
            "/generate-agent-lesson", json={"topic": "Foo"}, headers=APPWRITE_ADMIN_HEADERS
        )
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


def test_list_lessons_success(appwrite_db):
    appwrite_db.list_documents.return_value = {
        "documents": [
            {
                "$id": "lesson-1",
                "title": "T1",
                "category": "Cat",
                "status": "draft",
                "$createdAt": "2024-01-01T00:00:00Z",
            },
            {
                "$id": "lesson-2",
                "title": "T2",
                "category": "Cat",
                "challenge": '{"type":"tutorial"}',
                "status": "published",
                "$createdAt": "2024-01-02T00:00:00Z",
            },
        ]
    }

    response = client.get("/lessons", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert len(data) == 2
    assert data[0]["id"] == "lesson-1"
    assert data[0]["status"] == "draft"
    assert data[1]["id"] == "lesson-2"
    assert data[1]["lesson_type"] == "tutorial"

    appwrite_db.list_documents.assert_called_once_with(
        database_id="chemvibe",
        collection_id="lessons",
        queries=['{"method":"limit","values":[500]}'],
    )


def test_list_lessons_with_status_filter(appwrite_db):
    appwrite_db.list_documents.return_value = {"documents": []}

    response = client.get("/lessons?status_filter=draft", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == []

    kwargs = appwrite_db.list_documents.call_args.kwargs
    # AppwriteQuery.equal() returns a JSON string; compare by value
    assert kwargs["queries"] == [
        '{"method":"limit","values":[500]}',
        '{"method":"equal","attribute":"status","values":["draft"]}',
    ]


def test_list_lessons_appwrite_not_configured(monkeypatch):
    monkeypatch.setattr(main, "APPWRITE_PROJECT_ID", "")
    response = client.get("/lessons", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


def test_list_lessons_appwrite_error(appwrite_db):
    appwrite_db.list_documents.side_effect = Exception("Appwrite is down")
    response = client.get("/lessons", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


def test_list_drafts_uses_draft_filter(appwrite_db):
    appwrite_db.list_documents.return_value = {"documents": []}

    response = client.get("/lessons/drafts", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK

    kwargs = appwrite_db.list_documents.call_args.kwargs
    assert kwargs["queries"] == [
        '{"method":"limit","values":[500]}',
        '{"method":"equal","attribute":"status","values":["draft"]}',
    ]


def test_get_lesson_success(appwrite_db):
    doc = {
        "$id": "lesson-1",
        "title": "T",
        "category": "C",
        "status": "draft",
        "theory": "...",
        "challenge": {},
        "topic": "x",
        "$createdAt": "2024-01-01T00:00:00Z",
    }
    appwrite_db.get_document.return_value = doc

    response = client.get("/lessons/lesson-1", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["$id"] == "lesson-1"

    appwrite_db.get_document.assert_called_once_with(
        database_id="chemvibe",
        collection_id="lessons",
        document_id="lesson-1",
    )


def test_get_lesson_not_found(appwrite_db):
    """Echt fehlendes Appwrite-Dokument (code 404 / document_not_found) → 404."""
    appwrite_db.get_document.side_effect = AppwriteException(
        "document_not_found", 404, "document_not_found"
    )
    response = client.get("/lessons/does-not-exist", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_get_lesson_unexpected_error_returns_502(appwrite_db):
    """Unerwarteter Appwrite-Fehler (z.B. Verbindungsfehler) → 502, nicht 404."""
    appwrite_db.get_document.side_effect = Exception("Verbindungsfehler")
    response = client.get("/lessons/does-not-exist", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_502_BAD_GATEWAY


def test_get_lesson_appwrite_not_configured(monkeypatch):
    monkeypatch.setattr(main, "APPWRITE_API_KEY", "")
    response = client.get("/lessons/lesson-1", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


def test_publish_lesson_success(appwrite_db):
    appwrite_db.get_document.return_value = LESSON_JSON
    appwrite_db.update_document.return_value = {"$id": "lesson-1", "status": "published"}

    response = client.post("/lessons/lesson-1/publish", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["id"] == "lesson-1"
    assert data["status"] == "published"
    assert data["message"] == "Lektion veröffentlicht"

    appwrite_db.update_document.assert_called_once()
    kwargs = appwrite_db.update_document.call_args.kwargs
    assert kwargs["database_id"] == "chemvibe"
    assert kwargs["collection_id"] == "lessons"
    assert kwargs["document_id"] == "lesson-1"
    assert kwargs["data"]["status"] == "published"
    assert set(kwargs["data"]) == {"status"}


def test_publish_lesson_not_found(appwrite_db):
    """Echt fehlendes Dokument beim Veröffentlichen → 404."""
    appwrite_db.get_document.return_value = LESSON_JSON
    appwrite_db.update_document.side_effect = AppwriteException(
        "document_not_found", 404, "document_not_found"
    )
    response = client.post(
        "/lessons/does-not-exist/publish", headers=ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_publish_lesson_unexpected_error_returns_502(appwrite_db):
    """Unerwarteter Fehler beim Veröffentlichen → 502, nicht 404."""
    appwrite_db.get_document.return_value = LESSON_JSON
    appwrite_db.update_document.side_effect = Exception("Verbindungsfehler")
    response = client.post(
        "/lessons/does-not-exist/publish", headers=ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_502_BAD_GATEWAY


def test_publish_lesson_appwrite_not_configured(monkeypatch):
    monkeypatch.setattr(main, "APPWRITE_PROJECT_ID", "")
    response = client.post("/lessons/lesson-1/publish", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


def test_ingest_scraped_data_endpoint():
    """POST /api/scraped-data accepts spider items and creates a lesson draft."""
    lesson = LessonStructure(
        title="Nukleophile Substitution",
        category="Reaktionsmechanismen",
        theory="Bei einer SN2-Reaktion greift das Nukleophil von der Rueckseite an.",
        challenge=Challenge(
            type="molecule_builder",
            question="Baue das Produkt der SN2-Reaktion.",
            difficulty="medium",
            target_smiles="CO",
            target_atoms=[{"type": "carbon", "x": 200, "y": 200}],
            target_bonds=1,
            preplaced_atoms=[],
            palette_atoms=[{"type": "carbon", "symbol": "C", "name": "Kohlenstoff"}],
        ),
    )

    with patch(
        "main.structure_lesson", new=AsyncMock(return_value=lesson)
    ), patch("main.save_lesson_to_appwrite", return_value="lesson-scraped-123"):
        response = client.post(
            "/api/scraped-data",
            json={
                "spider": "chemistry",
                "items": [
                    {
                        "title": "Nukleophile Substitution",
                        "url": "https://example.com",
                        "text": "Bei einer SN2-Reaktion ...",
                        "topic": "SN2-Reaktion",
                        "category": "Reaktionsmechanismen",
                        "source": "example.com",
                    }
                ],
                "scraped_at": "2026-10-28T19:32:25Z",
            },
            headers=SPIDER_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()
    assert data["status"] == "ok"
    assert data["spider"] == "chemistry"
    assert data["items_received"] == 1
    assert data["lesson_id"] == "lesson-scraped-123"
    assert data["lesson_status"] == "draft"
    assert data["title"] == "Nukleophile Substitution"
    assert data["category"] == "Reaktionsmechanismen"


async def test_ingest_scraped_data_endpoint_empty_items():
    """POST /api/scraped-data with no items returns 400."""
    response = client.post(
        "/api/scraped-data",
        json={"spider": "chemistry", "items": []},
        headers=SPIDER_HEADERS,
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST


# ---------------------------------------------------------------------------
# 2. Workflow unit tests (mocked external calls)
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_plan_scraping_valid_json_returns_urls(mock_llm):
    llm = mock_llm(URLS_JSON_STR)
    with patch("main.get_llm", return_value=llm):
        urls = await plan_scraping("Nukleophile Substitution")
    assert urls == ["https://en.wikipedia.org/wiki/Test", "https://example.com"]


@pytest.mark.asyncio
async def test_plan_scraping_invalid_json_falls_back_to_regex(mock_llm):
    llm = mock_llm("Nutze https://en.wikipedia.org/wiki/Foo oder https://example.com/bar")
    with patch("main.get_llm", return_value=llm):
        urls = await plan_scraping("Foo")
    assert "https://en.wikipedia.org/wiki/Foo" in urls
    assert "https://example.com/bar" in urls


@pytest.mark.asyncio
async def test_plan_scraping_empty_list(mock_llm):
    llm = mock_llm("[]")
    with patch("main.get_llm", return_value=llm):
        urls = await plan_scraping("Foo")
    assert urls == []


@pytest.mark.asyncio
async def test_plan_scraping_no_urls_uses_wikipedia_fallback(mock_llm):
    llm = mock_llm("Keine passenden URLs gefunden.")
    with patch("main.get_llm", return_value=llm):
        urls = await plan_scraping("Nukleophile Substitution")
    assert urls == ["https://en.wikipedia.org/wiki/Nukleophile_Substitution"]


@pytest.mark.asyncio
async def test_plan_scraping_llm_failure_raises_502():
    llm = MagicMock()
    llm.__or__.return_value.ainvoke = AsyncMock(
        side_effect=Exception("LLM connection refused")
    )
    with patch("main.get_llm", return_value=llm):
        with pytest.raises(HTTPException) as exc:
            await plan_scraping("Foo")
    assert exc.value.status_code == status.HTTP_502_BAD_GATEWAY


@pytest.mark.asyncio
async def test_fetch_with_zyte_success_200(zyte_mock, public_dns):
    response = _json_response(200, {"extract": "Hydroxid greift an"}, "ok")
    patcher, _ = zyte_mock([response])
    with patcher:
        results = await fetch_with_zyte(["https://example.com"])

    assert len(results) == 1
    assert results[0]["url"] == "https://example.com"
    assert results[0]["status"] == "success"
    assert results[0]["data"] == {"extract": "Hydroxid greift an"}


@pytest.mark.asyncio
async def test_fetch_with_zyte_http_error_status(zyte_mock, public_dns):
    response = _json_response(502, text="Bad Gateway")
    patcher, _ = zyte_mock([response])
    with patcher:
        results = await fetch_with_zyte(["https://example.com"])

    assert results[0]["status"] == "error"
    assert "502" in results[0]["error"]


@pytest.mark.asyncio
async def test_fetch_with_zyte_network_exception(zyte_mock, public_dns):
    patcher, _ = zyte_mock([Exception("network unreachable")])
    with patcher:
        results = await fetch_with_zyte(["https://example.com"])

    assert results[0]["status"] == "error"
    assert "network unreachable" in results[0]["error"]


@pytest.mark.asyncio
async def test_fetch_with_zyte_partial_success(zyte_mock, public_dns):
    """Some URLs succeed, others fail — both are recorded, no exception."""
    r1 = _json_response(200, {"extract": "ok"})
    r2 = _json_response(500, text="fail")
    patcher, _ = zyte_mock([r1, r2])
    with patcher:
        results = await fetch_with_zyte(["https://example.com", "https://example.org"])

    assert results[0]["status"] == "success"
    assert results[0]["url"] == "https://example.com"
    assert results[1]["status"] == "error"
    assert results[1]["url"] == "https://example.org"


# ---------------------------------------------------------------------------
# SSRF guard: ``is_allowed_url`` (backend/main.py)
# ---------------------------------------------------------------------------

_PUBLIC_ADDR_INFO = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0))]


@pytest.fixture
def public_dns(monkeypatch):
    """Mock ``socket.getaddrinfo`` so every hostname resolves to a public IP.

    Makes ``is_allowed_url`` deterministic and independent of real DNS.
    Tests that need a different resolution override ``main.socket.getaddrinfo``
    again (the last ``setattr`` wins within the test).
    """

    def fake_getaddrinfo(host, port):
        return _PUBLIC_ADDR_INFO

    monkeypatch.setattr(main.socket, "getaddrinfo", fake_getaddrinfo)
    return fake_getaddrinfo


@pytest.mark.parametrize(
    "url",
    [
        "http://10.0.0.1/",
        "http://127.0.0.1/",
        "http://169.254.169.254/",  # cloud metadata
        "http://172.16.0.1/",
        "http://192.168.1.1/",
        "http://0.0.0.0/",
        "http://224.0.0.1/",  # multicast
        "http://240.0.0.1/",
        "http://198.51.100.23/",  # documentation range (TEST-NET-2)
    ],
)
async def test_is_allowed_url_blocks_private_ip_literals(url):
    assert await main.is_allowed_url(url) is False


@pytest.mark.parametrize(
    "url",
    [
        "http://9.9.9.9/",
        "https://1.1.1.1/path",
        "http://example.com/",
    ],
)
async def test_is_allowed_url_allows_public_targets(public_dns, url):
    assert await main.is_allowed_url(url) is True


async def test_is_allowed_url_blocks_non_http_schemes():
    assert await main.is_allowed_url("ftp://9.9.9.9/") is False
    assert await main.is_allowed_url("file:///etc/passwd") is False
    assert await main.is_allowed_url("ws://9.9.9.9/") is False


async def test_is_allowed_url_blocks_private_hostname(monkeypatch):
    monkeypatch.setattr(
        main.socket,
        "getaddrinfo",
        lambda host, port: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.1", 0))],
    )
    assert await main.is_allowed_url("http://example.com/") is False


async def test_is_allowed_url_rejects_unresolvable_hostname(monkeypatch):
    """Hostnames that fail to resolve are rejected instead of allowed through."""

    def boom(host, port):
        raise socket.gaierror("Temporary failure in name resolution")

    monkeypatch.setattr(main.socket, "getaddrinfo", boom)
    assert await main.is_allowed_url("http://unresolvable.example.invalid/") is False


async def test_is_allowed_url_reflects_rebound_dns(monkeypatch):
    """Re-invoking the guard sees the current resolution (DNS rebinding / TOCTOU)."""
    answers = iter(
        [
            _PUBLIC_ADDR_INFO,
            _PUBLIC_ADDR_INFO,
            [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.1", 0))],
        ]
    )
    monkeypatch.setattr(
        main.socket, "getaddrinfo", lambda host, port: next(answers)
    )
    assert await main.is_allowed_url("http://example.com/") is True
    assert await main.is_allowed_url("http://example.com/") is False


@pytest.mark.asyncio
async def test_fetch_with_zyte_blocks_private_resolving_url(zyte_mock, monkeypatch):
    """A hostname resolving to a private IP is blocked before any request is made."""
    monkeypatch.setattr(
        main.socket,
        "getaddrinfo",
        lambda host, port: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.1", 0))],
    )
    patcher, mock_client = zyte_mock([_json_response(200, {"extract": "x"})])
    with patcher:
        results = await fetch_with_zyte(["http://internal.example.local/"])

    assert len(results) == 1
    assert results[0]["status"] == "error"
    assert "nicht erlaubt" in results[0]["error"]
    mock_client.post.assert_not_called()


@pytest.mark.asyncio
async def test_structure_lesson_valid_json(mock_llm):
    llm = mock_llm(LESSON_JSON_STR)
    raw_data = [
        {"url": "https://example.com", "status": "success", "data": {"text": "content"}}
    ]
    with patch("main.get_llm", return_value=llm):
        lesson = await structure_lesson("Nukleophile Substitution", raw_data, "medium")

    assert isinstance(lesson, LessonStructure)
    assert lesson.title == LESSON_JSON["title"]
    assert lesson.category == LESSON_JSON["category"]
    assert lesson.challenge.question == LESSON_JSON["challenge"]["question"]
    assert lesson.challenge.target_smiles == "CO"


@pytest.mark.asyncio
async def test_structure_lesson_generates_requested_tutorial_format(mock_llm):
    tutorial_json = {
        "title": "SN2 Schritt für Schritt",
        "category": "Reaktionsmechanismen",
        "theory": "Bei SN2 greift ein Nukleophil von der Rückseite an.",
        "challenge": {
            "type": "tutorial",
            "question": "Gehe den Mechanismus Schritt für Schritt durch.",
            "difficulty": "medium",
            "steps": [
                {"title": "Nukleophil", "content": "Identifiziere das Elektronenpaar."},
                {"title": "Rückseitenangriff", "content": "Greife das elektrophile Zentrum an."},
            ],
        },
    }
    llm = mock_llm(json.dumps(tutorial_json))

    with patch("main.get_llm", return_value=llm):
        lesson = await structure_lesson("SN2", [], "medium", "tutorial")

    assert lesson.challenge.type == "tutorial"
    assert len(lesson.challenge.steps) == 2
    prompt_messages = llm.__or__.return_value.ainvoke.call_args.args[0]
    assert "Angeforderter Aufgabentyp: tutorial" in prompt_messages[0].content
    assert 'Aufgabentyp: "tutorial" — Geführte Schritt-für-Schritt-Erklärung' in prompt_messages[0].content


@pytest.mark.asyncio
async def test_structure_lesson_rejects_mismatched_activity_type(mock_llm):
    llm = mock_llm(LESSON_JSON_STR)
    with patch("main.get_llm", return_value=llm):
        with pytest.raises(HTTPException) as exc:
            await structure_lesson("SN2", [], "medium", "tutorial")

    assert exc.value.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    assert exc.value.detail == "LLM-generierte Lektion ist inhaltlich nicht valide"


@pytest.mark.asyncio
async def test_structure_lesson_invalid_json_raises_500(mock_llm):
    llm = mock_llm("Dies ist kein gueltiges JSON")
    with patch("main.get_llm", return_value=llm):
        with pytest.raises(HTTPException) as exc:
            await structure_lesson("Foo", [], "medium")
    assert exc.value.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


@pytest.mark.asyncio
async def test_structure_lesson_missing_fields_raises_validation_error(mock_llm):
    llm = mock_llm(json.dumps({"title": "Only title"}))
    with patch("main.get_llm", return_value=llm):
        with pytest.raises(HTTPException) as exc:
            await structure_lesson("Foo", [], "medium")
    assert exc.value.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


@pytest.mark.asyncio
async def test_structure_lesson_llm_failure_raises_502():
    llm = MagicMock()
    llm.__or__.side_effect = Exception("LLM down")
    with patch("main.get_llm", return_value=llm):
        with pytest.raises(HTTPException) as exc:
            await structure_lesson("Foo", [], "medium")
    assert exc.value.status_code == status.HTTP_502_BAD_GATEWAY


def test_save_lesson_to_appwrite_returns_document_id(appwrite_db):
    appwrite_db.create_document.return_value = {"$id": "lesson-42"}
    lesson = LessonStructure(**LESSON_JSON)

    doc_id = save_lesson_to_appwrite(lesson, "Nukleophile Substitution")

    assert doc_id == "lesson-42"
    kwargs = appwrite_db.create_document.call_args.kwargs
    assert kwargs["database_id"] == "chemvibe"
    assert kwargs["collection_id"] == "lessons"
    assert "document_id" in kwargs
    assert kwargs["data"]["title"] == "Nukleophile Substitution (SN2)"
    assert kwargs["data"]["status"] == "draft"
    assert kwargs["data"]["topic"] == "Nukleophile Substitution"
    assert "created_at" not in kwargs["data"]


def test_save_lesson_to_appwrite_failure_raises_500(appwrite_db):
    appwrite_db.create_document.side_effect = Exception("Appwrite is down")
    lesson = LessonStructure(**LESSON_JSON)
    with pytest.raises(HTTPException) as exc:
        save_lesson_to_appwrite(lesson, "topic")
    assert exc.value.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


# ---------------------------------------------------------------------------
# 3. Pydantic model validation
# ---------------------------------------------------------------------------
def test_generate_lesson_request_topic_is_required():
    with pytest.raises(ValidationError):
        GenerateLessonRequest()


def test_generate_lesson_request_difficulty_defaults_to_medium():
    req = GenerateLessonRequest(topic="Säure-Base-Reaktion")
    assert req.difficulty == "medium"


def test_generate_lesson_request_accepted_difficulty_values():
    for difficulty in ("easy", "medium", "hard"):
        req = GenerateLessonRequest(topic="Foo", difficulty=difficulty)
        assert req.difficulty == difficulty


def test_lesson_response_required_fields():
    base = {
        "id": "1",
        "title": "T",
        "category": "C",
        "lesson_type": "molecule_builder",
        "status": "draft",
        "created_at": "2024-01-01T00:00:00Z",
    }
    LessonResponse(**base)  # all present -> OK
    for field in ("id", "title", "category", "lesson_type", "status", "created_at"):
        data = dict(base)
        del data[field]
        with pytest.raises(ValidationError):
            LessonResponse(**data)


def test_challenge_required_and_optional_fields():
    challenge = Challenge(
        question="Baue Methanol.",
        difficulty="medium",
        palette_atoms=[{"type": "carbon", "symbol": "C", "name": "Kohlenstoff"}],
    )
    assert challenge.type == "molecule_builder"
    assert challenge.target_smiles is None
    assert challenge.target_atoms is None
    assert challenge.target_bonds is None

    with pytest.raises(ValidationError):
        Challenge()


def test_lesson_structure_required_fields():
    lesson = LessonStructure(**LESSON_JSON)
    assert lesson.title == LESSON_JSON["title"]
    assert lesson.challenge.question == LESSON_JSON["challenge"]["question"]

    # challenge ist jetzt optional (kombinierte Lektionen nutzen sections)
    incomplete = {k: v for k, v in LESSON_JSON.items() if k != "challenge"}
    lesson2 = LessonStructure(**incomplete)
    assert lesson2.challenge is None

    # validate_lesson schlägt aber fehl, wenn weder challenge noch sections vorhanden sind
    with pytest.raises(ValueError):
        validate_lesson(lesson2)


def test_scraped_data_request_model():
    req = ScrapedDataRequest(
        spider="chemistry",
        items=[{"title": "Test", "url": "https://example.com"}],
    )
    assert req.spider == "chemistry"
    assert len(req.items) == 1
    assert req.scraped_at is None


# ---------------------------------------------------------------------------
# 4. Environment configuration
# ---------------------------------------------------------------------------
async def test_missing_llm_api_key_get_llm_raises_500(monkeypatch):
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    with pytest.raises(HTTPException) as exc:
        get_llm()
    assert exc.value.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


@pytest.mark.asyncio
async def test_missing_zyte_api_key_fetch_with_zyte_raises_500(monkeypatch):
    monkeypatch.setattr(main, "ZYTE_API_KEY", "")
    with pytest.raises(HTTPException) as exc:
        await fetch_with_zyte(["https://example.com"])
    assert exc.value.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


def test_missing_appwrite_credentials_endpoints_raise_500(monkeypatch):
    monkeypatch.setattr(main, "APPWRITE_PROJECT_ID", "")
    assert client.get("/lessons", headers=ADMIN_HEADERS).status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
    assert client.get("/lessons/1", headers=ADMIN_HEADERS).status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
    assert client.post("/lessons/1/publish", headers=ADMIN_HEADERS).status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


# ---------------------------------------------------------------------------
# 5. Edge cases
# ---------------------------------------------------------------------------
def test_very_long_topic(mock_llm, zyte_mock, appwrite_db):
    """A very long topic is accepted and processed."""
    llm = mock_llm([URLS_JSON_STR, LESSON_JSON_STR])
    appwrite_db.create_document.return_value = {"$id": "lesson-long"}
    zyte_patcher, _ = zyte_mock([_json_response(200, {})])

    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = run_generation(
            "/generate-agent-lesson",
            json={"topic": "A" * 5000},
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED


def test_special_characters_in_topic(mock_llm, zyte_mock, appwrite_db):
    """Special / unicode characters in the topic are accepted."""
    llm = mock_llm([URLS_JSON_STR, LESSON_JSON_STR])
    appwrite_db.create_document.return_value = {"$id": "lesson-special"}
    zyte_patcher, _ = zyte_mock([_json_response(200, {})])

    topic = "C++ (Organische Chemie) & Co.: ÄÖÜ ß €"
    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = run_generation(
            "/generate-agent-lesson",
            json={"topic": topic},
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED


def test_concurrent_lesson_generation(mock_llm, zyte_mock, appwrite_db):
    """Multiple concurrent lesson-generation requests all succeed.

    Uses ``return_value`` (not ``side_effect``) on the LLM mock so every
    concurrent call gets the same canned response without exhausting a list.
    """
    llm = mock_llm(LESSON_JSON_STR)
    appwrite_db.create_document.return_value = {"$id": "lesson-concurrent"}
    # return_value so post() returns the same response for every call
    zyte_patcher, mock_client = zyte_mock([_json_response(200, {})])
    # Every post() call must return a success response so that at least one
    # scrape succeeds per request (otherwise the new "all scrapes failed"
    # guard returns 502).
    mock_client.post.side_effect = None
    mock_client.post.return_value = _json_response(200, {})

    with patch("main.get_llm", return_value=llm), zyte_patcher:

        def call(index):
            return run_generation(
                "/generate-agent-lesson",
                json={"topic": f"Topic {index}"},
                headers=APPWRITE_ADMIN_HEADERS,
            )

        with ThreadPoolExecutor(max_workers=5) as pool:
            responses = list(pool.map(call, range(5)))

    for response in responses:
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["status"] == "draft"


# ---------------------------------------------------------------------------
# Security tests
# ---------------------------------------------------------------------------


def test_generate_lesson_requires_appwrite_session():
    """POST /generate-agent-lesson returns 401 when the Appwrite JWT is missing."""
    response = run_generation(
        "/generate-agent-lesson", json={"topic": "Foo"}
    )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_generate_lesson_rejects_non_admin_appwrite_user():
    """A valid session is forbidden when its account ID is not allowlisted."""
    with patch("main.Account.get", return_value={"$id": "regular-user"}):
        response = run_generation(
            "/generate-agent-lesson",
            json={"topic": "Foo"},
            headers=APPWRITE_ADMIN_HEADERS,
        )
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_generate_lesson_rejects_invalid_appwrite_session():
    """Invalid or expired Appwrite JWTs are rejected."""
    with patch("main.Account.get", side_effect=AppwriteException("invalid jwt")):
        response = run_generation(
            "/generate-agent-lesson",
            json={"topic": "Foo"},
            headers=APPWRITE_ADMIN_HEADERS,
        )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_generate_lesson_requires_admin_user_configuration(monkeypatch):
    """Ohne Liste und ohne Admin-Label gibt es 403 (nicht 503)."""
    monkeypatch.setattr(main, "APPWRITE_ADMIN_USER_IDS", set())
    with patch("main.Account.get", return_value={"$id": "regular-user"}):
        response = run_generation(
            "/generate-agent-lesson",
            json={"topic": "Foo"},
            headers=APPWRITE_ADMIN_HEADERS,
        )
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_admin_access_endpoint_confirms_admin_user():
    response = client.get("/admin/access", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == {"authorized": True}


def test_admin_access_authorizes_admin_label(monkeypatch):
    """Das Label "admin" genügt, auch ohne Eintrag in ADMIN_USER_IDS."""
    monkeypatch.setattr(main, "APPWRITE_ADMIN_USER_IDS", set())
    with patch(
        "main.Account.get", return_value={"$id": "label-admin", "labels": ["admin"]}
    ):
        response = client.get("/admin/access", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == {"authorized": True}


@pytest.mark.parametrize("labels", [None, [], ["editor"], ["administrator"]])
def test_admin_access_rejects_other_labels(monkeypatch, labels):
    monkeypatch.setattr(main, "APPWRITE_ADMIN_USER_IDS", set())
    with patch(
        "main.Account.get", return_value={"$id": "regular-user", "labels": labels}
    ):
        response = client.get("/admin/access", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_admin_access_ignores_profile_data(monkeypatch):
    """Adminrechte kommen nie aus dem Profil."""
    monkeypatch.setattr(main, "APPWRITE_ADMIN_USER_IDS", set())
    with patch("main.Account.get", return_value={"$id": "regular-user", "labels": []}):
        with patch("main.Databases") as mock_databases:
            mock_databases.return_value.list_documents.return_value = {
                "documents": [
                    {"$id": "prof-1", "user_id": "regular-user", "is_admin": True}
                ]
            }
            response = client.get("/admin/access", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_list_lessons_requires_admin_api_key():
    """GET /lessons returns 401 when ADMIN_API_KEY header missing."""
    response = client.get("/lessons")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_list_drafts_requires_admin_api_key():
    """GET /lessons/drafts returns 401 when ADMIN_API_KEY header missing."""
    response = client.get("/lessons/drafts")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_get_lesson_requires_admin_api_key():
    """GET /lessons/{id} returns 401 when ADMIN_API_KEY header missing."""
    response = client.get("/lessons/lesson-1")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_publish_requires_admin_api_key():
    """POST /lessons/{id}/publish returns 401 when ADMIN_API_KEY header missing."""
    response = client.post("/lessons/lesson-1/publish")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_scraped_data_requires_spider_api_key():
    """POST /api/scraped-data returns 401 when SPIDER_API_KEY header missing."""
    response = client.post(
        "/api/scraped-data",
        json={"spider": "chemistry", "items": []},
    )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_scraped_data_rejects_wrong_spider_api_key():
    """POST /api/scraped-data returns 401 when SPIDER_API_KEY header is wrong."""
    response = client.post(
        "/api/scraped-data",
        json={"spider": "chemistry", "items": []},
        headers={"X-Spider-API-Key": "wrong-key"},
    )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_ssrf_blocks_private_ip_url(zyte_mock):
    """fetch_with_zyte returns an error for private/RFC1918 URLs without calling Zyte."""
    zyte_patcher, mock_client = zyte_mock([_json_response(200, {})])
    mock_client.post.return_value = _json_response(200, {})
    with zyte_patcher:
        results = asyncio.run(
            fetch_with_zyte(
                [
                    "http://169.254.169.254/latest/meta-data/",
                    "https://en.wikipedia.org/wiki/Test",
                ]
            )
        )
    private = [r for r in results if "169.254" in r["url"]][0]
    public = [r for r in results if "wikipedia" in r["url"]][0]
    assert private["status"] == "error"
    assert "nicht erlaubt" in private["error"]
    assert public["status"] == "success"
    # Zyte must not be called for the blocked private URL.
    assert mock_client.post.call_count == 1


def _fake_addrinfo(ip: str):
    """Build a fake getaddrinfo result tuple resolving to ``ip``."""
    return (main.socket.AF_INET, main.socket.SOCK_STREAM, 6, "", (ip, 80))


async def test_is_allowed_url_rejects_unresolvable_hostname(monkeypatch):
    """Hostnames that fail DNS resolution are rejected (no SSRF bypass)."""
    monkeypatch.setattr(
        main.socket,
        "getaddrinfo",
        lambda *args, **kwargs: (_ for _ in ()).throw(OSError("nodename nor servname provided")),
    )
    assert await main.is_allowed_url("http://unresolvable.invalid.chemvibe/") is False


async def test_is_allowed_url_blocks_private_resolved_address(monkeypatch):
    """A hostname resolving to a private/RFC1918 address is blocked."""
    monkeypatch.setattr(main.socket, "getaddrinfo", lambda *args, **kwargs: [_fake_addrinfo("10.0.0.1")])
    assert await main.is_allowed_url("http://attacker.example.com/") is False


async def test_is_allowed_url_blocks_if_any_resolved_address_is_private(monkeypatch):
    """Every resolved address must be public; one private address blocks the URL."""
    monkeypatch.setattr(
        main.socket,
        "getaddrinfo",
        lambda *args, **kwargs: [_fake_addrinfo("93.184.216.34"), _fake_addrinfo("127.0.0.1")],
    )
    assert await main.is_allowed_url("http://rebinding.example.com/") is False


async def test_is_allowed_url_allows_only_public_resolved_addresses(monkeypatch):
    """A hostname whose every resolved address is public is allowed."""
    monkeypatch.setattr(main.socket, "getaddrinfo", lambda *args, **kwargs: [_fake_addrinfo("93.184.216.34")])
    assert await main.is_allowed_url("https://example.com/") is True


def test_rate_limiting_allows_then_blocks(monkeypatch):
    """Rate limiter allows requests up to the limit then returns 429.

    Uses the root endpoint because /health is exempt from rate limiting.
    """
    import main as main_module

    monkeypatch.setattr(main_module, "RATE_LIMIT_REQUESTS", 2)
    monkeypatch.setattr(main_module, "RATE_LIMIT_WINDOW_SECONDS", 60)
    main_module._rate_limit_state = {}
    try:
        r1 = client.get("/")
        r2 = client.get("/")
        r3 = client.get("/")
        assert r1.status_code == status.HTTP_200_OK
        assert r2.status_code == status.HTTP_200_OK
        assert r3.status_code == status.HTTP_429_TOO_MANY_REQUESTS
    finally:
        main_module._rate_limit_state = {}


def test_error_responses_do_not_leak_stack_traces(mock_llm, zyte_mock, appwrite_db):
    """Error responses return a generic message, not raw exception text."""
    llm = mock_llm([URLS_JSON_STR, LESSON_JSON_STR])
    # make the async ``ainvoke`` awaitable so the LLM flow proceeds
    llm.__or__.return_value.ainvoke = AsyncMock(
        side_effect=[URLS_JSON_STR, LESSON_JSON_STR]
    )
    appwrite_db.create_document.side_effect = RuntimeError("boom: secret internal detail")
    zyte_patcher, mock_client = zyte_mock([_json_response(200, {})])
    mock_client.post.return_value = _json_response(200, {})

    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = run_generation(
            "/generate-agent-lesson",
            json={"topic": "Foo"},
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
    body = response.json()
    assert "detail" in body
    assert "boom" not in body["detail"]
    assert "secret internal detail" not in body["detail"]


# ---------------------------------------------------------------------------
# 6. SSRF / URL allowlist unit tests (is_allowed_url)
# ---------------------------------------------------------------------------
async def test_is_allowed_url_public_https_allowed():
    """Public HTTPS/HTTP URLs are allowed."""
    assert await main.is_allowed_url("https://en.wikipedia.org/wiki/Chemistry") is True
    assert await main.is_allowed_url("http://example.com/page") is True


async def test_is_allowed_url_private_rfc1918_blocked():
    """RFC 1918 private IP ranges are blocked (SSRF mitigation)."""
    for url in ("http://10.0.0.1/", "https://172.16.0.1/", "http://192.168.1.1/"):
        assert await main.is_allowed_url(url) is False, url


async def test_is_allowed_url_loopback_linklocal_metadata_blocked():
    """Loopback, link-local and instance-metadata addresses are blocked."""
    for url in ("http://127.0.0.1/", "http://169.254.169.254/latest/meta-data/"):
        assert await main.is_allowed_url(url) is False, url


async def test_is_allowed_url_invalid_scheme_blocked():
    """Only http/https schemes are allowed."""
    assert await main.is_allowed_url("ftp://example.com/") is False
    assert await main.is_allowed_url("javascript:alert(1)") is False


async def test_is_allowed_url_malformed_blocked():
    """Malformed or empty URLs are rejected."""
    assert await main.is_allowed_url("not-a-url") is False
    assert await main.is_allowed_url("") is False


async def test_is_allowed_url_hostname_resolving_to_private_blocked(monkeypatch):
    """A hostname that resolves to a private IP is blocked."""

    def fake_getaddrinfo(host, port):
        return [(None, None, None, None, ("10.0.0.5", 0))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    assert await main.is_allowed_url("http://internal.example.com/") is False


async def test_is_allowed_url_unresolvable_hostname_rejected(monkeypatch):
    """Unresolvable names are rejected to prevent bypassing the SSRF guard."""

    def fake_getaddrinfo(host, port):
        raise OSError("name or service not known")

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    assert await main.is_allowed_url("http://some-public-host.example/") is False


def test_client_ip_ignores_x_forwarded_for():
    """Rate limiting uses the direct client host, not the spoofable X-Forwarded-For."""
    request = MagicMock()
    request.headers.get.return_value = "203.0.113.5, 10.0.0.1"
    request.client.host = "10.0.0.1"
    assert main._client_ip(request) == "10.0.0.1"


async def test_client_ip_falls_back_to_client_host():
    """Without X-Forwarded-For, the direct client host is used."""
    request = MagicMock()
    request.headers.get.return_value = None
    request.client.host = "1.2.3.4"
    assert main._client_ip(request) == "1.2.3.4"


@pytest.mark.parametrize(
    ("forwarded", "expected"),
    [("203.0.113.5", "203.0.113.5"), ("1.1.1.1, 203.0.113.5", "203.0.113.5"), ("", "10.0.0.1")],
)
def test_client_ip_uses_router_entry_on_heroku(monkeypatch, forwarded, expected):
    """Auf Heroku zählt der Eintrag, den der Router selbst anhängt."""
    monkeypatch.setattr(main, "ON_HEROKU", True)
    request = MagicMock()
    request.headers.getlist.return_value = [forwarded] if forwarded else []
    request.client.host = "10.0.0.1"
    assert main._client_ip(request) == expected


def test_rate_limit_skips_preflights_and_keeps_cors_headers(monkeypatch):
    """Preflights zählen nicht mit, und der Browser kann ein 429 lesen."""
    monkeypatch.setattr(main, "RATE_LIMIT_REQUESTS", 1)
    origin = {"Origin": "https://app.example"}
    preflight = {**origin, "Access-Control-Request-Method": "POST"}
    for _ in range(3):
        assert client.options("/profile", headers=preflight).status_code == status.HTTP_200_OK
    assert client.get("/", headers=origin).status_code == status.HTTP_200_OK
    blocked = client.get("/", headers=origin)
    assert blocked.status_code == status.HTTP_429_TOO_MANY_REQUESTS
    assert "access-control-allow-origin" in blocked.headers


# ---------------------------------------------------------------------------
# 7. LLM timeout, constant-time compare, auth-dep edge cases
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_run_llm_with_timeout_raises_504(monkeypatch):
    """An LLM call exceeding the timeout raises HTTP 504."""

    async def slow_invoke(messages):
        await asyncio.sleep(10)
        return "x"

    chain = MagicMock()
    chain.ainvoke = slow_invoke
    monkeypatch.setattr(main, "LLM_TIMEOUT_SECONDS", 0.01)

    with pytest.raises(HTTPException) as exc:
        await main.run_llm_with_timeout(
            chain, [HumanMessage(content="hi"), SystemMessage(content="sys")]
        )
    assert exc.value.status_code == status.HTTP_504_GATEWAY_TIMEOUT


def test_constant_time_compare_equal_true():
    assert main._constant_time_compare("secret-key", "secret-key") is True


def test_constant_time_compare_different_false():
    assert main._constant_time_compare("secret-key", "wrong-key") is False


def test_constant_time_compare_length_mismatch_false():
    assert main._constant_time_compare("short", "much-longer-key") is False


def test_constant_time_compare_non_ascii():
    """compare_digest nimmt nur ASCII-Strings an, deshalb wird vorher kodiert."""
    assert main._constant_time_compare("schlüssel", "schlüssel") is True
    assert main._constant_time_compare("schlüssel", "schluessel") is False


async def test_constant_time_compare_empty_true():
    assert main._constant_time_compare("", "") is True


@pytest.mark.asyncio
async def test_require_admin_api_key_not_configured_raises_503(monkeypatch):
    """When ADMIN_API_KEY is not set, require_admin_api_key raises 503."""
    monkeypatch.setattr(main, "ADMIN_API_KEY", "")
    with pytest.raises(HTTPException) as exc:
        await main.require_admin_api_key(None)
    assert exc.value.status_code == 503


@pytest.mark.asyncio
async def test_require_spider_api_key_not_configured_raises_503(monkeypatch):
    """When SPIDER_API_KEY is not set, require_spider_api_key raises 503."""
    monkeypatch.setattr(main, "SPIDER_API_KEY", "")
    with pytest.raises(HTTPException) as exc:
        await main.require_spider_api_key(None)
    assert exc.value.status_code == 503


@pytest.mark.asyncio
async def test_ingest_scraped_data_topic_fallback_to_spider_name():
    """Items without a topic fall back to the spider name as the topic."""
    lesson = LessonStructure(
        title="SN2",
        category="Reaktionsmechanismen",
        theory="Theorie.",
        challenge=Challenge(
            question="Baue Methanol.",
            difficulty="medium",
            target_smiles="CO",
            palette_atoms=[{"type": "carbon", "symbol": "C", "name": "Kohlenstoff"}],
        ),
    )
    structure_lesson_mock = AsyncMock(return_value=lesson)
    with patch(
        "main.structure_lesson", new=structure_lesson_mock
    ), patch("main.save_lesson_to_appwrite", return_value="lesson-fallback-1"):
        response = client.post(
            "/api/scraped-data",
            json={
                "spider": "chemistry",
                "items": [{"url": "https://example.com", "text": "inhalt"}],
            },
            headers=SPIDER_HEADERS,
        )

        assert response.status_code == status.HTTP_201_CREATED
        data = response.json()
        assert data["lesson_id"] == "lesson-fallback-1"
        assert data["title"] == "SN2"
        # structure_lesson received the spider name as topic fallback
        call_topic = structure_lesson_mock.call_args.args[0]
        assert call_topic == "chemistry"
    assert call_topic == "chemistry"


# ---------------------------------------------------------------------------
# Kombinierte Lektionen (mehrere Aufgabeformate pro Lektion)
# ---------------------------------------------------------------------------


def test_validate_lesson_combined_valid():
    """Eine valide kombinierte Lektion mit sections besteht validate_lesson."""
    lesson = LessonStructure(
        title="Säuren und Basen",
        category="Analytische Chemie",
        theory="Einführung in Säuren und Basen.",
        lesson_type="combined",
        sections=[
            Section(title="Theorie", type="theory", content="Säuren geben Protonen ab."),
            Section(
                title="Quiz",
                type="challenge",
                challenge=Challenge(
                    type="quiz",
                    question="Was ist eine Säure?",
                    difficulty="easy",
                    options=[
                        {"id": "a", "text": "Protonendonator"},
                        {"id": "b", "text": "Protonenakzeptor"},
                    ],
                    correct_option_id="a",
                    explanation="Säuren spenden Protonen.",
                ),
            ),
        ],
    )
    validate_lesson(lesson)  # darf nicht raise


def test_validate_lesson_combined_missing_sections():
    """Kombinierte Lektion ohne sections schlägt fehl."""
    lesson = LessonStructure(
        title="Säuren und Basen",
        category="Analytische Chemie",
        theory="Theorie.",
        lesson_type="combined",
    )
    with pytest.raises(ValueError, match="require at least one section"):
        validate_lesson(lesson)


def test_validate_lesson_combined_challenge_section_missing_challenge():
    """Ein challenge-Abschnitt ohne challenge-Objekt schlägt fehl."""
    lesson = LessonStructure(
        title="Säuren und Basen",
        category="Analytische Chemie",
        theory="Theorie.",
        lesson_type="combined",
        sections=[
            Section(title="Quiz", type="challenge"),
        ],
    )
    with pytest.raises(ValueError, match="missing a challenge"):
        validate_lesson(lesson)


def test_validate_lesson_single_requires_challenge():
    """Single-Format ohne challenge schlägt bei validate_lesson fehl."""
    lesson = LessonStructure(
        title="Säuren und Basen",
        category="Analytische Chemie",
        theory="Theorie.",
        lesson_type="single",
    )
    with pytest.raises(ValueError, match="require a challenge"):
        validate_lesson(lesson)


async def test_structure_lesson_combined_format():
    """structure_lesson erzeugt combined Lektion mit sections aus LLM-Antwort."""
    combined_json = {
        "title": "Säuren und Basen",
        "category": "Analytische Chemie",
        "theory": "Einführung.",
        "lesson_type": "combined",
        "sections": [
            {"title": "Theorie", "type": "theory", "content": "Säuren geben Protonen ab."},
            {
                "title": "Quiz",
                "type": "challenge",
                "challenge": {
                    "type": "quiz",
                    "question": "Was ist eine Säure?",
                    "difficulty": "easy",
                    "options": [
                        {"id": "a", "text": "Protonendonator"},
                        {"id": "b", "text": "Protonenakzeptor"},
                    ],
                    "correct_option_id": "a",
                    "explanation": "Säuren spenden Protonen.",
                },
            },
        ],
    }

    async def fake_run_llm(chain, messages):
        return json.dumps(combined_json)

    with patch("main.run_llm_with_timeout", side_effect=fake_run_llm):
        lesson = await structure_lesson(
            "Säuren und Basen",
            [{"url": "https://example.com", "status": "success", "data": {}}],
            "easy",
            lesson_type="quiz",
            lesson_format="combined",
            formats=["tutorial", "quiz"],
        )

    assert lesson.lesson_type == "combined"
    assert len(lesson.sections) == 2
    assert lesson.sections[1].challenge.type == "quiz"


@pytest.mark.asyncio
async def test_structure_lesson_auto_picks_single_type(mock_llm):
    """lesson_type='auto' im Single-Format: Das LLM wählt einen Aufgabentyp
    selbst und setzt challenge.type entsprechend."""
    auto_json = {
        "title": "Esterbildung",
        "category": "Carbonsäurederivate",
        "theory": "Eine Carbonsäure reagiert mit einem Alkohol zu einem Ester.",
        "challenge": {
            "type": "reaction_arrow",
            "question": "Vervollständige die Reaktionsgleichung.",
            "difficulty": "medium",
            "reaction_smiles": "CC(=O)O.CCO>>CC(=O)OCC.O",
            "components": [
                {"role": "reactant", "smiles": "CC(=O)O", "label": "Essigsäure"},
                {"role": "product", "smiles": "CC(=O)OCC", "label": "Ethylacetat"},
            ],
        },
    }
    llm = mock_llm(json.dumps(auto_json))

    with patch("main.get_llm", return_value=llm):
        lesson = await structure_lesson("Esterbildung", [], "medium", "auto")

    assert isinstance(lesson, LessonStructure)
    assert lesson.challenge.type == "reaction_arrow"
    assert lesson.challenge.reaction_smiles == "CC(=O)O.CCO>>CC(=O)OCC.O"
    prompt_messages = llm.__or__.return_value.ainvoke.call_args.args[0]
    assert "Aufgabentyp: auto" in prompt_messages[0].content
    assert "VERFÜGBARE AUFGABENTYPEN" in prompt_messages[0].content


@pytest.mark.asyncio
async def test_structure_lesson_auto_rejects_invalid_chosen_type(mock_llm):
    """lesson_type='auto' mit einem ungültigen challenge.type wird mit 422 abgelehnt."""
    bad_json = {
        "title": "X",
        "category": "Y",
        "theory": "Z.",
        "challenge": {
            "type": "nicht_ein_typ",
            "question": "Frage?",
            "difficulty": "easy",
        },
    }
    llm = mock_llm(json.dumps(bad_json))
    with patch("main.get_llm", return_value=llm):
        with pytest.raises(HTTPException) as exc:
            await structure_lesson("Foo", [], "easy", "auto")
    assert exc.value.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


@pytest.mark.asyncio
async def test_structure_lesson_combined_auto_variable_types():
    """combined + auto: Das LLM erzeugt mehrere Abschnitte mit verschiedenen
    Aufgabentypen (variable task types), ohne dass formats vorgegeben sind."""
    combined_json = {
        "title": "Säuren und Basen",
        "category": "Analytische Chemie",
        "theory": "Einführung.",
        "lesson_type": "combined",
        "sections": [
            {"title": "Theorie", "type": "theory", "content": "Säuren spenden Protonen."},
            {
                "title": "Quiz",
                "type": "challenge",
                "challenge": {
                    "type": "quiz",
                    "question": "Was ist eine Säure?",
                    "difficulty": "easy",
                    "options": [
                        {"id": "a", "text": "Protonendonator"},
                        {"id": "b", "text": "Protonenakzeptor"},
                    ],
                    "correct_option_id": "a",
                    "explanation": "Säuren spenden Protonen.",
                },
            },
            {
                "title": "Spektrum",
                "type": "challenge",
                "challenge": {
                    "type": "spectroscopy_match",
                    "question": "Welche Struktur passt?",
                    "difficulty": "medium",
                    "spectrum_type": "hnmr",
                    "peaks": [{"shift": 1.2, "multiplicity": "t", "integration": 3}],
                    "options": [
                        {"id": "A", "text": "Ethanol"},
                    ],
                    "correct": "A",
                },
            },
        ],
    }

    async def fake_run_llm(chain, messages):
        return json.dumps(combined_json)

    with patch("main.run_llm_with_timeout", side_effect=fake_run_llm):
        lesson = await structure_lesson(
            "Säuren und Basen",
            [{"url": "https://example.com", "status": "success", "data": {}}],
            "easy",
            lesson_type="auto",
            lesson_format="combined",
        )

    assert lesson.lesson_type == "combined"
    types = [s.challenge.type for s in lesson.sections if s.challenge]
    assert "quiz" in types
    assert "spectroscopy_match" in types


async def test_generate_agent_lesson_auto_single(appwrite_db):
    """Der Endpunkt akzeptiert lesson_type='auto' und gibt den vom LLM
    gewählten Aufgabentyp zurück."""
    auto_lesson = LessonStructure(
        title="Esterbildung",
        category="Carbonsäurederivate",
        theory="Eine Carbonsäure reagiert mit einem Alkohol zu einem Ester.",
        challenge=Challenge(
            type="reaction_arrow",
            question="Vervollständige die Reaktionsgleichung.",
            difficulty="medium",
            reaction_smiles="CC(=O)O.CCO>>CC(=O)OCC.O",
            components=[
                {"role": "reactant", "smiles": "CC(=O)O", "label": "Essigsäure"},
                {"role": "product", "smiles": "CC(=O)OCC", "label": "Ethylacetat"},
            ],
        ),
    )
    structure_mock = AsyncMock(return_value=auto_lesson)
    appwrite_db.create_document.return_value = {"$id": "auto-lesson-1"}

    with patch("main.plan_scraping", new=AsyncMock(return_value=[])), patch(
        "main.fetch_with_zyte",
        new=AsyncMock(return_value=[{"status": "success", "data": {}}]),
    ), patch("main.structure_lesson", new=structure_mock):
        response = run_generation(
            "/generate-agent-lesson",
            json={
                "topic": "Esterbildung",
                "difficulty": "medium",
                "lesson_type": "auto",
            },
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["lesson_type"] == "reaction_arrow"
    structure_mock.assert_awaited_once_with(
        "Esterbildung",
        [{"status": "success", "data": {}}],
        "medium",
        "auto",
        "single",
        None,
    )


async def test_generate_agent_lesson_combined_auto_without_formats(appwrite_db):
    """combined + auto ohne formats: Das LLM wählt pro Abschnitt frei (kein 422)."""
    combined_lesson = LessonStructure(
        title="Säuren und Basen",
        category="Analytische Chemie",
        theory="Einführung.",
        lesson_type="combined",
        sections=[
            Section(
                title="Quiz",
                type="challenge",
                challenge=Challenge(
                    type="quiz",
                    question="Was ist eine Säure?",
                    difficulty="easy",
                    options=[
                        {"id": "a", "text": "Protonendonator"},
                        {"id": "b", "text": "Protonenakzeptor"},
                    ],
                    correct_option_id="a",
                    explanation="Säuren spenden Protonen.",
                ),
            ),
        ],
    )
    structure_mock = AsyncMock(return_value=combined_lesson)
    appwrite_db.create_document.return_value = {"$id": "combined-auto-1"}

    with patch("main.plan_scraping", new=AsyncMock(return_value=[])), patch(
        "main.fetch_with_zyte",
        new=AsyncMock(return_value=[{"status": "success", "data": {}}]),
    ), patch("main.structure_lesson", new=structure_mock):
        response = run_generation(
            "/generate-agent-lesson",
            json={
                "topic": "Säuren und Basen",
                "difficulty": "easy",
                "lesson_type": "auto",
                "lesson_format": "combined",
            },
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["lesson_type"] == "combined"
    structure_mock.assert_awaited_once_with(
        "Säuren und Basen",
        [{"status": "success", "data": {}}],
        "easy",
        "auto",
        "combined",
        None,
    )


async def test_generate_agent_lesson_combined_format(appwrite_db):
    """Der /generate-agent-lesson-Endpunkt akzeptiert lesson_format=combined."""
    combined_lesson = LessonStructure(
        title="Säuren und Basen",
        category="Analytische Chemie",
        theory="Einführung.",
        lesson_type="combined",
        sections=[
            Section(title="Theorie", type="theory", content="Säuren geben Protonen ab."),
            Section(
                title="Quiz",
                type="challenge",
                challenge=Challenge(
                    type="quiz",
                    question="Was ist eine Säure?",
                    difficulty="easy",
                    options=[
                        {"id": "a", "text": "Protonendonator"},
                        {"id": "b", "text": "Protonenakzeptor"},
                    ],
                    correct_option_id="a",
                    explanation="Säuren spenden Protonen.",
                ),
            ),
        ],
    )
    structure_mock = AsyncMock(return_value=combined_lesson)
    appwrite_db.create_document.return_value = {"$id": "combined-lesson-1"}

    with patch("main.plan_scraping", new=AsyncMock(return_value=[])), patch(
        "main.fetch_with_zyte",
        new=AsyncMock(return_value=[{"status": "success", "data": {}}]),
    ), patch("main.structure_lesson", new=structure_mock):
        response = run_generation(
            "/generate-agent-lesson",
            json={
                "topic": "Säuren und Basen",
                "difficulty": "easy",
                "lesson_type": "quiz",
                "lesson_format": "combined",
                "formats": ["tutorial", "quiz"],
            },
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["lesson_type"] == "combined"
    structure_mock.assert_awaited_once_with(
        "Säuren und Basen",
        [{"status": "success", "data": {}}],
        "easy",
        "quiz",
        "combined",
        ["tutorial", "quiz"],
    )
    saved_data = appwrite_db.create_document.call_args.kwargs["data"]
    saved_challenge = json.loads(saved_data["challenge"])
    assert saved_challenge["type"] == "combined"
    assert len(saved_challenge["sections"]) == 2


def test_generate_agent_lesson_combined_without_formats_returns_422(appwrite_db):
    """lesson_format=combined ohne leere 'formats'-Liste wird vor jeglicher
    kostenpflichtiger Arbeit (LLM-Planung/Zyte) mit 422 abgelehnt."""
    with patch("main.plan_scraping", new=AsyncMock()) as plan_mock:
        response = run_generation(
            "/generate-agent-lesson",
            json={
                "topic": "Säuren und Basen",
                "lesson_format": "combined",
            },
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    plan_mock.assert_not_awaited()


def test_ingest_scraped_data_too_many_items_returns_422():
    """POST /scraped-data mit mehr als MAX_INGEST_ITEMS Items wird mit 422 abgelehnt."""
    too_many = [{"url": "https://example.com", "text": "x"}] * (
        MAX_INGEST_ITEMS + 1
    )
    response = client.post(
        "/api/scraped-data",
        json={"spider": "chemistry", "items": too_many},
        headers=SPIDER_HEADERS,
    )
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


# ---------------------------------------------------------------------------
# #94 — list_lessons: map stored "single" to challenge type; keep "combined"
# ---------------------------------------------------------------------------
def test_list_lessons_maps_single_to_challenge_type(appwrite_db):
    """Stored lesson_type "single" maps to the challenge's type; "combined"
    stays combined; missing lesson_type falls back to challenge type/default."""
    appwrite_db.list_documents.return_value = {
        "documents": [
            {
                "$id": "lesson-single",
                "title": "Single",
                "category": "Cat",
                "lesson_type": "single",
                "challenge": json.dumps({"type": "quiz"}),
                "status": "draft",
                "$createdAt": "2024-01-01T00:00:00Z",
            },
            {
                "$id": "lesson-combined",
                "title": "Combined",
                "category": "Cat",
                "lesson_type": "combined",
                "challenge": None,
                "status": "draft",
                "$createdAt": "2024-01-02T00:00:00Z",
            },
            {
                "$id": "lesson-no-format",
                "title": "NoFormat",
                "category": "Cat",
                "challenge": {"type": "tutorial"},
                "status": "draft",
                "$createdAt": "2024-01-03T00:00:00Z",
            },
        ]
    }

    response = client.get("/lessons", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data[0]["lesson_type"] == "quiz"
    assert data[1]["lesson_type"] == "combined"
    assert data[2]["lesson_type"] == "tutorial"


# ---------------------------------------------------------------------------
# #93 — publish combined lesson: skip challenge validation
# ---------------------------------------------------------------------------
def test_publish_combined_lesson_without_challenge(appwrite_db):
    """Kombinierte Lektionen (lesson_type=combined, challenge=None) werden
    veröffentlicht, ohne das (nicht existente) challenge zu validieren."""
    document = {
        "$id": "combined-1",
        "title": "Kombiniert",
        "category": "Cat",
        "lesson_type": "combined",
        "challenge": None,
        "status": "draft",
    }
    appwrite_db.get_document.return_value = document
    appwrite_db.update_document.return_value = {"$id": "combined-1", "status": "published"}

    response = client.post(
        "/lessons/combined-1/publish", headers=ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["status"] == "published"
    appwrite_db.update_document.assert_called_once()
    kwargs = appwrite_db.update_document.call_args.kwargs
    assert kwargs["data"]["status"] == "published"


# ---------------------------------------------------------------------------
# #97 — complete_lesson: per-user lock serializes concurrent completions
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_complete_lesson_uses_per_user_lock(monkeypatch):
    """_get_completion_lock returns the same lock for the same user_id and a
    different lock for a different user_id (per-user serialization)."""
    lock_a = main._get_completion_lock("user-1")
    lock_b = main._get_completion_lock("user-1")
    lock_c = main._get_completion_lock("user-2")
    assert lock_a is lock_b
    assert lock_a is not lock_c


# ---------------------------------------------------------------------------
# #99 — complete_lesson: persists profile fields when backend is up
# ---------------------------------------------------------------------------
def test_complete_lesson_persists_profile_fields(appwrite_db):
    """POST /lessons/complete writes completed_lessons, xp, level, streak,
    hearts, last_heart_regen and last_lesson_date to the Appwrite profile
    via update_document when the backend (and Appwrite) is reachable."""
    today = datetime.now(timezone.utc).date().isoformat()
    prior_entry = {
        "lessonId": "lesson-0",
        "title": "Altes Thema",
        "category": "Organik",
        "completedAt": "2024-01-01T00:00:00+00:00",
        "score": 100,
        "xpEarned": 30,
        "heartsRemaining": 3,
        "timeSpentSeconds": 60,
    }
    appwrite_db.list_documents.return_value = {
        "documents": [
            {
                "$id": "profile-1",
                "user_id": "test-admin-user",
                "completed_lessons": json.dumps([prior_entry]),
                "xp": 30,
                "level": 1,
                "streak": 1,
                "hearts": 3,
                "last_heart_regen": None,
                "last_lesson_date": today,
            }
        ]
    }
    # Lesson not found in Appwrite -> fall back to the default (medium) reward.
    appwrite_db.get_document.side_effect = AppwriteException("lesson not found")
    appwrite_db.update_document.return_value = {"$id": "profile-1"}

    response = client.post(
        "/lessons/complete",
        json={
            "lesson_id": "lesson-1",
            "lesson_title": "SN2-Reaktion",
            "lesson_category": "Reaktionsmechanismen",
            "hearts_remaining": 2,
            "score": 100,
            "xp_reward": 30,
            "time_spent_seconds": 120,
        },
        headers=APPWRITE_ADMIN_HEADERS,
    )

    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["xp"] == 60  # 30 existing + 30 reward
    assert data["level"] == 1  # 60 // 100 + 1
    assert data["streak"] == 1  # last_lesson_date == today -> unchanged
    assert data["leveledUp"] is False
    assert data["lessonEntry"]["lessonId"] == "lesson-1"
    assert data["lessonEntry"]["heartsRemaining"] == 2

    appwrite_db.update_document.assert_called_once()
    kwargs = appwrite_db.update_document.call_args.kwargs
    assert kwargs["database_id"] == main.APPWRITE_DATABASE_ID
    assert kwargs["collection_id"] == main.APPWRITE_PROFILES_COLLECTION_ID
    assert kwargs["document_id"] == "profile-1"
    stored = kwargs["data"]
    assert json.loads(stored["completed_lessons"]) == [
        prior_entry,
        {
            "lessonId": "lesson-1",
            "title": "SN2-Reaktion",
            "category": "Reaktionsmechanismen",
            "completedAt": data["lessonEntry"]["completedAt"],
            "score": 100,
            "xpEarned": 30,
            "heartsRemaining": 2,
            "timeSpentSeconds": 120,
        },
    ]
    assert stored["xp"] == 60
    assert stored["level"] == 1
    assert stored["streak"] == 1
    assert stored["hearts"] == 2
    assert stored["last_heart_regen"] is not None  # hearts dropped below 3
    assert stored["last_lesson_date"] == today


def _profile_with_hearts(**overrides):
    """Profil-Dokument für Herz-Tests; `overrides` ergänzt oder entfernt Felder."""
    profile = {
        "$id": "profile-1",
        "user_id": "test-admin-user",
        "completed_lessons": json.dumps([]),
        "xp": 0,
        "level": 1,
        "streak": 0,
        "hearts": 3,
        "last_heart_regen": None,
        "last_lesson_date": None,
    }
    profile.update(overrides)
    return profile


@pytest.mark.parametrize(("days_ago", "kept"), [(0, 30), (1, 0)])
def test_complete_lesson_again_keeps_xp_of_today(appwrite_db, days_ago, kept):
    """Ging nur die Antwort verloren, darf der zweite Versuch die XP im Eintrag nicht auf 0 setzen."""
    done = datetime.now(timezone.utc) - timedelta(days=days_ago)
    entry = {"lessonId": "lesson-1", "completedAt": done.isoformat(), "xpEarned": 30}
    appwrite_db.list_documents.return_value = {
        "documents": [
            _profile_with_hearts(xp=30, completed_lessons=json.dumps([entry]))
        ]
    }
    response = client.post(
        "/lessons/complete",
        json={
            "lesson_id": "lesson-1",
            "lesson_title": "SN2-Reaktion",
            "lesson_category": "Organik",
            "hearts_remaining": 3,
            "score": 100,
            "xp_reward": 30,
        },
        headers=APPWRITE_ADMIN_HEADERS,
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["xp"] == 30
    assert response.json()["lessonEntry"]["xpEarned"] == kept


def test_complete_lesson_keeps_zero_hearts(appwrite_db):
    """#168: 0 verbleibende Herzen werden nicht zu 3 umgewandelt."""
    appwrite_db.list_documents.return_value = {
        "documents": [_profile_with_hearts(hearts=1)]
    }
    appwrite_db.get_document.side_effect = AppwriteException("lesson not found")
    appwrite_db.update_document.return_value = {"$id": "profile-1"}

    response = client.post(
        "/lessons/complete",
        json={"lesson_id": "lesson-1", "hearts_remaining": 0},
        headers=APPWRITE_ADMIN_HEADERS,
    )

    assert response.status_code == status.HTTP_200_OK
    data = appwrite_db.update_document.call_args.kwargs["data"]
    assert data["hearts"] == 0


def test_complete_lesson_zero_profile_hearts_stay_zero(appwrite_db):
    """#168: Profil mit 0 Herzen bleibt bei 0; last_heart_regen bleibt erhalten."""
    regen = "2026-12-29T10:00:00+00:00"
    appwrite_db.list_documents.return_value = {
        "documents": [_profile_with_hearts(hearts=0, last_heart_regen=regen)]
    }
    appwrite_db.get_document.side_effect = AppwriteException("lesson not found")
    appwrite_db.update_document.return_value = {"$id": "profile-1"}

    response = client.post(
        "/lessons/complete",
        json={"lesson_id": "lesson-1", "hearts_remaining": 0},
        headers=APPWRITE_ADMIN_HEADERS,
    )

    assert response.status_code == status.HTTP_200_OK
    data = appwrite_db.update_document.call_args.kwargs["data"]
    assert data["hearts"] == 0
    assert data["last_heart_regen"] == regen


def test_complete_lesson_missing_profile_hearts_default_to_three(appwrite_db):
    """Fehlt `hearts` im Profil und im Request, gelten 3 Herzen als Standard."""
    profile = _profile_with_hearts()
    del profile["hearts"]
    appwrite_db.list_documents.return_value = {"documents": [profile]}
    appwrite_db.get_document.side_effect = AppwriteException("lesson not found")
    appwrite_db.update_document.return_value = {"$id": "profile-1"}

    response = client.post(
        "/lessons/complete",
        json={"lesson_id": "lesson-1"},
        headers=APPWRITE_ADMIN_HEADERS,
    )

    assert response.status_code == status.HTTP_200_OK
    data = appwrite_db.update_document.call_args.kwargs["data"]
    assert data["hearts"] == 3


# ---------------------------------------------------------------------------
# Task 5 — Diagnose „Abschluss wird nicht gespeichert“ (H1: falsches Profil)
# ---------------------------------------------------------------------------
def test_complete_lesson_selects_same_profile_as_ui(appwrite_db):
    """Das Backend muss dasselbe Profil aktualisieren, das die UI lädt (neuestes zuerst)."""
    appwrite_db.list_documents.return_value = {
        "documents": [_profile_with_hearts(hearts=3)]
    }
    appwrite_db.get_document.side_effect = AppwriteException("lesson not found")
    appwrite_db.update_document.return_value = {"$id": "profile-1"}

    response = client.post(
        "/lessons/complete",
        json={"lesson_id": "lesson-1"},
        headers=APPWRITE_ADMIN_HEADERS,
    )

    assert response.status_code == status.HTTP_200_OK
    queries = appwrite_db.list_documents.call_args.kwargs["queries"]
    parsed = [json.loads(query) for query in queries]
    assert {"method": "orderDesc", "attribute": "$createdAt"} in parsed


# ---------------------------------------------------------------------------
# #98 / #101 — admin & spider API key auth when key missing or wrong
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_require_admin_api_key_wrong_key_401(monkeypatch):
    """A non-empty but wrong admin key raises 401."""
    monkeypatch.setattr(main, "ADMIN_API_KEY", "correct-key")
    with pytest.raises(HTTPException) as exc:
        await main.require_admin_api_key("wrong-key")
    assert exc.value.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.asyncio
async def test_require_admin_api_key_empty_provided_401(monkeypatch):
    """An empty provided admin key raises 401 when the key is configured."""
    monkeypatch.setattr(main, "ADMIN_API_KEY", "correct-key")
    with pytest.raises(HTTPException) as exc:
        await main.require_admin_api_key("")
    assert exc.value.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.asyncio
async def test_require_admin_mutation_wrong_admin_key_falls_through_to_jwt(monkeypatch):
    """A wrong admin API key falls through to require_appwrite_admin
    (403 for non-admin JWT), instead of being accepted."""
    monkeypatch.setattr(main, "ADMIN_API_KEY", "correct-key")
    with patch("main.require_appwrite_admin") as mock_jwt:
        mock_jwt.side_effect = HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="forbidden"
        )
        with pytest.raises(HTTPException) as exc:
            await main.require_admin_mutation("wrong-key", None)
        assert exc.value.status_code == status.HTTP_403_FORBIDDEN
        mock_jwt.assert_called_once_with(None, "wrong-key")


@pytest.mark.asyncio
async def test_require_admin_mutation_no_admin_key_uses_jwt_path(monkeypatch):
    """No admin API key provided falls through to require_appwrite_admin."""
    monkeypatch.setattr(main, "ADMIN_API_KEY", "correct-key")
    with patch("main.require_appwrite_admin") as mock_jwt:
        mock_jwt.return_value = None
        await main.require_admin_mutation(None, "some-jwt")
        mock_jwt.assert_called_once_with("some-jwt", None)


@pytest.mark.asyncio
async def test_require_admin_mutation_correct_admin_key_short_circuits(monkeypatch):
    """A matching admin API key short-circuits and never calls require_appwrite_admin."""
    monkeypatch.setattr(main, "ADMIN_API_KEY", "correct-key")
    with patch("main.require_appwrite_admin") as mock_jwt:
        await main.require_admin_mutation("correct-key", None)
        mock_jwt.assert_not_called()


@pytest.mark.asyncio
async def test_require_spider_api_key_wrong_key_401(monkeypatch):
    """A wrong spider key raises 401."""
    monkeypatch.setattr(main, "SPIDER_API_KEY", "correct-key")
    with pytest.raises(HTTPException) as exc:
        await main.require_spider_api_key("wrong-key")
    assert exc.value.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.asyncio
async def test_require_appwrite_admin_rejects_arbitrary_jwt_without_project_id(
    monkeypatch,
):
    """Fail-closed: without APPWRITE_PROJECT_ID, an arbitrary JWT is rejected
    with 503 instead of being accepted (Issue 1)."""
    monkeypatch.setattr(main, "APPWRITE_PROJECT_ID", "")
    monkeypatch.setattr(main, "ADMIN_API_KEY", "")
    with pytest.raises(HTTPException) as exc:
        main.require_appwrite_admin("arbitrary-jwt", None)
    assert exc.value.status_code == status.HTTP_503_SERVICE_UNAVAILABLE


def test_require_appwrite_admin_rejects_missing_jwt_without_project_id(
    monkeypatch,
):
    """Without APPWRITE_PROJECT_ID and without a JWT, access is denied 401."""
    monkeypatch.setattr(main, "APPWRITE_PROJECT_ID", "")
    monkeypatch.setattr(main, "ADMIN_API_KEY", "")
    with pytest.raises(HTTPException) as exc:
        main.require_appwrite_admin(None, None)
    assert exc.value.status_code == status.HTTP_401_UNAUTHORIZED


def test_require_appwrite_admin_accepts_admin_key_without_project_id(
    monkeypatch,
):
    """Without APPWRITE_PROJECT_ID, a valid ADMIN_API_KEY short-circuits
    authorization without Appwrite (Issue 1)."""
    monkeypatch.setattr(main, "APPWRITE_PROJECT_ID", "")
    monkeypatch.setattr(main, "ADMIN_API_KEY", "admin-secret")
    # Should not raise: valid admin key grants access even though Appwrite is
    # not configured and no JWT is present.
    main.require_appwrite_admin(None, "admin-secret")


# ---------------------------------------------------------------------------
# #100 — SSRF guard blocks IPv4-mapped IPv6 literals (::ffff:127.0.0.1)
# ---------------------------------------------------------------------------
async def test_is_allowed_url_blocks_ipv4_mapped_ipv6_loopback():
    """::ffff:127.0.0.1 is normalized to 127.0.0.1 and blocked as loopback."""
    assert await main.is_allowed_url("http://[::ffff:127.0.0.1]/") is False


async def test_is_allowed_url_blocks_ipv4_mapped_ipv6_private():
    """::ffff:10.0.0.1 is normalized to 10.0.0.1 and blocked as private."""
    assert await main.is_allowed_url("http://[::ffff:10.0.0.1]/") is False


async def test_is_allowed_url_blocks_ipv4_mapped_ipv6_metadata():
    """::ffff:169.254.169.254 is normalized and blocked (instance metadata)."""
    assert await main.is_allowed_url("http://[::ffff:169.254.169.254]/") is False


# ---------------------------------------------------------------------------
# #99 — rate limiter proactively evicts stale entries
# ---------------------------------------------------------------------------
def test_rate_limit_evicts_stale_entries(monkeypatch):
    """Entries whose latest hit is outside the window are evicted proactively,
    so state stays bounded even under a flood of unique IPs."""
    import main as main_module

    monkeypatch.setattr(main_module, "RATE_LIMIT_REQUESTS", 5)
    monkeypatch.setattr(main_module, "RATE_LIMIT_WINDOW_SECONDS", 60)
    main_module._rate_limit_state = {}
    try:
        now = time.time()
        # Seed an IP whose hits are all outside the window (stale).
        main_module._rate_limit_state["stale-ip"] = [now - 120, now - 110]
        # Seed an IP with a recent hit (fresh).
        main_module._rate_limit_state["fresh-ip"] = [now - 5]

        # Calling rate_limit_exceeded for a NEW IP should evict the stale entry.
        request = MagicMock()
        request.headers.get.return_value = None
        request.client.host = "new-ip"
        result = main_module.rate_limit_exceeded(request)
        assert result is False
        assert "stale-ip" not in main_module._rate_limit_state
        assert "fresh-ip" in main_module._rate_limit_state
    finally:
        main_module._rate_limit_state = {}


def test_rate_limit_hard_cap_evicts_least_recent(monkeypatch):
    """When MAX_TRACKED_IPS is reached, the least-recently tracked IP is
    evicted before adding a new one (bounded state growth)."""
    import main as main_module

    monkeypatch.setattr(main_module, "RATE_LIMIT_REQUESTS", 5)
    monkeypatch.setattr(main_module, "RATE_LIMIT_WINDOW_SECONDS", 60)
    monkeypatch.setattr(main_module, "MAX_TRACKED_IPS", 3)
    main_module._rate_limit_state = {}
    try:
        now = time.time()
        # Fill up to cap with fresh IPs.
        for ip in ["ip-1", "ip-2", "ip-3"]:
            main_module._rate_limit_state[ip] = [now - 1]

        # ip-1 is the least recent (all equal, min picks ip-1 by order).
        request = MagicMock()
        request.headers.get.return_value = None
        request.client.host = "ip-new"
        result = main_module.rate_limit_exceeded(request)
        assert result is False
        assert "ip-1" not in main_module._rate_limit_state
        assert "ip-new" in main_module._rate_limit_state
        assert len(main_module._rate_limit_state) <= 3
    finally:
        main_module._rate_limit_state = {}


# ---------------------------------------------------------------------------
# Asynchrone Job-API: POST liefert 202 + job_id, Ergebnis via GET /generate-jobs/{id}
# ---------------------------------------------------------------------------
def test_generate_agent_lesson_returns_202_and_pollable_job(
    mock_llm, zyte_mock, appwrite_db
):
    llm = mock_llm([URLS_JSON_STR, LESSON_JSON_STR])
    appwrite_db.create_document.return_value = {"$id": "lesson-job-1"}
    zyte_patcher, _ = zyte_mock([_json_response(200, {})])

    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = client.post(
            "/generate-agent-lesson",
            json={"topic": "Nukleophile Substitution"},
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_202_ACCEPTED
    job_id = response.json()["job_id"]
    assert response.json()["status"] == "pending"

    job_response = client.get(
        f"/generate-jobs/{job_id}", headers=APPWRITE_ADMIN_HEADERS
    )
    assert job_response.status_code == status.HTTP_200_OK
    job = job_response.json()
    assert job["status"] == "done"
    assert job["lesson"]["id"] == "lesson-job-1"
    assert job["lesson"]["title"] == LESSON_JSON["title"]


def test_generate_agent_lesson_job_reports_failure(mock_llm, zyte_mock, appwrite_db):
    llm = MagicMock()
    llm.__or__.return_value.ainvoke = AsyncMock(side_effect=Exception("LLM down"))
    appwrite_db.create_document.return_value = {"$id": "never"}
    zyte_patcher, _ = zyte_mock([_json_response(200, {})])

    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = client.post(
            "/generate-agent-lesson",
            json={"topic": "Foo"},
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_202_ACCEPTED
    job = client.get(
        f"/generate-jobs/{response.json()['job_id']}",
        headers=APPWRITE_ADMIN_HEADERS,
    ).json()
    assert job["status"] == "failed"
    assert job["status_code"] == status.HTTP_502_BAD_GATEWAY
    assert "LLM" in job["error"]
    assert "LLM down" not in job["error"]  # keine internen Details leaken


def test_get_generation_job_unknown_returns_404():
    response = client.get(f"/generate-jobs/{'a' * 32}", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_get_generation_job_rejects_path_traversal():
    response = client.get("/generate-jobs/..%2F..%2Fetc", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_get_generation_job_requires_admin():
    response = client.get(f"/generate-jobs/{'a' * 32}")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_challenge_target_bonds_accepts_bond_object_list():
    challenge = Challenge(
        type="molecule_builder",
        question="Baue das Molekül",
        difficulty="easy",
        target_bonds=[
            {"source": 0, "target": 1, "order": 2},
            {"source": 1, "target": 2, "order": 1},
        ],
        palette_atoms=[{"type": "carbon", "symbol": "C", "name": "Kohlenstoff"}],
    )
    assert challenge.target_bonds == 3


def test_challenge_target_bonds_accepts_numeric_string():
    challenge = Challenge(
        type="molecule_builder",
        question="Baue das Molekül",
        difficulty="easy",
        target_bonds="2",
        palette_atoms=[{"type": "carbon", "symbol": "C", "name": "Kohlenstoff"}],
    )
    assert challenge.target_bonds == 2


def test_challenge_max_steps_accepts_numeric_string():
    challenge = Challenge(
        type="retrosynthesis",
        question="Retrosynthese",
        difficulty="hard",
        max_steps="3",
    )
    assert challenge.max_steps == 3


def test_generate_agent_lesson_accepts_llm_target_bonds_list(
    mock_llm, zyte_mock, appwrite_db
):
    """Regression: LLM returns target_bonds as a list of bond objects."""
    lesson = json.loads(LESSON_JSON_STR)
    lesson["challenge"]["target_bonds"] = [
        {"source": 0, "target": 1, "order": 1},
    ]
    llm = mock_llm([URLS_JSON_STR, json.dumps(lesson)])
    appwrite_db.create_document.return_value = {"$id": "lesson-coerce"}
    zyte_patcher, _ = zyte_mock([_json_response(200, {})])

    with patch("main.get_llm", return_value=llm), zyte_patcher:
        response = client.post(
            "/generate-agent-lesson",
            json={"topic": "Nukleophile Substitution"},
            headers=APPWRITE_ADMIN_HEADERS,
        )

    assert response.status_code == status.HTTP_202_ACCEPTED
    job = client.get(
        f"/generate-jobs/{response.json()['job_id']}",
        headers=APPWRITE_ADMIN_HEADERS,
    ).json()
    assert job["status"] == "done"
    assert job["lesson"]["challenge"]["target_bonds"] == 1


# ---------------------------------------------------------------------------
# Kombinierte Lektionen und Aufgabentypen: speichern, veröffentlichen, prüfen
# ---------------------------------------------------------------------------
DOCUMENTED_LESSON_ATTRIBUTES = {
    "title", "category", "theory", "challenge", "status", "topic", "order",
}
SORT_TASK = {
    "type": "drag_drop_groups",
    "question": "Ordne zu.",
    "difficulty": "hard",
    "groups": [{"id": "g1", "name": "Alkohol"}],
    "compounds": [{"id": "c1", "name": "Ethanol", "smiles": "CCO"}],
    "matches": {"c1": "g1"},
}


def _combined_lesson():
    return LessonStructure(
        title="Alkohole",
        category="Organic Chemistry",
        theory="Einführung.",
        lesson_type="combined",
        sections=[
            Section(title="Lesen", type="theory", content="Alkohole tragen OH."),
            Section(title="Zuordnen", type="challenge", challenge=Challenge(**SORT_TASK)),
        ],
    )


@pytest.mark.parametrize("make", [_combined_lesson, lambda: LessonStructure(**LESSON_JSON)])
def test_saved_lessons_fit_the_documented_collection(appwrite_db, make):
    """Appwrite lehnt unbekannte Attribute und Objekte in Textfeldern ab."""
    appwrite_db.create_document.return_value = {"$id": "x"}
    save_lesson_to_appwrite(make(), "Thema")
    data = appwrite_db.create_document.call_args.kwargs["data"]
    assert set(data) <= DOCUMENTED_LESSON_ATTRIBUTES
    assert all(isinstance(value, str) for value in data.values())


def test_combined_lesson_survives_save_list_publish_and_xp(appwrite_db):
    appwrite_db.create_document.return_value = {"$id": "k1"}
    save_lesson_to_appwrite(_combined_lesson(), "Alkohole")
    document = {"$id": "k1", **appwrite_db.create_document.call_args.kwargs["data"]}

    assert main._lesson_difficulty_from_doc(document) == "hard"

    appwrite_db.list_documents.return_value = {"documents": [document]}
    listed = client.get("/lessons", headers=ADMIN_HEADERS).json()[0]
    assert (listed["lesson_type"], listed["difficulty"]) == ("combined", "hard")

    appwrite_db.get_document.return_value = document
    appwrite_db.update_document.return_value = {"$id": "k1", "status": "published"}
    assert client.post("/lessons/k1/publish", headers=ADMIN_HEADERS).status_code == 200


def test_publish_rejects_combined_lesson_with_broken_task(appwrite_db):
    broken = {**SORT_TASK, "matches": {}}
    appwrite_db.get_document.return_value = {
        "$id": "k2",
        "challenge": json.dumps(
            {"type": "combined", "sections": [{"title": "A", "type": "challenge", "challenge": broken}]}
        ),
    }
    response = client.post("/lessons/k2/publish", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    appwrite_db.update_document.assert_not_called()


def _retro(**extra):
    return {
        "type": "retrosynthesis",
        "question": "Plane rückwärts.",
        "difficulty": "hard",
        "target_smiles": "CC(=O)OCC",
        "allowed_reactions": ["Veresterung", "Hydrierung"],
        "max_steps": 2,
        **extra,
    }


def test_retrosynthesis_steps_must_be_allowed_reactions():
    step = {"title": "Veresterung", "content": "Säure und Alkohol.", "smiles": "CC(=O)O"}
    task = Challenge(**_retro(steps=[step]))
    validate_challenge(task)
    assert task.steps[0].smiles == "CC(=O)O"
    with pytest.raises(ValueError):
        validate_challenge(Challenge(**_retro(steps=[{**step, "title": "Grignard"}])))
    with pytest.raises(ValueError):
        validate_challenge(Challenge(**_retro(steps=[step] * 3)))


async def test_generated_retrosynthesis_needs_a_solution(mock_llm):
    lesson = {"title": "Ester", "category": "Synthese", "theory": "T.", "challenge": _retro()}
    with patch("main.get_llm", return_value=mock_llm(json.dumps(lesson))):
        with pytest.raises(HTTPException) as exc:
            await structure_lesson("Ester", [], "hard", "retrosynthesis")
    assert exc.value.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


def test_quiz_option_keeps_structure_and_accepts_name():
    option = main.QuizOption(id="A", name="Ethanol", smiles="CCO")
    assert (option.text, option.smiles) == ("Ethanol", "CCO")


def test_changing_difficulty_keeps_every_section(appwrite_db):
    appwrite_db.create_document.return_value = {"$id": "k3"}
    save_lesson_to_appwrite(_combined_lesson(), "Alkohole")
    document = {"$id": "k3", **appwrite_db.create_document.call_args.kwargs["data"]}
    before = json.loads(document["challenge"])["sections"]
    old_form = {"$id": "k3", "challenge": None, "sections": [json.dumps(item) for item in before]}

    for stored in (document, old_form):
        appwrite_db.get_document.return_value = stored
        appwrite_db.update_document.return_value = {"$id": "k3"}
        response = client.patch("/lessons/k3", json={"difficulty": "easy"}, headers=ADMIN_HEADERS)
        assert response.status_code == 200
        saved = json.loads(appwrite_db.update_document.call_args.kwargs["data"]["challenge"])
        assert (saved["difficulty"], saved["sections"]) == ("easy", before)

    patch_body = {"title": "Neu", "status": "published", "order": 2}
    client.patch("/lessons/k3", json=patch_body, headers=ADMIN_HEADERS)
    assert appwrite_db.update_document.call_args.kwargs["data"] == patch_body


@pytest.mark.parametrize(
    "kind,peak",
    [("ir", {"shift": 1715, "label": "C=O", "intensity": 90}), ("ms", {"shift": 43, "intensity": 100})],
)
def test_ir_and_ms_peaks_survive_saving(appwrite_db, kind, peak):
    task = Challenge(
        type="spectroscopy_match", question="Welcher Stoff?", difficulty="medium",
        spectrum_type=kind, peaks=[peak], correct="a",
        options=[{"id": "a", "text": "Aceton", "smiles": "CC(=O)C"}, {"id": "b", "text": "Ethanol"}],
    )
    validate_challenge(task)
    appwrite_db.create_document.return_value = {"$id": "s"}
    save_lesson_to_appwrite(
        LessonStructure(title="S", category="Analytical", theory="T", challenge=task), "S"
    )
    saved = json.loads(appwrite_db.create_document.call_args.kwargs["data"]["challenge"])
    assert saved["peaks"] == [peak]
    assert saved["options"][0]["smiles"] == "CC(=O)C"


@pytest.mark.parametrize(
    "change",
    [
        {**SORT_TASK},  # nur eine Gruppe
        {"type": "reaction_arrow", "reaction_smiles": "A>>B", "components": [
            {"role": "reactant", "label": "A"}, {"role": "product", "label": "B"}, {"role": "arrow", "label": "C"}]},
        {"type": "spectroscopy_match", "spectrum_type": "ir", "peaks": [{"shift": "breit"}],
         "options": [{"id": "a", "text": "A"}], "correct": "a"},
        _retro(),
        _retro(allowed_reactions=["Veresterung"], steps=[{"title": "Veresterung", "content": "x"}]),
    ],
)
def test_generated_tasks_must_be_playable(change):
    task = Challenge(**{"question": "Q", "difficulty": "easy", **change})
    validate_challenge(task)  # gespeicherte Lektionen bleiben gültig
    with pytest.raises(ValueError):
        main._require_playable(task)


@pytest.mark.parametrize("lesson_format", ["single", "combined"])
async def test_auto_prompt_lists_the_fields_of_every_type(mock_llm, lesson_format):
    llm = mock_llm("{}")
    with patch("main.get_llm", return_value=llm), pytest.raises(HTTPException):
        await structure_lesson("Ester", [], "hard", "auto", lesson_format)
    prompt = str([call.args for call in llm.ainvoke.call_args_list] or llm.mock_calls)
    for field in ("matches{}", "starting_materials[], steps[]", "cm⁻¹", "correct_option_id"):
        assert field in prompt


# ---------------------------------------------------------------------------
# Manueller Import: tolerantes Parsen und deutsche Fehlerpfade
# ---------------------------------------------------------------------------
def test_parse_lesson_json_accepts_plain_object():
    assert parse_lesson_json(json.dumps(LESSON_JSON)) == LESSON_JSON


def test_parse_lesson_json_accepts_markdown_fence():
    text = "```json\n" + json.dumps(LESSON_JSON) + "\n```"
    assert parse_lesson_json(text) == LESSON_JSON


def test_parse_lesson_json_accepts_prose_around_object():
    text = "Hier ist deine Lektion:\n" + json.dumps(LESSON_JSON) + "\nViel Spaß"
    assert parse_lesson_json(text) == LESSON_JSON


@pytest.mark.parametrize("text", ["", "   ", "kein json", "[1,2]"])
def test_parse_lesson_json_rejects_with_german_message(text):
    with pytest.raises(ValueError, match="JSON"):
        parse_lesson_json(text)


def test_format_validation_errors_names_the_challenge_field():
    with pytest.raises(ValidationError) as exc:
        LessonStructure(**{**LESSON_JSON, "challenge": {"type": "quiz"}})
    lines = format_validation_errors(exc.value)
    assert any(line.startswith("Aufgabe") for line in lines)
    assert "Aufgabe, question: fehlt" in lines


def test_format_validation_errors_names_the_section_number():
    data = _combined_lesson().model_dump()
    del data["sections"][1]["challenge"]["question"]
    with pytest.raises(ValidationError) as exc:
        LessonStructure(**data)
    lines = format_validation_errors(exc.value)
    assert any(line.startswith("Abschnitt 2") for line in lines)
    assert "Abschnitt 2, Aufgabe, question: fehlt" in lines


# Manueller Import: Endpoint
# ---------------------------------------------------------------------------
def _import_body(**extra):
    return {"json_text": json.dumps(LESSON_JSON), **extra}


def test_import_saves_valid_single_lesson_as_draft(appwrite_db):
    appwrite_db.create_document.return_value = {"$id": "lesson-imp-1"}
    response = client.post("/lessons/import", json=_import_body(), headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["id"] == "lesson-imp-1"
    data = appwrite_db.create_document.call_args.kwargs["data"]
    assert data["status"] == "draft"
    assert data["topic"] == LESSON_JSON["title"]


def test_import_accepts_fenced_json(appwrite_db):
    appwrite_db.create_document.return_value = {"$id": "lesson-imp-2"}
    text = "```json\n" + json.dumps(LESSON_JSON) + "\n```"
    response = client.post("/lessons/import", json={"json_text": text}, headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_201_CREATED


def test_import_accepts_combined_lesson(appwrite_db):
    appwrite_db.create_document.return_value = {"$id": "lesson-imp-3"}
    playable = {**SORT_TASK, "groups": [{"id": "g1", "name": "Alkohol"}, {"id": "g2", "name": "Ether"}]}
    lesson = LessonStructure(
        title="Alkohole",
        category="Organic Chemistry",
        theory="Einführung.",
        lesson_type="combined",
        sections=[
            Section(title="Lesen", type="theory", content="Alkohole tragen OH."),
            Section(title="Zuordnen", type="challenge", challenge=Challenge(**playable)),
        ],
    )
    text = json.dumps(lesson.model_dump(exclude_none=True))
    response = client.post("/lessons/import", json={"json_text": text}, headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["lesson_type"] == "combined"


def test_import_schema_error_returns_422_with_paths(appwrite_db):
    broken = {k: v for k, v in LESSON_JSON["challenge"].items() if k != "question"}
    text = json.dumps({**LESSON_JSON, "challenge": broken})
    response = client.post("/lessons/import", json={"json_text": text}, headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    assert "Aufgabe" in response.json()["detail"]
    appwrite_db.create_document.assert_not_called()


def test_import_unplayable_challenge_returns_422(appwrite_db):
    text = json.dumps({**LESSON_JSON, "challenge": SORT_TASK})
    response = client.post("/lessons/import", json={"json_text": text}, headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    appwrite_db.create_document.assert_not_called()


@pytest.mark.parametrize("text", ["hallo", "[]", ""])
def test_import_not_json_returns_422(appwrite_db, text):
    response = client.post("/lessons/import", json={"json_text": text}, headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    assert isinstance(response.json()["detail"], str)
    appwrite_db.create_document.assert_not_called()


def test_import_too_large_returns_422(appwrite_db):
    response = client.post(
        "/lessons/import", json={"json_text": "x" * 200_001}, headers=ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    assert response.json()["detail"] == "Das JSON ist zu groß: höchstens 200 000 Zeichen."
    appwrite_db.create_document.assert_not_called()


def test_import_requires_admin(appwrite_db):
    response = client.post("/lessons/import", json=_import_body())
    assert response.status_code in (401, 403)
    appwrite_db.create_document.assert_not_called()


def test_import_without_appwrite_config_returns_503(appwrite_db, monkeypatch):
    monkeypatch.setattr(main, "APPWRITE_API_KEY", "")
    response = client.post("/lessons/import", json=_import_body(), headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert "nicht konfiguriert" in response.json()["detail"]
    appwrite_db.create_document.assert_not_called()


def test_import_appwrite_failure_returns_500(appwrite_db):
    appwrite_db.create_document.side_effect = RuntimeError("boom")
    response = client.post("/lessons/import", json=_import_body(), headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


# Manueller Import: Prompt
# ---------------------------------------------------------------------------
def test_prompt_endpoint_requires_admin():
    """POST /lessons/prompt ohne Admin-Header wird abgelehnt."""
    response = client.post("/lessons/prompt", json={"topic": "Ester"})
    assert response.status_code in (401, 403)


def test_prompt_single_contains_type_instructions(monkeypatch):
    """Single-Format: Prompt enthält Thema, Typ-Anweisung und JSON-Hinweis."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt",
        json={"topic": "Ester", "lesson_type": "quiz"},
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 200
    prompt = response.json()["prompt"]
    assert "Ester" in prompt
    assert main.TYPE_INSTRUCTIONS["quiz"] in prompt
    # Der Satz ist im Prompt umbrochen; Leerraum vor dem Vergleich normalisieren.
    assert "Antworte ausschließlich mit dem JSON-Objekt" in " ".join(prompt.split())


def test_prompt_combined_lists_formats(monkeypatch):
    """Combined-Format: Prompt enthält beide gewählten Typ-Anweisungen."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt",
        json={
            "topic": "Ester",
            "lesson_format": "combined",
            "formats": ["quiz", "tutorial"],
        },
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 200
    prompt = response.json()["prompt"]
    assert main.TYPE_INSTRUCTIONS["quiz"] in prompt
    assert main.TYPE_INSTRUCTIONS["tutorial"] in prompt
    assert "combined" in prompt


def test_prompt_with_source_text(monkeypatch):
    """Quelltext wird angehängt; der Hinweis auf gescrapte Daten entfällt."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt",
        json={"topic": "Ester", "source_text": "Quelle XYZ"},
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 200
    prompt = response.json()["prompt"]
    assert "Quelle XYZ" in prompt
    assert "gescrapten" not in prompt


def test_prompt_contains_olympiad_audience(monkeypatch):
    """Zielgruppenzeile steht immer im Prompt, auch ohne Lernziele."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt", json={"topic": "Ester"}, headers=ADMIN_HEADERS
    )
    assert response.status_code == 200
    prompt = response.json()["prompt"]
    assert (
        "Zielgruppe: Schülerinnen und Schüler in der Vorbereitung auf die "
        "Chemie-Olympiade (IChO-Auswahlverfahren)."
    ) in prompt
    assert "Lernziele:" not in prompt


def test_prompt_lists_learning_goals(monkeypatch):
    """Lernziele werden als Aufzählungsblock im Prompt ausgegeben."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt",
        json={
            "topic": "Ester",
            "learning_goals": ["SN1 und SN2 unterscheiden", "Stereochemie vorhersagen"],
        },
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 200
    prompt = response.json()["prompt"]
    assert (
        "Lernziele:\n- SN1 und SN2 unterscheiden\n- Stereochemie vorhersagen"
    ) in prompt


def test_prompt_learning_goals_precede_source_text(monkeypatch):
    """Lernziele stehen vor dem Quelltext-Block."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt",
        json={
            "topic": "Ester",
            "learning_goals": ["Stereochemie vorhersagen"],
            "source_text": "Quelle XYZ",
        },
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 200
    prompt = response.json()["prompt"]
    assert prompt.index("Lernziele:") < prompt.index("Quelltext:")


def test_prompt_rejects_too_many_learning_goals(monkeypatch):
    """Mehr als 10 Lernziele ergeben 422."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt",
        json={"topic": "Ester", "learning_goals": [f"Ziel {i}" for i in range(11)]},
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 422


def test_prompt_rejects_overlong_learning_goal(monkeypatch):
    """Ein Lernziel mit mehr als 300 Zeichen ergibt 422."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt",
        json={"topic": "Ester", "learning_goals": ["x" * 301]},
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 422


def test_prompt_needs_no_llm_key(monkeypatch):
    """Ohne LLM-Key funktioniert der Prompt-Endpoint weiterhin."""
    monkeypatch.setattr(main, "LLM_API_KEY", "")
    response = client.post(
        "/lessons/prompt", json={"topic": "Ester"}, headers=ADMIN_HEADERS
    )
    assert response.status_code == 200


def test_lesson_system_prompt_default_source_hint_unchanged():
    """Der Standard-Hinweis reproduziert den bisherigen Prompt-Text."""
    prompt = main._lesson_system_prompt("Ester", "medium", "quiz", "single", None)
    assert "aus den gescrapten\nRohdaten" in prompt


# ---------------------------------------------------------------------------
# Appwrite-SDK-Dokumente werden flach gelesen (_sdk_to_dict)
# ---------------------------------------------------------------------------
from appwrite.models.document import Document  # noqa: E402
from appwrite.models.document_list import DocumentList  # noqa: E402


def _sdk_document_response(**fields):
    """Antwort-Dict eines Appwrite-Dokuments mit Systemfeldern und eigenen Feldern."""
    response = {
        "$id": "doc-1",
        "$sequence": "1",
        "$collectionId": "lessons",
        "$databaseId": "chemvibe",
        "$createdAt": "2026-12-29T10:00:00+00:00",
        "$updatedAt": "2026-12-29T10:00:00+00:00",
        "$permissions": [],
    }
    response.update(fields)
    return response


def _sdk_document(**fields):
    """Echtes SDK-Modell `Document` mit den übergebenen eigenen Feldern."""
    return Document.with_data(_sdk_document_response(**fields), dict)


def test_sdk_to_dict_flattens_document():
    result = main._sdk_to_dict(_sdk_document(title="T", challenge="{}"))
    assert result["title"] == "T"
    assert result["challenge"] == "{}"
    assert result["$id"] == "doc-1"
    assert "data" not in result


def test_sdk_to_dict_flattens_document_list():
    document_list = DocumentList.with_data(
        {"total": 1, "documents": [_sdk_document_response(title="T")]}, dict
    )
    result = main._sdk_to_dict(document_list)
    assert result["documents"][0]["title"] == "T"
    assert "data" not in result["documents"][0]


def test_sdk_to_dict_keeps_plain_data_key():
    """Ein Attribut namens `data` ohne `$id` bleibt unangetastet."""
    assert main._sdk_to_dict({"data": {"a": 1}}) == {"data": {"a": 1}}


def test_publish_lesson_reads_sdk_document(appwrite_db):
    lesson = _sdk_document(
        title="Ester",
        challenge=json.dumps(LESSON_JSON["challenge"]),
        status="draft",
    )
    appwrite_db.get_document.return_value = lesson
    appwrite_db.update_document.return_value = _sdk_document(status="published")

    response = client.post("/lessons/doc-1/publish", headers=ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["status"] == "published"


def test_complete_lesson_keeps_progress_with_sdk_documents(appwrite_db):
    """Mit echten SDK-Dokumenten bleibt der bisherige Fortschritt erhalten."""
    profile = _sdk_document_response(
        user_id="test-admin-user",
        completed_lessons=json.dumps([{"lessonId": "alt", "xpEarned": 30}]),
        xp=30,
        level=1,
        streak=1,
        hearts=3,
        last_heart_regen=None,
        last_lesson_date=None,
    )
    appwrite_db.list_documents.return_value = DocumentList.with_data(
        {"total": 1, "documents": [profile]}, dict
    )
    appwrite_db.get_document.side_effect = AppwriteException("lesson not found")
    appwrite_db.update_document.return_value = _sdk_document()

    response = client.post(
        "/lessons/complete",
        json={"lesson_id": "neu", "hearts_remaining": 3},
        headers=APPWRITE_ADMIN_HEADERS,
    )

    assert response.status_code == status.HTTP_200_OK
    data = appwrite_db.update_document.call_args.kwargs["data"]
    lesson_ids = {entry["lessonId"] for entry in json.loads(data["completed_lessons"])}
    assert lesson_ids == {"alt", "neu"}
    assert data["xp"] == 30 + main.DEFAULT_XP_REWARD


# ---------------------------------------------------------------------------
# Profil: Fortschritt schreibt nur das Backend
# ---------------------------------------------------------------------------
def _minutes_ago(minutes):
    return (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()


def _stored(appwrite_db):
    return appwrite_db.update_document.call_args.kwargs["data"]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("post", "/profile"),
        ("post", "/profile/hearts/lose"),
        ("post", "/profile/hearts/refill"),
        ("post", "/profile/reset"),
        ("patch", "/profile/settings"),
        ("post", "/daily"),
        ("post", "/practice"),
        ("post", "/account/delete"),
    ],
)
def test_profile_endpoints_require_session(appwrite_db, method, path):
    response = client.request(method, path, json={})
    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    appwrite_db.update_document.assert_not_called()


def test_ensure_profile_creates_read_only_document(appwrite_db):
    appwrite_db.list_documents.return_value = {"documents": []}
    appwrite_db.create_document.return_value = {"$id": "new", "xp": 0}

    response = client.post(
        "/profile", json={"xp": 9999, "user_id": "other"}, headers=APPWRITE_ADMIN_HEADERS
    )

    assert response.status_code == status.HTTP_200_OK
    kwargs = appwrite_db.create_document.call_args.kwargs
    assert kwargs["data"]["user_id"] == "test-admin-user"
    assert kwargs["data"]["xp"] == 0
    assert kwargs["permissions"] == ['read("user:test-admin-user")']


def test_ensure_profile_returns_existing(appwrite_db):
    appwrite_db.list_documents.return_value = {"documents": [_profile_with_hearts(xp=70)]}
    response = client.post("/profile", headers=APPWRITE_ADMIN_HEADERS)
    assert response.json()["xp"] == 70
    appwrite_db.create_document.assert_not_called()
    appwrite_db.update_document.assert_not_called()


def test_complete_lesson_creates_missing_profile(appwrite_db):
    """Scheitert das Anlegen bei der Registrierung, zählt die erste Lektion trotzdem."""
    appwrite_db.list_documents.return_value = {"documents": []}
    appwrite_db.create_document.return_value = {"$id": "new", **main.FRESH_PROGRESS}
    response = client.post(
        "/lessons/complete", json={"lesson_id": "demo-1"}, headers=APPWRITE_ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_200_OK
    assert appwrite_db.update_document.call_args.kwargs["document_id"] == "new"
    assert _stored(appwrite_db)["xp"] == main.DEFAULT_XP_REWARD


def test_lose_heart_creates_missing_profile(appwrite_db):
    appwrite_db.list_documents.return_value = {"documents": []}
    appwrite_db.create_document.return_value = {"$id": "new", **main.FRESH_PROGRESS}
    response = client.post("/profile/hearts/lose", headers=APPWRITE_ADMIN_HEADERS)
    assert response.json()["hearts"] == main.MAX_HEARTS - 1


def test_ensure_profile_uses_profile_created_meanwhile(appwrite_db):
    """Zwei Prozesse legen gleichzeitig an: Der zweite nimmt das Profil des ersten."""
    appwrite_db.list_documents.side_effect = [
        {"documents": []},
        {"documents": [_profile_with_hearts(xp=70)]},
    ]
    appwrite_db.create_document.side_effect = AppwriteException("exists", 409)
    response = client.post("/profile", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["xp"] == 70


@pytest.mark.parametrize(("hearts", "expected"), [(3, 2), (1, 0), (0, 0)])
def test_lose_heart(appwrite_db, hearts, expected):
    since = None if hearts == 3 else _minutes_ago(5)
    appwrite_db.list_documents.return_value = {
        "documents": [_profile_with_hearts(hearts=hearts, last_heart_regen=since)]
    }
    response = client.post("/profile/hearts/lose", headers=APPWRITE_ADMIN_HEADERS)
    assert response.json()["hearts"] == expected
    assert _stored(appwrite_db)["hearts"] == expected
    assert _stored(appwrite_db)["last_heart_regen"] == (since or ANY)
    assert _stored(appwrite_db)["last_heart_regen"] is not None


@pytest.mark.parametrize(
    ("hearts", "minutes", "expected"), [(1, 31, 2), (0, 65, 2), (1, 300, 3), (2, 29.5, 3)]
)
def test_refill_hearts(appwrite_db, hearts, minutes, expected):
    appwrite_db.list_documents.return_value = {
        "documents": [
            _profile_with_hearts(hearts=hearts, last_heart_regen=_minutes_ago(minutes))
        ]
    }
    response = client.post("/profile/hearts/refill", headers=APPWRITE_ADMIN_HEADERS)
    assert response.json()["hearts"] == expected
    assert (_stored(appwrite_db)["last_heart_regen"] is None) == (expected == 3)


def test_refill_hearts_waits_until_due(appwrite_db):
    appwrite_db.list_documents.return_value = {
        "documents": [_profile_with_hearts(hearts=1, last_heart_regen=_minutes_ago(20))]
    }
    response = client.post("/profile/hearts/refill", headers=APPWRITE_ADMIN_HEADERS)
    assert response.json()["hearts"] == 1
    appwrite_db.update_document.assert_not_called()


def test_reset_progress(appwrite_db):
    appwrite_db.list_documents.side_effect = [
        {"documents": [{"$id": "v1"}]},
        {"documents": []},
        {"documents": [_profile_with_hearts(xp=500, streak=4, level=6, hearts=0)]},
    ]
    response = client.post("/profile/reset", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    deleted = appwrite_db.delete_document.call_args.kwargs
    assert (deleted["collection_id"], deleted["document_id"]) == ("attempts", "v1")
    assert _stored(appwrite_db) == main.FRESH_PROGRESS


def _day(offset=0):
    return (datetime.now(timezone.utc).date() + timedelta(days=offset)).isoformat()


QUIZ = {
    "type": "quiz",
    "question": "?",
    "options": [{"id": "a", "text": "A"}, {"id": "b", "text": "B"}],
    "correct_option_id": "b",
}


def _daily_setup(appwrite_db, challenge=None, **profile):
    fields = {"completed_lessons": json.dumps([{"lessonId": "l1"}]), **profile}
    appwrite_db.list_documents.return_value = {"documents": [_profile_with_hearts(**fields)]}
    sections = [{"type": "theory", "content": "x"}, {"type": "challenge", "challenge": QUIZ}]
    appwrite_db.get_document.return_value = {
        "$id": "l1",
        "status": "published",
        "challenge": json.dumps(challenge or {"type": "combined", "sections": sections}),
    }


def _answer(option="b", section=1, lesson="l1"):
    return client.post(
        "/daily",
        json={"lesson_id": lesson, "section": section, "option_id": option},
        headers=APPWRITE_ADMIN_HEADERS,
    )


@pytest.mark.parametrize(("option", "xp", "level"), [("b", 105, 2), ("a", 95, 1)])
def test_daily_counts_for_streak_and_pays_when_right(appwrite_db, option, xp, level):
    old = json.dumps({"date": _day(-1), "seen": {"l0:2": _day(-1)}})
    _daily_setup(appwrite_db, xp=95, streak=4, last_lesson_date=_day(-1), daily=old, hearts=1)
    response = _answer(option)
    assert response.status_code == status.HTTP_200_OK
    stored = _stored(appwrite_db)
    assert (stored["xp"], stored["level"], stored["streak"]) == (xp, level, 5)
    assert stored["last_lesson_date"] == _day()
    assert "hearts" not in stored
    assert json.loads(stored["daily"]) == {
        "date": _day(),
        "lessonId": "l1",
        "section": 1,
        "optionId": option,
        "correct": option == "b",
        "xp": 10 if option == "b" else 0,
        "seen": {"l0:2": _day(-1), "l1:1": _day()},
    }


def test_daily_counts_once_a_day(appwrite_db):
    _daily_setup(appwrite_db, xp=20, daily=json.dumps({"date": _day(), "correct": False}))
    response = _answer()
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["xp"] == 20
    appwrite_db.update_document.assert_not_called()


def test_daily_accepts_single_task_lesson_and_broken_state(appwrite_db):
    _daily_setup(appwrite_db, challenge=QUIZ, daily="kaputt")
    assert _answer(section=None).status_code == status.HTTP_200_OK
    assert json.loads(_stored(appwrite_db)["daily"])["seen"] == {"l1:-": _day()}


def test_daily_forgets_the_oldest_questions(appwrite_db):
    old = {f"l{i}:0": _day(-300 + i) for i in range(250)}
    _daily_setup(appwrite_db, daily=json.dumps({"date": _day(-1), "seen": old}))
    _answer()
    seen = json.loads(_stored(appwrite_db)["daily"])["seen"]
    assert len(seen) == main.MAX_DAILY_SEEN
    assert seen["l1:1"] == _day()
    assert "l50:0" not in seen and "l51:0" in seen


def test_daily_needs_a_finished_lesson(appwrite_db):
    _daily_setup(appwrite_db, completed_lessons="[]")
    assert _answer().status_code == status.HTTP_400_BAD_REQUEST
    appwrite_db.update_document.assert_not_called()


@pytest.mark.parametrize("section", [0, 9, None])
def test_daily_needs_a_question(appwrite_db, section):
    _daily_setup(appwrite_db)
    assert _answer(section=section).status_code == status.HTTP_400_BAD_REQUEST


def test_daily_unknown_lesson(appwrite_db):
    _daily_setup(appwrite_db)
    appwrite_db.get_document.side_effect = AppwriteException("weg", 404)
    assert _answer().status_code == status.HTTP_404_NOT_FOUND


def _practice(appwrite_db, answers, **profile):
    appwrite_db.list_documents.return_value = {"documents": [_profile_with_hearts(**profile)]}
    return client.post(
        "/practice", json={"answers": answers}, headers=APPWRITE_ADMIN_HEADERS
    )


def test_practice_wrong_then_right_keeps_the_last_answer(appwrite_db):
    answers = [
        {"lesson_id": "l1", "section": 1, "correct": False},
        {"lesson_id": "l1", "section": 1, "correct": True},
    ]
    response = _practice(appwrite_db, answers)
    assert response.status_code == status.HTTP_200_OK
    stored = json.loads(_stored(appwrite_db)["practice"])
    assert stored == {"l1:1": {"at": _day(), "wrong": False}}


def test_practice_without_section_keeps_other_entries(appwrite_db):
    old = json.dumps({"l1:1": {"at": _day(-2), "wrong": True}})
    _practice(appwrite_db, [{"lesson_id": "l1", "section": None, "correct": False}], practice=old)
    assert json.loads(_stored(appwrite_db)["practice"]) == {
        "l1:1": {"at": _day(-2), "wrong": True},
        "l1:-": {"at": _day(), "wrong": True},
    }


def test_practice_stores_only_practice(appwrite_db):
    _practice(appwrite_db, [{"lesson_id": "l1", "section": 0, "correct": True}], xp=50, hearts=1)
    assert set(_stored(appwrite_db)) == {"practice"}


def test_practice_broken_state_counts_as_empty(appwrite_db):
    _practice(appwrite_db, [{"lesson_id": "l1", "section": 0, "correct": False}], practice="kaputt")
    assert list(json.loads(_stored(appwrite_db)["practice"])) == ["l1:0"]


def test_practice_keeps_all_wrong_answers_when_full(appwrite_db):
    # Die Fehler sind die ältesten: Nur die richtigen dürfen beim Kürzen fallen.
    stored = {f"w{i}:0": {"at": _day(-400 + i), "wrong": True} for i in range(10)}
    stored.update({f"r{i}:0": {"at": _day(-180 + i), "wrong": False} for i in range(180)})
    response = _practice(
        appwrite_db,
        [{"lesson_id": "r179", "section": 0, "correct": True}],
        practice=json.dumps(stored),
    )
    assert response.status_code == status.HTTP_200_OK
    kept = json.loads(_stored(appwrite_db)["practice"])
    assert len(kept) == main.MAX_PRACTICE
    assert all(f"w{i}:0" in kept for i in range(10))
    assert "r0:0" not in kept and "r179:0" in kept


def test_practice_full_list_fits_the_text_field(appwrite_db):
    # Das Textfeld hat höchstens 16383 Zeichen.
    long_id = "x" * 36
    stored = {f"{long_id}{i}:999": {"at": _day(-i), "wrong": i % 2 == 0} for i in range(179)}
    response = _practice(
        appwrite_db,
        [{"lesson_id": long_id, "section": 999, "correct": False}],
        practice=json.dumps(stored),
    )
    assert response.status_code == status.HTTP_200_OK
    text = _stored(appwrite_db)["practice"]
    assert len(json.loads(text)) == main.MAX_PRACTICE
    assert len(text) < 16383


@pytest.mark.parametrize(
    "answers",
    [
        [],
        [{"lesson_id": "l1", "section": 0, "correct": True}] * 21,
        [{"lesson_id": "", "section": 0, "correct": True}],
        [{"lesson_id": "l1", "section": -1, "correct": True}],
        [{"lesson_id": "x" * 37, "section": 0, "correct": True}],
        [{"lesson_id": "ü" * 36, "section": 0, "correct": True}],
        [{"lesson_id": "l1", "section": 1000, "correct": True}],
    ],
)
def test_practice_rejects_invalid_answers(appwrite_db, answers):
    response = _practice(appwrite_db, answers)
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    appwrite_db.update_document.assert_not_called()


def test_reset_clears_practice(appwrite_db):
    practice = json.dumps({"l1:0": {"at": _day(), "wrong": True}})
    appwrite_db.list_documents.side_effect = [
        {"documents": []},
        {"documents": [_profile_with_hearts(practice=practice)]},
    ]
    response = client.post("/profile/reset", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_200_OK
    assert _stored(appwrite_db) == {**main.FRESH_PROGRESS, "practice": None}
    assert "practice" not in main.FRESH_PROGRESS


@pytest.mark.parametrize(("last", "streak"), [(-1, 5), (0, 4), (-3, 1)])
def test_repeated_lesson_counts_for_streak(appwrite_db, last, streak):
    """Eine Wiederholung zählt für den Tag, gibt aber keine XP."""
    _daily_setup(appwrite_db, xp=30, streak=4, last_lesson_date=_day(last))
    response = client.post(
        "/lessons/complete", json={"lesson_id": "l1"}, headers=APPWRITE_ADMIN_HEADERS
    )
    assert (response.json()["streak"], response.json()["xp"]) == (streak, 30)


def test_profile_settings_change_nothing_else(appwrite_db):
    appwrite_db.list_documents.return_value = {
        "documents": [_profile_with_hearts(settings='{"sound": true, "language": "de"}')]
    }
    response = client.patch(
        "/profile/settings",
        json={"sound": False, "xp": 9999, "is_admin": True},
        headers=APPWRITE_ADMIN_HEADERS,
    )
    assert response.status_code == status.HTTP_200_OK
    stored = _stored(appwrite_db)
    assert set(stored) == {"settings"}
    assert json.loads(stored["settings"]) == {"sound": False, "language": "de"}


def test_profile_appwrite_error_returns_502(appwrite_db):
    appwrite_db.list_documents.side_effect = RuntimeError("secret detail")
    response = client.post("/profile/reset", headers=APPWRITE_ADMIN_HEADERS)
    assert response.status_code == status.HTTP_502_BAD_GATEWAY
    assert "secret" not in response.text


def test_complete_lesson_cannot_raise_hearts(appwrite_db):
    since = _minutes_ago(5)
    appwrite_db.list_documents.return_value = {
        "documents": [_profile_with_hearts(hearts=1, last_heart_regen=since)]
    }
    appwrite_db.get_document.return_value = {"status": "published", "challenge": "{}"}
    response = client.post(
        "/lessons/complete",
        json={"lesson_id": "lesson-1", "hearts_remaining": 3},
        headers=APPWRITE_ADMIN_HEADERS,
    )
    assert response.status_code == status.HTTP_200_OK
    assert _stored(appwrite_db)["hearts"] == 1
    assert _stored(appwrite_db)["last_heart_regen"] == since


@pytest.mark.parametrize("code", [400, 404])
def test_complete_lesson_rejects_unknown_lesson(appwrite_db, code):
    appwrite_db.list_documents.return_value = {"documents": [_profile_with_hearts()]}
    appwrite_db.get_document.side_effect = AppwriteException("unknown", code)
    response = client.post(
        "/lessons/complete", json={"lesson_id": "nope"}, headers=APPWRITE_ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND
    appwrite_db.update_document.assert_not_called()


def test_complete_lesson_rejects_draft(appwrite_db):
    appwrite_db.list_documents.return_value = {"documents": [_profile_with_hearts()]}
    appwrite_db.get_document.return_value = {"status": "draft", "challenge": "{}"}
    response = client.post(
        "/lessons/complete", json={"lesson_id": "draft"}, headers=APPWRITE_ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND
    appwrite_db.update_document.assert_not_called()


def test_complete_builtin_lesson_needs_no_document(appwrite_db):
    appwrite_db.list_documents.return_value = {"documents": [_profile_with_hearts()]}
    response = client.post(
        "/lessons/complete", json={"lesson_id": "demo-1"}, headers=APPWRITE_ADMIN_HEADERS
    )
    assert response.status_code == status.HTTP_200_OK
    assert _stored(appwrite_db)["xp"] == main.DEFAULT_XP_REWARD
    appwrite_db.get_document.assert_not_called()


# ---------------------------------------------------------------------------
# Account löschen
# ---------------------------------------------------------------------------
@pytest.fixture
def account_deletion(appwrite_db):
    """Zeichnet alle Appwrite-Aufrufe in ihrer Reihenfolge auf."""
    calls = MagicMock()
    calls.attach_mock(appwrite_db, "db")
    account = {"$id": "test-admin-user", "email": "a@example.com"}
    with (
        patch("main.get_users", return_value=calls.users),
        patch("main.Account.get", return_value=account),
        patch("main.Account.create_email_password_session", calls.login),
    ):
        yield calls


def _delete_account(password="geheim123"):
    return client.post(
        "/account/delete", json={"password": password}, headers=APPWRITE_ADMIN_HEADERS
    )


def test_delete_account_removes_all_data_then_account(account_deletion):
    account_deletion.db.list_documents.side_effect = [
        {"documents": [{"$id": f"v{i}"} for i in range(100)]},
        {"documents": [{"$id": "v100"}]},
        {"documents": []},
        {"documents": [{"$id": "p1"}, {"$id": "p2"}]},
        {"documents": []},
    ]
    response = _delete_account()
    assert response.status_code == status.HTTP_200_OK
    assert account_deletion.login.call_args.kwargs["email"] == "a@example.com"
    queries = account_deletion.db.list_documents.call_args.kwargs["queries"]
    assert AppwriteQuery.equal("user_id", "test-admin-user") in queries
    deleted = [
        (entry.kwargs["collection_id"], entry.kwargs["document_id"])
        for entry in account_deletion.db.delete_document.call_args_list
    ]
    assert deleted[:101] == [("attempts", f"v{i}") for i in range(101)]
    profiles = main.APPWRITE_PROFILES_COLLECTION_ID
    assert deleted[101:] == [(profiles, "p1"), (profiles, "p2")]
    assert account_deletion.mock_calls[-1] == call.users.delete(user_id="test-admin-user")


@pytest.mark.parametrize(
    ("code", "kind", "expected"),
    [
        (401, "user_invalid_credentials", 403),
        (400, "general_argument_invalid", 403),
        (429, "general_rate_limit_exceeded", 429),
        (500, "general_unknown", 502),
    ],
)
def test_delete_account_needs_the_password(account_deletion, code, kind, expected):
    account_deletion.login.side_effect = AppwriteException("secret detail", code, kind)
    response = _delete_account("falsch123")
    assert response.status_code == expected
    assert "secret" not in response.text
    account_deletion.db.delete_document.assert_not_called()
    account_deletion.users.delete.assert_not_called()


def test_delete_account_keeps_progress_without_users_scope(account_deletion):
    account_deletion.users.update_status.side_effect = AppwriteException(
        "missing scope", 401, "general_unauthorized_scope"
    )
    assert _delete_account().status_code == status.HTTP_502_BAD_GATEWAY
    account_deletion.db.delete_document.assert_not_called()


def test_delete_account_keeps_account_if_profiles_remain(account_deletion):
    account_deletion.db.list_documents.return_value = {"documents": [{"$id": "p1"}]}
    account_deletion.db.delete_document.side_effect = RuntimeError("down")
    assert _delete_account().status_code == status.HTTP_502_BAD_GATEWAY
    account_deletion.users.delete.assert_not_called()
