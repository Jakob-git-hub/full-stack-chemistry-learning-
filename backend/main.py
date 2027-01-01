"""
ChemVibe Backend – Lektionen- & Aufgaben-Generator
FastAPI + LangChain + Appwrite

Architektur (Spider-basierter Workflow):
1. Scrapy-Spider scrape't Chemie-Seiten (kein Zyte nötig)
2. Spider POSTet gescrapte Items an /scraped-data
3. LangChain LLM strukturiert die Rohdaten in eine JSON-Lektion
   (title, category, theory, challenge mit Molekül-Puzzle für den React-Baukasten)
4. Appwrite Python SDK speichert die Lektion als status: "draft"

Alle API-Schlüssel und Konfigurationen über os.getenv().
"""

import asyncio
import hmac
import ipaddress
import json
import logging
import os
import re
import socket
import subprocess
import tempfile
import time
import uuid
from pathlib import Path
from urllib.parse import quote
from collections.abc import Callable
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Any, Literal, Optional

from dotenv import load_dotenv
from pydantic import ValidationError

import httpx
from appwrite.client import Client
from appwrite.exception import AppwriteException
from appwrite.id import ID
from appwrite.permission import Permission
from appwrite.query import Query as AppwriteQuery
from appwrite.role import Role
from appwrite.services.account import Account
from appwrite.services.databases import Databases
from appwrite.services.users import Users
from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.output_parsers import StrOutputParser

# LangChain imports
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field, model_validator

load_dotenv()

logger = logging.getLogger("chemvibe.security")

# ---------------------------------------------------------------------------
# App-wide, reusable httpx client (TCP connection pooling)
# ---------------------------------------------------------------------------
# Ein einzelner httpx.AsyncClient, der über alle Requests hinweg wiederverwendet
# wird. Das vermeidet das wiederholte Auf- und Abbauen von TCP-/TLS-Verbindungen
# (besonders wichtig für die vielen parallelen Zyte-Abfrufe in fetch_with_zyte).
# Der Client wird im FastAPI-Lifespan initialisiert und bei Shutdown sauber geschlossen.
httpx_client: Optional[httpx.AsyncClient] = None


def _validate_required_config() -> list[str]:
    """Prüft, ob alle für den Produktionsbetrieb erforderlichen Konfigurationswerte gesetzt sind.

    Gibt eine Liste fehlender/ungültiger Konfigurationswerte zurück (leer = alles OK).
    """
    missing: list[str] = []
    if not APPWRITE_PROJECT_ID:
        missing.append("APPWRITE_PROJECT_ID")
    if not APPWRITE_API_KEY:
        missing.append("APPWRITE_API_KEY")
    if not APPWRITE_DATABASE_ID:
        missing.append("APPWRITE_DATABASE_ID")
    if not APPWRITE_COLLECTION_ID:
        missing.append("APPWRITE_COLLECTION_ID")
    if not APPWRITE_PROFILES_COLLECTION_ID:
        missing.append("APPWRITE_PROFILES_COLLECTION_ID")
    if not ZYTE_API_KEY:
        missing.append("ZYTE_API_KEY")
    if not LLM_API_KEY:
        missing.append("LLM_API_KEY")
    return missing


@asynccontextmanager
async def app_lifespan(app: FastAPI):
    """FastAPI-Lifespan: initialisiert den gemeinsamen httpx.Client beim Start
    und schließt ihn sauber beim Herunterfahren. Validiert bei Start die
    erforderliche Konfiguration und warnt bei fehlenden Werten."""
    global httpx_client

    missing = _validate_required_config()
    if missing:
        logger.warning(
            "Production config unvollständig – folgende Werte fehlen in .env: %s. "
            "Login/Dashboard funktionieren eventuell, Lektions-Generierung schlägt fehl. "
            "Siehe backend/.env.example für die vollständige Liste.",
            ", ".join(missing),
        )
    else:
        logger.info("Alle erforderlichen Konfigurationswerte sind gesetzt.")

    httpx_client = httpx.AsyncClient(timeout=60.0)
    try:
        yield
    finally:
        await httpx_client.aclose()
        httpx_client = None

# ---------------------------------------------------------------------------
# Environment configuration
# ---------------------------------------------------------------------------
APPWRITE_ENDPOINT = os.getenv("APPWRITE_ENDPOINT", "https://fra.cloud.appwrite.io/v1")
APPWRITE_PROJECT_ID = os.getenv("APPWRITE_PROJECT_ID", "")
APPWRITE_API_KEY = os.getenv("APPWRITE_API_KEY", "")
APPWRITE_DATABASE_ID = os.getenv("APPWRITE_DATABASE_ID", "6ae347430032fa3b3d1a")
APPWRITE_COLLECTION_ID = os.getenv("APPWRITE_COLLECTION_ID", "6ae34795003d2e6b65ff")
APPWRITE_PROFILES_COLLECTION_ID = os.getenv(
    "APPWRITE_PROFILES_COLLECTION_ID", "6ae3491c0021a86ab1b0"
)

ZYTE_API_KEY = os.getenv("ZYTE_API_KEY", "")
ZYTE_API_URL = os.getenv("ZYTE_API_URL", "https://api.zyte.com/v1/extract")

LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_API_URL = os.getenv("LLM_API_URL", "https://integrate.api.nvidia.com/v1")
LLM_MODEL = os.getenv("LLM_MODEL", "nvidia/nemotron-3.5-super-49b-v1")

ALLOWED_ORIGINS_RAW = os.getenv("ALLOWED_ORIGINS", "*")
ALLOWED_ORIGINS = [o.strip() for o in ALLOWED_ORIGINS_RAW.split(",") if o.strip()] or ["*"]

# ---------------------------------------------------------------------------
# Authentication / authorization configuration
# ---------------------------------------------------------------------------
# Other admin-facing backend endpoints use this API key.
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", "")
# Appwrite label that marks an account as admin (Auth > Users > Labels).
ADMIN_LABEL = "admin"
# Appwrite user IDs that are admins without the label.
APPWRITE_ADMIN_USER_IDS = {
    user_id.strip()
    for user_id in os.getenv("ADMIN_USER_IDS", "").split(",")
    if user_id.strip()
}
# The Zyte spider ingestion endpoint requires this key.
SPIDER_API_KEY = os.getenv("SPIDER_API_KEY", "")

# ---------------------------------------------------------------------------
# Rate limiting configuration (simple in-memory sliding window)
# ---------------------------------------------------------------------------
# Pro Adresse, nicht pro Person: Eine Schulklasse teilt sich oft eine Adresse.
RATE_LIMIT_REQUESTS = int(os.getenv("RATE_LIMIT_REQUESTS", "300"))  # requests per window
RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "60"))
# Cap the number of distinct IPs tracked in memory so the dict cannot grow
# unboundedly under a flood of unique client addresses.
MAX_TRACKED_IPS = int(os.getenv("MAX_TRACKED_IPS", "10000"))
# Obergrenze für die von der LLM geplanten URLs, damit der Zyte-Fan-out
# (jeder URL ein kostenpflichtiger Request) nicht unbegrenzt wachsen kann.
MAX_PLANNED_URLS = int(os.getenv("MAX_PLANNED_URLS", "5"))
# Obergrenze für die Item-Anzahl pro /scraped-data-Aufruf (422 darüber).
MAX_INGEST_ITEMS = int(os.getenv("MAX_INGEST_ITEMS", "100"))
# Comma-separated list of trusted reverse-proxy IPs. X-Forwarded-For is only
# honored when the direct peer is one of these; otherwise the header is
# ignored so clients cannot spoof their address. Empty (default) = trust none.
# Auf Heroku ist das nicht nötig, siehe ON_HEROKU.
TRUSTED_PROXY_IPS = {
    ip.strip()
    for ip in os.getenv("TRUSTED_PROXY_IPS", "").split(",")
    if ip.strip()
}
# Heroku setzt DYNO in jedem Dyno. Dort kommt jede Anfrage über den Router, und der
# hängt die Adresse des Clients als letzten Eintrag an X-Forwarded-For an.
ON_HEROKU = bool(os.getenv("DYNO"))
_rate_limit_state: dict[str, list[float]] = {}
# Per-user Locks, um die kritische Sektion in /lessons/complete zu serialisieren
# und doppelte Einträge bei gleichzeitigen Abschlüssen derselben Lektion zu vermeiden.
_completion_locks: dict[str, asyncio.Lock] = {}


def _get_completion_lock(user_id: str) -> asyncio.Lock:
    """Gibt (oder erstellt bei Bedarf) einen per-user Lock für Lesson-Completion."""
    if user_id not in _completion_locks:
        _completion_locks[user_id] = asyncio.Lock()
    return _completion_locks[user_id]


def _client_ip(request: Request) -> str:
    """Client IP for rate limiting.

    Uses the direct TCP peer (request.client.host). The X-Forwarded-For
    header is only trusted when the peer is a configured trusted proxy
    (TRUSTED_PROXY_IPS); the left-most forwarded entry is then used.
    On Heroku the last entry is used, which the router itself appends.
    Falls back to "unknown" when there is no peer info.
    """
    peer = request.client.host if request.client else None
    if ON_HEROKU:
        candidate = ",".join(request.headers.getlist("x-forwarded-for")).split(",")[-1].strip()
        try:
            return str(ipaddress.ip_address(candidate))
        except ValueError:
            return peer or "unknown"
    if peer and peer in TRUSTED_PROXY_IPS:
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            candidate = forwarded_for.split(",")[0].strip()
            try:
                ipaddress.ip_address(candidate)
            except ValueError:
                return peer
            return candidate
    return peer or "unknown"


def rate_limit_exceeded(request: Request) -> bool:
    """Return True if the client has exceeded the rate limit, recording the hit."""
    now = time.time()
    window_start = now - RATE_LIMIT_WINDOW_SECONDS
    ip = _client_ip(request)

    # Proactively evict entries whose latest hit is outside the window so the
    # tracking dict stays bounded even under a flood of unique client addresses.
    for k in list(_rate_limit_state.keys()):
        hits_k = _rate_limit_state[k]
        if not hits_k or all(t <= window_start for t in hits_k):
            del _rate_limit_state[k]

    # Hard cap on distinct IPs: evict the least-recently tracked IP (excluding the
    # current client) when the cap would be exceeded.
    if ip not in _rate_limit_state and len(_rate_limit_state) >= MAX_TRACKED_IPS:
        oldest = min(
            _rate_limit_state.items(),
            key=lambda kv: kv[1][-1] if kv[1] else 0,
        )[0]
        del _rate_limit_state[oldest]

    hits = [t for t in _rate_limit_state.get(ip, []) if t > window_start]
    if len(hits) >= RATE_LIMIT_REQUESTS:
        _rate_limit_state[ip] = hits
        return True
    hits.append(now)
    _rate_limit_state[ip] = hits
    return False


# ---------------------------------------------------------------------------
# Authentication dependencies
# ---------------------------------------------------------------------------
def get_authenticated_appwrite_user(
    x_appwrite_jwt: str | None = Header(None),
) -> dict[str, Any]:
    """Validate an Appwrite JWT and return the authenticated account."""
    if not x_appwrite_jwt:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Appwrite session required",
        )
    if not APPWRITE_PROJECT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Appwrite is not configured",
        )

    session_client = Client()
    session_client.set_endpoint(APPWRITE_ENDPOINT)
    session_client.set_project(APPWRITE_PROJECT_ID)
    session_client.set_jwt(x_appwrite_jwt)
    try:
        user = Account(session_client).get()
        return _sdk_to_dict(user)  # type: ignore[return-value]
    except AppwriteException:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Appwrite session",
        ) from None


async def require_admin_api_key(x_admin_api_key: Optional[str] = Header(None)) -> None:
    """Protect admin-facing mutating endpoints with ADMIN_API_KEY.

    When ADMIN_API_KEY is not configured, the endpoint is unavailable (503)
    rather than failing open. This prevents accidental unauthenticated access
    when the key is missing in production.
    """
    if not ADMIN_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin API key not configured",
        )
    if not x_admin_api_key or not _constant_time_compare(x_admin_api_key, ADMIN_API_KEY):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin API key required",
        )


async def require_admin_mutation(
    x_admin_api_key: Optional[str] = Header(None),
    x_appwrite_jwt: Optional[str] = Header(None),
) -> None:
    """Accept either the legacy admin API key or an authorized Appwrite JWT.

    The admin API key path is only taken when a key is provided AND it matches
    ADMIN_API_KEY. Any other case (wrong key, missing key, key configured but
    not matching) falls through to the Appwrite-JWT authorization path.
    """
    if x_admin_api_key and _constant_time_compare(x_admin_api_key, ADMIN_API_KEY):
        return
    require_appwrite_admin(x_appwrite_jwt, x_admin_api_key)


def require_appwrite_admin(
    x_appwrite_jwt: str | None = Header(None),
    x_admin_api_key: Optional[str] = Header(None),
) -> None:
    """Verify an Appwrite session and authorize via the account's "admin" label
    or the ADMIN_USER_IDS allowlist. Both can only be set server-side; profile
    data is never used for authorization.

    When Appwrite is not configured (APPWRITE_PROJECT_ID missing), the session
    cannot be validated against Appwrite. Access is then only granted when the
    independent ADMIN_API_KEY credential matches, keeping the endpoint
    fail-closed instead of accepting arbitrary JWTs.
    """
    # Independent admin API key: works without Appwrite configured.
    if ADMIN_API_KEY and x_admin_api_key and _constant_time_compare(
        x_admin_api_key, ADMIN_API_KEY
    ):
        return

    if not x_appwrite_jwt:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Appwrite session required",
        )
    if not APPWRITE_PROJECT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Appwrite is not configured",
        )

    session_client = Client()
    session_client.set_endpoint(APPWRITE_ENDPOINT)
    session_client.set_project(APPWRITE_PROJECT_ID)
    session_client.set_jwt(x_appwrite_jwt)
    try:
        user = _sdk_to_dict(Account(session_client).get())
    except AppwriteException:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Appwrite session",
        ) from None

    user_id = user.get("$id")

    # Labels vergibt nur die Appwrite-Konsole oder ein API-Key, nie der Nutzer selbst.
    if ADMIN_LABEL in (user.get("labels") or []):
        return

    if user_id in APPWRITE_ADMIN_USER_IDS:
        return

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Appwrite user is not authorized to generate lessons",
    )


async def require_spider_api_key(
    x_spider_api_key: Optional[str] = Header(None),
    authorization: Optional[str] = Header(None),
) -> None:
    """Protect the scraped-data ingestion endpoint with SPIDER_API_KEY.

    Accepts the key either as the ``x-spider-api-key`` header or as a
    ``Bearer`` token in the ``Authorization`` header, so the Zyte spider
    pipeline and any other caller can use the same credential.
    """
    if not SPIDER_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Spider API key not configured",
        )
    provided = x_spider_api_key
    if not provided and authorization and authorization.lower().startswith("bearer "):
        provided = authorization[len("bearer "):].strip()
    if not provided or not _constant_time_compare(provided, SPIDER_API_KEY):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Spider API key required",
        )


def _constant_time_compare(a: str, b: str) -> bool:
    """Constant-time string comparison to avoid timing leaks."""
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


def _api_error(
    status_code: int, message: str, exc: Optional[Exception] = None
) -> HTTPException:
    """Return a generic HTTPException while logging the real error server-side.

    Never embed raw exception text in the client-facing detail to avoid leaking
    internals (stack traces, Appwrite/LLM/Zyte errors, environment info).
    """
    if exc is not None:
        logger.exception("%s: %s", message, exc)
    else:
        logger.error(message)
    return HTTPException(status_code=status_code, detail=message)


# ---------------------------------------------------------------------------
# SSRF protection: URL allowlist validation
# ---------------------------------------------------------------------------
_PRIVATE_NETWORKS = [
    ipaddress.ip_network(network)
    for network in (
        "0.0.0.0/8",
        "10.0.0.0/8",
        "100.64.0.0/10",
        "127.0.0.0/8",
        "169.254.0.0/16",
        "172.16.0.0/12",
        "192.0.0.0/24",
        "192.0.2.0/24",
        "192.168.0.0/16",
        "198.51.100.0/24",
        "203.0.113.0/24",
        "224.0.0.0/4",
        "240.0.0.0/4",
        "::1/128",
        "fc00::/7",
        "fe80::/10",
        "ff00::/8",
    )
]


async def is_allowed_url(url: str) -> bool:
    """Return whether an HTTP(S) URL resolves exclusively to public IPs."""
    try:
        parsed = httpx.URL(url)
    except httpx.InvalidURL:
        return False
    if parsed.scheme not in ("http", "https") or not parsed.host:
        return False

    try:
        address = ipaddress.ip_address(parsed.host)
    except ValueError:
        return await _hostname_resolves_only_to_public_async(parsed.host)
    # IPv4-mapped IPv6 (z. B. ::ffff:127.0.0.1) auf die IPv4-Form normalisieren,
    # bevor die Private-Netzwerk-Prüfung erfolgt, damit SSRF über IPv6-Umgehung
    # verhindert wird.
    if address.version == 6 and address.ipv4_mapped is not None:
        address = address.ipv4_mapped
    return not any(address in network for network in _PRIVATE_NETWORKS)


def _hostname_resolves_only_to_public(hostname: str) -> bool:
    """Reject unresolved or mixed/private results and check twice for rebinding.

    The underlying :func:`socket.getaddrinfo` call is blocking; callers that run
    on the event loop should use :func:`_hostname_resolves_only_to_public_async`
    instead, which offloads DNS to a worker thread via :func:`asyncio.to_thread`.
    """
    for _ in range(2):
        try:
            infos = socket.getaddrinfo(hostname, None)
        except OSError:
            return False
        if not infos:
            return False
        addresses = []
        for info in infos:
            try:
                address = ipaddress.ip_address(info[4][0])
            except (ValueError, IndexError):
                continue
            # IPv4-mapped IPv6 (::ffff:a.b.c.d) auf IPv4 normalisieren, bevor
            # die Private-Netzwerk-Prüfung erfolgt.
            if address.version == 6 and address.ipv4_mapped is not None:
                address = address.ipv4_mapped
            addresses.append(address)
        if not addresses or any(
            address in network
            for address in addresses
            for network in _PRIVATE_NETWORKS
        ):
            return False
    return True


async def _hostname_resolves_only_to_public_async(hostname: str) -> bool:
    """Async wrapper around :func:`_hostname_resolves_only_to_public`.

    Runs the blocking DNS lookup off the event loop so a slow or unresponsive
    DNS server cannot block other requests.
    """
    return await asyncio.to_thread(_hostname_resolves_only_to_public, hostname)


# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------
app = FastAPI(
    title="ChemVibe Backend",
    description="Agentenbasierter Lektionen- und Aufgaben-Generator mit LangChain",
    version="2.1.0",
    lifespan=app_lifespan,
)

# Browsers reject Access-Control-Allow-Origin: * together with credentials, so
# when the wildcard default is in effect we must not send credentials. Set
# ALLOWED_ORIGINS to an explicit origin list to enable credentialed CORS.
_ALLOW_ALL_ORIGINS = "*" in ALLOWED_ORIGINS


# Infrastructure endpoints exempt from rate limiting.
_RATE_LIMIT_EXEMPT_PATHS = frozenset({"/health", "/docs", "/redoc", "/openapi.json"})


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next: Callable) -> JSONResponse:
    """Simple per-IP sliding-window rate limiter.

    Infrastructure endpoints such as /health, /docs, /openapi.json and /redoc
    are exempt so health checks and API docs cannot be rate-limited.
    """
    if request.url.path in _RATE_LIMIT_EXEMPT_PATHS:
        return await call_next(request)
    if rate_limit_exceeded(request):
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": "Rate limit exceeded. Please try again later."},
            headers={"Retry-After": str(RATE_LIMIT_WINDOW_SECONDS)},
        )
    return await call_next(request)


# Erst nach dem Limit registriert, also außen: So zählen Preflights nicht mit, und
# auch ein 429 trägt CORS-Header. Sonst sieht der Browser nur einen Netzwerkfehler.
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=not _ALLOW_ALL_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# LangChain LLM instance
# ---------------------------------------------------------------------------
def get_llm(temperature: float = 0.7) -> ChatOpenAI:
    """Erstellt eine LangChain ChatOpenAI Instanz."""
    if not LLM_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="LLM_API_KEY ist nicht konfiguriert",
        )
    return ChatOpenAI(
        model=LLM_MODEL,
        temperature=temperature,
        openai_api_key=LLM_API_KEY,
        base_url=LLM_API_URL,
    )


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------
# Alle vom LLM unterstützten Aufgabentypen (Task Types). "auto" bedeutet, dass
# der LLM selbst entscheidet, welchen Typ es für eine Lektion/Aufgabe verwendet.
TASK_TYPES = (
    "molecule_builder",
    "reaction_arrow",
    "mechanism_step",
    "multiple_choice",
    "drag_drop_groups",
    "spectroscopy_match",
    "retrosynthesis",
    "tutorial",
    "quiz",
)


class GenerateLessonRequest(BaseModel):
    topic: str = Field(..., description="Chemie-Thema, z.B. 'Nukleophile Substitution'")
    difficulty: Optional[str] = Field("medium", description="easy | medium | hard")
    lesson_type: Literal[*TASK_TYPES, "auto"] = "molecule_builder"
    lesson_format: Literal["single", "combined"] = Field(
        "single", description="single = eine Aufgabe, combined = mehrere Aufgabenformate"
    )
    formats: Optional[list[Literal[*TASK_TYPES]]] = Field(
        None, description="Aufgabeformate, die kombiniert werden sollen (nur bei lesson_format=combined)"
    )


class PromptRequest(GenerateLessonRequest):
    source_text: Optional[str] = Field(None, max_length=20000)
    learning_goals: Optional[list[Annotated[str, Field(max_length=300)]]] = Field(
        None, max_length=10
    )


def build_import_prompt(request: PromptRequest) -> str:
    """Baut den Prompt für den manuellen Import (ohne LLM-Aufruf)."""
    topic = request.topic.strip()
    has_source = bool(request.source_text and request.source_text.strip())
    source_hint = "dem untenstehenden Quelltext" if has_source else "deinem Fachwissen"
    prompt = _lesson_system_prompt(
        topic,
        request.difficulty or "medium",
        request.lesson_type,
        request.lesson_format,
        request.formats,
        source_hint,
    )
    prompt += (
        "\n\nZielgruppe: Schülerinnen und Schüler in der Vorbereitung auf die "
        "Chemie-Olympiade (IChO-Auswahlverfahren)."
    )
    goals = [goal for goal in (request.learning_goals or []) if goal.strip()]
    if goals:
        prompt += "\n\nLernziele:\n" + "\n".join(f"- {goal.strip()}" for goal in goals)
    if has_source:
        prompt += "\n\nQuelltext:\n" + request.source_text.strip()
    return prompt


class LessonResponse(BaseModel):
    id: str
    title: str
    category: str
    lesson_type: Literal[*TASK_TYPES, "combined"]
    status: str
    created_at: str
    theory: Optional[str] = None
    challenge: Optional["Challenge"] = None
    sections: Optional[list["Section"]] = None
    order: Optional[int] = None
    difficulty: Optional[str] = None
    topic: Optional[str] = None


MAX_IMPORT_JSON_CHARS = 200_000


class ImportLessonRequest(BaseModel):
    """Vom Admin eingefügtes Lektions-JSON (z. B. aus einem LLM-Chat)."""

    # Längenprüfung im Endpoint, damit der Fehler als deutscher String ankommt.
    json_text: str
    topic: Optional[str] = Field(None, max_length=300)


class LessonUpdateRequest(BaseModel):
    """Admin-Editierbare Felder einer Lektion. Nicht gesetzte Felder bleiben unveraendert."""

    title: Optional[str] = Field(default=None, max_length=300)
    category: Optional[str] = Field(default=None, max_length=120)
    topic: Optional[str] = Field(default=None, max_length=300)
    theory: Optional[str] = None
    status: Optional[Literal["draft", "published"]] = None
    difficulty: Optional[Literal["easy", "medium", "hard"]] = None
    order: Optional[int] = Field(default=None, ge=0)


class LessonReorderItem(BaseModel):
    id: str
    order: int = Field(ge=0)


class LessonReorderRequest(BaseModel):
    updates: list[LessonReorderItem] = Field(min_length=1, max_length=1000)


class TutorialStep(BaseModel):
    title: str
    content: str
    # retrosynthesis: Vorstufe, die nach diesem Schritt übrig bleibt
    smiles: Optional[str] = None


class QuizOption(BaseModel):
    id: str
    text: str
    # spectroscopy_match: Struktur zur Antwort, wird als Modell gezeigt
    smiles: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def _name_as_text(cls, data):
        """LLMs nennen die Beschriftung einer Struktur oft ``name`` statt ``text``."""
        if isinstance(data, dict) and not data.get("text") and data.get("name"):
            data = {**data, "text": data["name"]}
        return data


class Section(BaseModel):
    id: Optional[str] = Field(None, description="Abschnitts-ID")
    title: str = Field("Abschnitt", description="Titel des Abschnitts")
    type: Literal["theory", "challenge"] = Field(
        "challenge", description="theory oder challenge"
    )
    content: Optional[str] = Field(None, description="Theorie-Text für theory-Abschnitte")
    challenge: Optional["Challenge"] = Field(
        None, description="Aufgabe für challenge-Abschnitte"
    )


class Challenge(BaseModel):
    type: Literal[*TASK_TYPES] = "molecule_builder"
    question: str
    difficulty: str
    # molecule_builder
    target_smiles: Optional[str] = None
    target_atoms: Optional[list[dict[str, Any]]] = None
    target_bonds: Optional[int] = Field(
        None,
        description="Total bond order in the target molecule; double bonds count as 2.",
    )
    preplaced_atoms: Optional[list[dict[str, Any]]] = None
    palette_atoms: list[dict[str, str]] = Field(default_factory=list)
    # tutorial
    steps: Optional[list[TutorialStep]] = None
    # quiz / multiple_choice / spectroscopy_match
    options: Optional[list[QuizOption]] = None
    correct_option_id: Optional[str] = None
    correct: Optional[str] = None
    explanation: Optional[str] = None
    # reaction_arrow
    reaction_smiles: Optional[str] = None
    components: Optional[list[dict[str, Any]]] = None
    show_mechanism_hint: Optional[bool] = None
    # mechanism_step
    canvas_smiles: Optional[str] = None
    nucleophile_smiles: Optional[str] = None
    target_product_smiles: Optional[str] = None
    show_lone_pairs: Optional[bool] = None
    # drag_drop_groups
    groups: Optional[list[dict[str, Any]]] = None
    compounds: Optional[list[dict[str, Any]]] = None
    matches: Optional[dict[str, str]] = None
    # spectroscopy_match
    spectrum_type: Optional[str] = None
    peaks: Optional[list[dict[str, Any]]] = None
    # retrosynthesis
    allowed_reactions: Optional[list[str]] = None
    max_steps: Optional[int] = None
    starting_materials: Optional[list[str]] = None

    @model_validator(mode="before")
    @classmethod
    def _coerce_lenient_fields(cls, data):
        """Tolerate common LLM quirks: target_bonds arriving as a list of
        bond objects (e.g. [{"source": 0, "target": 1, "order": 2}]) instead
        of the integer total, and max_steps arriving as a numeric string."""
        if not isinstance(data, dict):
            return data
        data = dict(data)
        tb = data.get("target_bonds")
        if isinstance(tb, list):
            total = 0
            for item in tb:
                if isinstance(item, bool):
                    total += int(item)
                elif isinstance(item, (int, float)):
                    total += int(item)
                elif isinstance(item, dict):
                    order = item.get("order", 1)
                    if isinstance(order, list):
                        order = len(order) or 1
                    try:
                        total += int(order)
                    except (TypeError, ValueError):
                        total += 1
            data["target_bonds"] = total
        elif isinstance(tb, str):
            try:
                data["target_bonds"] = int(float(tb.strip()))
            except ValueError:
                pass
        ms = data.get("max_steps")
        if isinstance(ms, str):
            try:
                data["max_steps"] = int(ms.strip())
            except ValueError:
                pass
        return data


class LessonStructure(BaseModel):
    title: str
    category: str
    theory: str
    challenge: Optional[Challenge] = Field(
        None, description="Einzelne Aufgabe (Legacy, bei single-Format)"
    )
    lesson_type: Literal["single", "combined"] = "single"
    sections: Optional[list[Section]] = Field(
        None, description="Aufgabeformate kombinierter Lektionen (nur bei combined)"
    )


class CompleteLessonRequest(BaseModel):
    lesson_id: str = Field(..., min_length=1)
    xp_reward: int = Field(30, ge=0, le=100)
    score: int = Field(100, ge=0, le=100)
    hearts_remaining: int = Field(3, ge=0, le=3)
    lesson_title: str = ""
    lesson_category: str = ""
    time_spent_seconds: Optional[int] = Field(None, ge=0)


SUPPORTED_ATOM_TYPES = {"carbon", "hydrogen", "oxygen", "nitrogen", "halogen"}
SUPPORTED_SMILES_PATTERN = re.compile(r"^[A-Za-z0-9()[\]=#+\-.:@/\\]+$")


# Anweisungen pro Aufgabentyp, die an den LLM-Prompt übergeben werden.
# Deckt alle sieben Task Types aus LESSON_JSON_TEMPLATE.md ab plus tutorial/quiz.
TYPE_INSTRUCTIONS = {
    "molecule_builder": """
Aufgabentyp: "molecule_builder" — Molekül aus Atomen und Bindungen bauen (Canvas)
→ Für: Strukturformeln, Isomere, Konformationen
→ Erforderliche Felder: type, question, difficulty, target_smiles, target_atoms (type/x/y),
   target_bonds, preplaced_atoms, palette_atoms (type/symbol/name)
→ target_bonds ist die Summe der Bindungsordnungen (einfach=1, doppelt=2).
""",
    "reaction_arrow": """
Aufgabentyp: "reaction_arrow" — Reaktionsgleichung vervollständigen
→ Für: Reaktionsarten, Gleichgewichte, Stöchiometrie
→ Erforderliche Felder: type, question, difficulty, reaction_smiles,
   components[] mit je role ("reactant"/"product"), smiles, label
→ Mindestens eine Edukt- und eine Produkt-Komponente angeben.
""",
    "mechanism_step": """
Aufgabentyp: "mechanism_step" — Reaktionsmechanismus mit gekrümmten Pfeilen
→ Für: SN1/SN2, E1/E2, Addition, Eliminierung
→ Erforderliche Felder: type, question, difficulty, canvas_smiles,
   nucleophile_smiles, steps[] (je Schritt mit title und content),
   target_product_smiles, show_lone_pairs
""",
    "multiple_choice": """
Aufgabentyp: "multiple_choice" — Klassische Auswahlfrage
→ Für: Definitionen, Regeln, Vorhersagen
→ Erforderliche Felder: type, question, difficulty, options[] (2–5, je id und text),
   correct (exakt eine option-ID), explanation
""",
    "drag_drop_groups": """
Aufgabentyp: "drag_drop_groups" — Funktionale Gruppen zuordnen
→ Für: Klassifikation, Reaktivität, funktionelle Gruppen
→ Erforderliche Felder: type, question, difficulty, groups[] (je id/name/smarts),
   compounds[] (je id/name/smiles), matches{} (compound-ID → group-ID)
→ matches enthält jede compound-ID genau einmal.
""",
    "spectroscopy_match": """
Aufgabentyp: "spectroscopy_match" — Spektrum einer Struktur zuordnen
→ Für: NMR, IR, MS Interpretation
→ Erforderliche Felder: type, question, difficulty, spectrum_type ("hnmr"/"ir"/"ms"),
   peaks[], options[] (2–5, je id, text und smiles), correct (exakt eine option-ID),
   explanation
→ peaks je nach Spektrum: hnmr mit shift (ppm), multiplicity (s/d/t/q/m) und
   integration; ir mit shift (cm⁻¹), label und intensity (0–100);
   ms mit shift (m/z) und intensity (0–100).
""",
    "retrosynthesis": """
Aufgabentyp: "retrosynthesis" — Synthese rückwärts planen
→ Für: Mehrstufige Synthesen, Diskonnektionsstrategie
→ Erforderliche Felder: type, question, difficulty, target_smiles,
   allowed_reactions[], max_steps, starting_materials[], steps[]
→ steps[] ist die Musterlösung, vom Zielmolekül rückwärts: je Schritt title
   (exakt einer der Einträge aus allowed_reactions), content (ein Satz, warum
   und welche Vorstufen entstehen) und smiles (die wichtigste Vorstufe).
→ Höchstens max_steps Schritte. allowed_reactions enthält außerdem ein bis drei
   Reaktionen, mit denen weder das Zielmolekül noch eine Vorstufe herstellbar
   ist: In jedem Schritt darf nur eine Reaktion richtig sein. Reaktionsnamen auf
   Deutsch.
""",
    "tutorial": """
Aufgabentyp: "tutorial" — Geführte Schritt-für-Schritt-Erklärung
→ Für: Konzepte einführen, Anwendung anleiten
→ Erforderliche Felder: type, question, difficulty, steps[] (mindestens zwei,
   jeder Schritt mit title und content)
→ Keine Molekülbau-Felder verwenden.
""",
    "quiz": """
Aufgabentyp: "quiz" — Wissensabfrage mit Auswahl
→ Für: Faktenwissen, Regeln
→ Erforderliche Felder: type, question, difficulty, options[] (2–5, je id und text),
   correct_option_id (exakt eine option-ID), explanation
→ Keine Molekülbau-Felder verwenden.
""",
}

# Entscheidungshilfe für den Auto-Modus: Der LLM wählt den Aufgabentyp
# basierend auf Thema und Schwierigkeitsgrad selbst.
CHALLENGE_TYPE_GUIDE = """
VERFÜGBARE AUFGABENTYPEN (wähle den passendsten basierend auf Thema und Schwierigkeitsgrad):

1. molecule_builder — Molekül aus Atomen bauen (Strukturformeln, Isomere)
2. reaction_arrow — Reaktionsgleichung vervollständigen (Edukte/Produkte)
3. mechanism_step — Mechanismus-Pfeile zeichnen (SN1/SN2, Addition, Eliminierung)
4. multiple_choice — Auswahlfrage (Definitionen, Regeln, Vorhersagen)
5. drag_drop_groups — Gruppen zuordnen (Funktionale Gruppen, Klassifikation)
6. spectroscopy_match — Spektrum zuordnen (NMR, IR, MS)
7. retrosynthesis — Synthese rückwärts planen (Diskonnektionen)
8. tutorial — Geführte Schritt-für-Schritt-Erklärung
9. quiz — Wissensabfrage mit Auswahl

ENTSCHEIDUNGSREGELN:
- Einfache Struktur aufbauen → molecule_builder
- Reaktionsgleichung → reaction_arrow
- Mechanismusverständnis → mechanism_step
- Wissen abfragen → multiple_choice
- Klassifikation → drag_drop_groups
- Spektren lesen → spectroscopy_match
- Mehrstufige Synthese planen → retrosynthesis
- Konzept einführen/anleiten → tutorial
- Faktenwissen prüfen → quiz

FELDER JE AUFGABENTYP (nur die des gewählten Typs verwenden):
""" + "".join(TYPE_INSTRUCTIONS.values())


def validate_challenge(challenge: Challenge) -> None:
    """Reject generated activities that do not match their supported format."""
    ctype = challenge.type

    def _ids(options) -> list[str]:
        found = []
        for option in options or []:
            if isinstance(option, dict):
                value = option.get("id")
            else:
                value = getattr(option, "id", None)
            if value is not None:
                found.append(str(value))
        return found

    if ctype == "tutorial":
        if not challenge.steps or len(challenge.steps) < 2:
            raise ValueError("Tutorials must contain at least two guided steps")
        return

    if ctype == "quiz":
        option_ids = _ids(challenge.options)
        if len(option_ids) < 2 or len(option_ids) > 5:
            raise ValueError("Quizzes must contain between two and five options")
        if len(set(option_ids)) != len(option_ids):
            raise ValueError("Quiz option IDs must be unique")
        correct = challenge.correct_option_id or challenge.correct
        if correct not in option_ids:
            raise ValueError("Quiz correct option must match one of its options")
        if not challenge.explanation:
            raise ValueError("Quizzes must include an answer explanation")
        return

    if ctype == "multiple_choice":
        option_ids = _ids(challenge.options)
        if len(option_ids) < 2 or len(option_ids) > 5:
            raise ValueError("Multiple choice must contain between two and five options")
        correct = challenge.correct or challenge.correct_option_id
        if correct not in option_ids:
            raise ValueError("Multiple choice correct option must match one of its options")
        if not challenge.explanation:
            raise ValueError("Multiple choice must include an answer explanation")
        return

    if ctype == "spectroscopy_match":
        if challenge.spectrum_type not in ("hnmr", "ir", "ms"):
            raise ValueError("Spectroscopy match requires a valid spectrum_type")
        if not challenge.peaks or len(challenge.peaks) == 0:
            raise ValueError("Spectroscopy match requires at least one peak")
        option_ids = _ids(challenge.options)
        correct = challenge.correct or challenge.correct_option_id
        if correct not in option_ids:
            raise ValueError("Spectroscopy match correct option must match one of its options")
        return

    if ctype == "reaction_arrow":
        if not challenge.reaction_smiles:
            raise ValueError("Reaction arrow requires a reaction_smiles")
        components = challenge.components or []
        if not components:
            raise ValueError("Reaction arrow requires at least one component")
        roles = {
            (c.get("role") if isinstance(c, dict) else getattr(c, "role", None))
            for c in components
        }
        if "reactant" not in roles or "product" not in roles:
            raise ValueError("Reaction arrow components need both reactant and product roles")
        return

    if ctype == "mechanism_step":
        if not challenge.canvas_smiles:
            raise ValueError("Mechanism step requires a canvas_smiles")
        if not challenge.nucleophile_smiles:
            raise ValueError("Mechanism step requires a nucleophile_smiles")
        if not challenge.steps or len(challenge.steps) == 0:
            raise ValueError("Mechanism step requires at least one mechanism step")
        return

    if ctype == "drag_drop_groups":
        if not challenge.groups or len(challenge.groups) == 0:
            raise ValueError("Drag drop groups requires at least one group")
        if not challenge.compounds or len(challenge.compounds) == 0:
            raise ValueError("Drag drop groups requires at least one compound")
        if not challenge.matches or len(challenge.matches) == 0:
            raise ValueError("Drag drop groups requires at least one match")
        group_ids = {str(group.get("id")) for group in challenge.groups}
        if any(
            challenge.matches.get(str(compound.get("id"))) not in group_ids
            for compound in challenge.compounds
        ):
            raise ValueError("Every compound must be matched to one of the groups")
        return

    if ctype == "retrosynthesis":
        if not challenge.target_smiles:
            raise ValueError("Retrosynthesis requires a target_smiles")
        if not challenge.allowed_reactions or len(challenge.allowed_reactions) == 0:
            raise ValueError("Retrosynthesis requires at least one allowed reaction")
        if challenge.max_steps is not None and challenge.max_steps < 1:
            raise ValueError("Retrosynthesis max_steps must be at least 1")
        steps = challenge.steps or []
        if any(step.title not in challenge.allowed_reactions for step in steps):
            raise ValueError("Retrosynthesis steps must use one of the allowed reactions")
        if challenge.max_steps is not None and len(steps) > challenge.max_steps:
            raise ValueError("Retrosynthesis has more steps than max_steps allows")
        return

    # molecule_builder (Default)
    atoms = challenge.target_atoms or []
    atom_types = {atom.get("type") for atom in atoms}
    unknown_atoms = atom_types - SUPPORTED_ATOM_TYPES
    if unknown_atoms:
        raise ValueError(f"Unsupported atom types: {sorted(unknown_atoms)}")

    if challenge.target_smiles:
        if len(challenge.target_smiles) > 200 or not SUPPORTED_SMILES_PATTERN.fullmatch(
            challenge.target_smiles
        ):
            raise ValueError("Invalid target SMILES syntax")

    if challenge.target_bonds is not None and atoms:
        atom_count = len(atoms)
        if challenge.target_bonds < atom_count - 1:
            raise ValueError("Target bond count is inconsistent with target atoms")

    palette_types = {atom.get("type") for atom in challenge.palette_atoms}
    if not palette_types:
        raise ValueError("Challenge palette is empty")
    if atom_types and not atom_types.issubset(palette_types):
        raise ValueError("Target atoms contain types missing from the palette")


def _lesson_challenges(lesson: LessonStructure) -> list[Challenge]:
    """All tasks of a lesson, whether it is a single or a combined one."""
    tasks = [section.challenge for section in lesson.sections or []]
    return [task for task in [lesson.challenge, *tasks] if task is not None]


COMPONENT_ROLES = {"reactant", "reagent", "catalyst", "solvent", "product"}


def _require_playable(task: Challenge) -> None:
    """Strengere Regeln nur für neu generierte Aufgaben.

    Sie entsprechen ``frontend/src/utils/tasks.js``: Was hier durchkommt, lässt
    sich dort lösen. Ältere gespeicherte Lektionen bleiben bearbeitbar.
    """
    if task.type == "drag_drop_groups" and len(task.groups or []) < 2:
        raise ValueError("Drag drop groups requires at least two groups")
    if task.type == "reaction_arrow":
        for item in task.components or []:
            if item.get("role") not in COMPONENT_ROLES:
                raise ValueError(f"Unknown reaction component role: {item.get('role')}")
            if not (item.get("label") or item.get("smiles")):
                raise ValueError("Reaction components need a label")
    if task.type == "spectroscopy_match":
        for peak in task.peaks or []:
            try:
                float(str(peak.get("shift")).replace(",", "."))
            except ValueError:
                raise ValueError("Spectroscopy peaks need a numeric shift") from None
    if task.type == "retrosynthesis":
        if not task.steps:
            raise ValueError("Retrosynthesis requires steps as its solution")
        if len(set(task.allowed_reactions or [])) < 2:
            raise ValueError("Retrosynthesis requires at least two allowed reactions")


def validate_lesson(lesson: LessonStructure) -> None:
    """Validate a full lesson structure, including sections for combined format.

    Single-format lessons keep the legacy flat ``challenge`` field.
    Combined-format lessons require a non-empty ``sections`` list where each
    challenge section carries a valid challenge of the declared type.
    """
    if lesson.lesson_type == "combined":
        sections = lesson.sections or []
        if not sections:
            raise ValueError("Combined lessons require at least one section")
        challenge_types = set(TASK_TYPES)
        seen_types: set[str] = set()
        for section in sections:
            if section.type == "challenge":
                if section.challenge is None:
                    raise ValueError(
                        f"Challenge section '{section.title}' is missing a challenge"
                    )
                validate_challenge(section.challenge)
                seen_types.add(section.challenge.type)
            # theory sections need no challenge validation
        if not seen_types:
            raise ValueError(
                "Combined lessons must contain at least one challenge section"
            )
        unknown = seen_types - challenge_types
        if unknown:
            raise ValueError(f"Unknown challenge types in sections: {sorted(unknown)}")
    else:
        if lesson.challenge is None:
            raise ValueError("Single-format lessons require a challenge")
        validate_challenge(lesson.challenge)


# ---------------------------------------------------------------------------
# Appwrite client helper
# ---------------------------------------------------------------------------
def get_appwrite_client() -> Client:
    client = Client()
    client.set_endpoint(APPWRITE_ENDPOINT)
    client.set_project(APPWRITE_PROJECT_ID)
    client.set_key(APPWRITE_API_KEY)
    return client


def get_databases() -> Databases:
    return Databases(get_appwrite_client())


def get_users() -> Users:
    return Users(get_appwrite_client())



def _sdk_to_dict(obj):
    """Recursively convert Appwrite SDK models to plain dicts (keys use $-aliases).

    Accepts pydantic models (converted via ``model_dump(by_alias=True)``), dicts
    and lists. Anything else (str, int, bool, None, arbitrary test mocks) is
    returned unchanged so mocked call sites keep working.

    Der SDK legt die eigenen Attribute eines Dokuments unter ``data`` ab. Ein
    Dict mit ``$id`` und dict-wertigem ``data`` wird deshalb flach zu
    ``{**data, **rest}`` zusammengeführt; die Systemfelder gewinnen. Dicts ohne
    ``$id`` (z. B. Benutzerkonto) bleiben unverändert.
    """
    if isinstance(obj, BaseModel):
        return _sdk_to_dict(obj.model_dump(by_alias=True))
    if isinstance(obj, dict):
        converted = {key: _sdk_to_dict(value) for key, value in obj.items()}
        data = converted.get("data")
        if "$id" in converted and isinstance(data, dict):
            rest = {key: value for key, value in converted.items() if key != "data"}
            return {**data, **rest}
        return converted
    if isinstance(obj, (list, tuple)):
        return [_sdk_to_dict(item) for item in obj]
    return obj

async def run_appwrite(fn, *args, **kwargs):
    """Run a blocking Appwrite SDK call off the event loop.

    The Appwrite Python SDK is synchronous (blocking HTTP). Offloading each call
    to a worker thread via :func:`asyncio.to_thread` keeps the FastAPI event
    loop responsive while the I/O is in flight.
    """
    return _sdk_to_dict(await asyncio.to_thread(fn, *args, **kwargs))


def _is_appwrite_not_found(exc: Exception) -> bool:
    """Return True if an AppwriteException signals a genuinely missing document.

    Only Appwrite 404s of type ``document_not_found`` are treated as
    "not found"; everything else (connection errors, rate limits, permission
    errors, ...) is an unexpected backend failure that must not be disguised
    as a 404.
    """
    if not isinstance(exc, AppwriteException):
        return False
    return getattr(exc, "code", None) == 404 or getattr(exc, "type", None) == "document_not_found"


# ---------------------------------------------------------------------------
# Helper: run async LLM call with a timeout
# ---------------------------------------------------------------------------
LLM_TIMEOUT_SECONDS = 45


async def run_llm_with_timeout(chain, messages) -> str:
    """Führt einen asynchronen LangChain-LLM-Aufruf mit Timeout aus."""

    try:
        return await asyncio.wait_for(
            chain.ainvoke(messages), timeout=LLM_TIMEOUT_SECONDS
        )
    except asyncio.TimeoutError:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="LLM-Aufruf hat das Timeout überschritten",
        )
    except Exception as exc:  # noqa: BLE001
        raise _api_error(status.HTTP_502_BAD_GATEWAY, "LangChain LLM-Fehler", exc)


# ---------------------------------------------------------------------------
# Step 1: plan and fetch source material through Zyte
# ---------------------------------------------------------------------------
def _cap_planned_urls(urls: list[str]) -> list[str]:
    """Begrenze die von der LLM geplanten URLs auf MAX_PLANNED_URLS.

    Schützt vor Kostenexplosion durch LLM-Halluzinationen oder Prompt-Injection,
    die eine große Anzahl von (jeder einzelne kostenpflichtigen) Zyte-Requests
    auslösen würden.
    """
    if len(urls) > MAX_PLANNED_URLS:
        logger.warning(
            "LLM plante %d URLs, wird auf %d gekürzt",
            len(urls),
            MAX_PLANNED_URLS,
        )
        return urls[:MAX_PLANNED_URLS]
    return urls


async def plan_scraping(topic: str) -> list[str]:
    llm = get_llm(temperature=0.3)
    messages = [
        SystemMessage(
            content=(
                "Choose reputable educational URLs about the chemistry topic. "
                'Return only a JSON array of URL strings, e.g. ["https://..."].'
            )
        ),
        HumanMessage(content=f"Thema: {topic}"),
    ]
    content = await run_llm_with_timeout(llm | StrOutputParser(), messages)
    try:
        urls = json.loads(content)
        if isinstance(urls, list) and all(isinstance(url, str) for url in urls):
            return _cap_planned_urls(urls)
    except (json.JSONDecodeError, TypeError):
        pass

    urls = re.findall(r'https?://[^\s"\']+', content)
    # Wikipedia expects underscores between words; quote each path segment
    # safely (keeping the underscores) so unusual topic characters can't
    # break or inject into the fallback URL.
    safe_topic = quote(topic.replace(" ", "_"), safe="_")
    return _cap_planned_urls(urls or [f"https://en.wikipedia.org/wiki/{safe_topic}"])


async def _fetch_one_zyte(client: httpx.AsyncClient, url: str) -> dict[str, Any]:
    """Fetch a single URL through Zyte, returning a result dict."""
    if not await is_allowed_url(url):
        logger.warning("SSRF: blocked disallowed URL %s", url)
        return {
            "url": url,
            "status": "error",
            "error": "URL nicht erlaubt (private oder reservierte Adresse)",
        }
    try:
        response = await client.post(
            ZYTE_API_URL,
            auth=(ZYTE_API_KEY, ""),
            json={"url": url},
        )
        if response.status_code == 200:
            return {"url": url, "status": "success", "data": response.json()}
        return {
            "url": url,
            "status": "error",
            "error": f"Zyte returned {response.status_code}: {response.text}",
        }
    except Exception as exc:  # noqa: BLE001
        return {"url": url, "status": "error", "error": str(exc)}


async def fetch_with_zyte(urls: list[str]) -> list[dict[str, Any]]:
    if not ZYTE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ZYTE_API_KEY ist nicht konfiguriert",
        )

    async def _fetch_all(client: httpx.AsyncClient) -> list[dict[str, Any]]:
        return await asyncio.gather(
            *[_fetch_one_zyte(client, url) for url in urls]
        )

    # Nutzen den app-weit gemeinsamen httpx.Client (Connection Pooling).
    # Im Testfall oder vor Lifespan-Initialisierung (httpx_client is None)
    # wird ein temporärer Client per async-with aufgebaut, damit bestehende
    # Tests, die main.httpx.AsyncClient patchen, weiterhin funktionieren.
    if httpx_client is not None:
        return await _fetch_all(httpx_client)
    async with httpx.AsyncClient(timeout=60.0) as client:
        return await _fetch_all(client)


# ---------------------------------------------------------------------------
# Step 2 (spider variant): Scrapy-Spider holt die Rohdaten (kein Zyte nötig)
# ---------------------------------------------------------------------------
async def _run_spider(urls: list[str], topic: str) -> list[dict[str, Any]]:
    """Run the Scrapy chemistry spider and return scraped items as raw_data.

    The spider is executed as a subprocess (``scrapy crawl chemistry``) so the
    Twisted reactor used by Scrapy never interferes with FastAPI's event loop.
    Results are written to a temporary JSON file via ``-o`` and then read back.
    """
    urls_str = ",".join(urls)
    repo_root = Path(__file__).resolve().parent.parent
    fd, output_path = tempfile.mkstemp(suffix=".json", prefix="chem_spider_")
    os.close(fd)

    try:
        result = await asyncio.to_thread(
            subprocess.run,
            [
                "scrapy", "crawl", "chemistry",
                "-a", f"urls={urls_str}",
                "-a", f"topic={topic}",
                "-o", output_path,
                "-s", "FEED_FORMAT=json",
                "-s", "LOG_LEVEL=WARNING",
            ],
            cwd=str(repo_root),
            capture_output=True,
            text=True,
            timeout=120,
        )

        if result.returncode != 0:
            logger.error(
                "Spider exited with code %s: %s", result.returncode, result.stderr[:500]
            )
            return []

        with open(output_path, "r", encoding="utf-8") as f:
            items = json.load(f)

        raw_data = []
        for item in items:
            raw_data.append(
                {
                    "url": item.get("url", ""),
                    "status": "success",
                    "data": {
                        "title": item.get("title", ""),
                        "text": item.get("text", ""),
                        "html": item.get("html", ""),
                        "language": item.get("language", ""),
                        "category": item.get("category", ""),
                        "topic": item.get("topic", ""),
                        "source": item.get("source", ""),
                        "scraped_at": item.get("scraped_at", ""),
                    },
                }
            )
        return raw_data
    except Exception as exc:  # noqa: BLE001
        logger.error("Spider execution failed: %s", exc)
        return []
    finally:
        try:
            os.unlink(output_path)
        except OSError:
            pass


# ---------------------------------------------------------------------------
# Step 3: LangChain LLM structures a lesson
# ---------------------------------------------------------------------------
def _lesson_system_prompt(
    topic: str,
    difficulty: str,
    lesson_type: str,
    lesson_format: str,
    formats: Optional[list[str]],
    source_hint: str = "den gescrapten\nRohdaten",
) -> str:
    """Baut den System-Prompt für eine Lektion (von structure_lesson und dem Import-Prompt genutzt)."""
    ALL_TYPES = list(TASK_TYPES)

    if lesson_format == "combined":
        # Kombiniertes Format: mehrere Abschnitte, jeder mit einem eigenen
        # Aufgabenformat. Bei "auto" ohne formats wählt das LLM pro Abschnitt frei.
        if formats:
            allowed = [fmt for fmt in formats if fmt in ALL_TYPES]
        else:
            allowed = ALL_TYPES
        format_list = ", ".join(allowed) if allowed else "alle verfügbaren Aufgabentypen"

        if lesson_type == "auto" and not formats:
            # LLM wählt pro Abschnitt frei aus allen Typen
            type_block = f"\n{CHALLENGE_TYPE_GUIDE}\n"
            type_hint = (
                "Wähle für jeden challenge-Abschnitt den passendsten Aufgabentyp "
                "aus den verfügbaren Optionen basierend auf Thema und Schwierigkeitsgrad."
            )
        else:
            type_block = "\n".join(
                f"- '{fmt}':{TYPE_INSTRUCTIONS[fmt]}"
                for fmt in allowed
                if fmt in TYPE_INSTRUCTIONS
            )
            type_hint = f"Erlaubte Aufgabeformate: {format_list}"

        system_prompt = f"""
Du bist ein erfahrener Chemie-Didaktik-Experte und erstellst Lektionen für eine
gamifizierte Lernplattform im Duolingo-Stil. Erstelle aus {source_hint} ein einzelnes valides JSON-Objekt mit title, category, theory,
lesson_type und sections.

Thema: {topic}
Schwierigkeitsgrad: {difficulty}
Lektionsformat: combined (mehrere Abschnitte mit variablem Aufgabentyp)
{type_hint}

Jeder Abschnitt in sections benötigt: title, type ("theory" oder "challenge").
Bei type "challenge" benötigst du zusätzlich ein challenge-Objekt mit
type, question und difficulty sowie den typ-spezifischen Feldern.

{type_block}

theory umfasst maximal 3-4 verständliche, motivierende Sätze. Erstelle
mindestens einen challenge-Abschnitt. Die Abschnitte müssen zum Thema und
Schwierigkeitsgrad passen. lesson_type muss "combined" sein.
Antworte ausschließlich mit dem JSON-Objekt, ohne Markdown oder zusätzlichen Text.
""".strip()
    else:
        # Single-Format: eine Aufgabe. Bei "auto" wählt das LLM den Typ selbst.
        if lesson_type == "auto":
            type_block = f"\n{CHALLENGE_TYPE_GUIDE}\n"
            type_hint = (
                "Aufgabentyp: auto — wähle den passendsten Aufgabentyp aus den "
                "verfügbaren Optionen basierend auf Thema und Schwierigkeitsgrad "
                "und setze challenge.type entsprechend."
            )
        else:
            type_block = f"\n{TYPE_INSTRUCTIONS[lesson_type]}\n"
            type_hint = f"Angeforderter Aufgabentyp: {lesson_type}"

        system_prompt = f"""
Du bist ein erfahrener Chemie-Didaktik-Experte und erstellst Lektionen für eine
gamifizierte Lernplattform im Duolingo-Stil. Erstelle aus {source_hint} ein einzelnes valides JSON-Objekt mit title, category, theory und
challenge. challenge enthält immer type, question und difficulty.

Thema: {topic}
Schwierigkeitsgrad: {difficulty}
{type_hint}

{type_block}

theory umfasst maximal 3-4 verständliche, motivierende Sätze. Die Aktivität
muss zum Thema und Schwierigkeitsgrad passen. Antworte ausschließlich mit dem
JSON-Objekt, ohne Markdown oder zusätzlichen Text.
""".strip()
    return system_prompt


async def structure_lesson(
    topic: str,
    raw_data: list[dict[str, Any]],
    difficulty: str,
    lesson_type: str = "molecule_builder",
    lesson_format: str = "single",
    formats: Optional[list[str]] = None,
) -> LessonStructure:
    """
    Das LangChain LLM analysiert die gescrapten Rohdaten und generiert eine
    strukturierte JSON-Lektion.

    - lesson_format="single": eine Aufgabe; bei lesson_type="auto" wählt das
      LLM den Aufgabentyp selbst aus allen verfügbaren Typen.
    - lesson_format="combined": mehrere Abschnitte mit variablen Aufgabentypen
      aus ``formats`` (oder alle Typen, wenn lesson_type="auto" und keine
      formats vorliegen).
    """
    llm = get_llm(temperature=0.7)

    # Rohdaten für den Prompt zusammenfassen (gekürzt)
    raw_summary = ""
    for item in raw_data:
        if item["status"] == "success":
            raw_summary += f"\n--- Quelle: {item['url']} ---\n"
            data = item["data"]
            if isinstance(data, dict):
                for key in ("text", "content", "title", "description", "body"):
                    if key in data and isinstance(data[key], str):
                        raw_summary += f"{key}: {data[key][:1500]}\n"
            raw_summary += "\n"
        else:
            raw_summary += f"\n--- Quelle: {item['url']} (Fehler: {item.get('error', 'unbekannt')}) ---\n"

    ALL_TYPES = list(TASK_TYPES)
    system_prompt = _lesson_system_prompt(
        topic, difficulty, lesson_type, lesson_format, formats
    )

    user_prompt = f"""
Thema: {topic}
Schwierigkeitsgrad: {difficulty}
Aufgabentyp: {lesson_type}
Lektionsformat: {lesson_format}
{f"Erlaubte Aufgabeformate: {', '.join(formats)}" if formats else ""}

Gesammelte Rohdaten:
{raw_summary[:6000]}
""".strip()

    try:
        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]
        chain = llm | StrOutputParser()
        content = await run_llm_with_timeout(chain, messages)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise _api_error(
            status.HTTP_502_BAD_GATEWAY,
            "LangChain LLM-Fehler bei der Strukturierung",
            exc,
        )

    # JSON aus der LLM-Antwort extrahieren
    try:
        lesson_data = json.loads(content)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", content, re.DOTALL)
        if match:
            try:
                lesson_data = json.loads(match.group(0))
            except json.JSONDecodeError:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="LangChain LLM hat kein valides JSON zurückgegeben",
                )
        else:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="LangChain LLM hat kein valides JSON zurückgegeben",
            )

    try:
        # Bei Single-Format + "auto": gewählten Aufgabentyp vor der Modell-Validierung prüfen,
        # sodass ein ungültiger Typ als 422 (nicht 500) zurückgegeben wird.
        if lesson_format == "single" and lesson_type == "auto":
            chosen_type = (lesson_data.get("challenge") or {}).get("type")
            if chosen_type not in ALL_TYPES:
                raise ValueError(
                    "Der vom LLM gewählte Aufgabentyp ist nicht erlaubt"
                )

        lesson = LessonStructure(**lesson_data)
        validate_lesson(lesson)
        for task in _lesson_challenges(lesson):
            _require_playable(task)
        if lesson_format == "combined":
            if lesson.lesson_type != "combined":
                raise ValueError("LLM-generierte kombinierte Lektion hat kein lesson_type 'combined'")
            if not lesson.sections:
                raise ValueError("Kombinierte Lektion benötigt mindestens einen Abschnitt")
        else:
            if lesson.challenge is None:
                raise ValueError("Single-format lessons require a challenge")
            if lesson_type == "auto":
                if lesson.challenge.type not in ALL_TYPES:
                    raise ValueError(
                        "Der vom LLM gewählte Aufgabentyp ist nicht erlaubt"
                    )
            elif lesson.challenge.type != lesson_type:
                raise ValueError(
                    "LLM-generierte Aktivität entspricht nicht dem angeforderten Aufgabentyp"
                )
        return lesson
    except ValidationError as exc:
        raise _api_error(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "LLM-Antwort entspricht nicht dem erwarteten Schema",
            exc,
        )
    except ValueError as exc:
        raise _api_error(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "LLM-generierte Lektion ist inhaltlich nicht valide",
            exc,
        )


# ---------------------------------------------------------------------------
# Schritt 4: In Appwrite speichern (als Draft)
# ---------------------------------------------------------------------------
def _challenge_text(lesson: LessonStructure) -> str:
    """Serialisiert die Aufgabe(n) für das Text-Attribut ``challenge``.

    Die Collection kennt nur ``challenge`` (String mit JSON). Kombinierte
    Lektionen legen ihre Abschnitte deshalb mit hinein:
    ``{"type": "combined", "difficulty": ..., "sections": [...]}``.
    """
    if lesson.lesson_type == "combined":
        tasks = _lesson_challenges(lesson)
        data: dict[str, Any] = {
            "type": "combined",
            "difficulty": tasks[0].difficulty if tasks else None,
            "sections": [
                section.model_dump(exclude_none=True)
                for section in lesson.sections or []
            ],
        }
    else:
        data = lesson.challenge.model_dump(exclude_none=True) if lesson.challenge else {}
    return json.dumps(data, ensure_ascii=False)


def _parse_json(raw: Any) -> Any:
    """Appwrite liefert Text-Attribute als String, ältere Daten schon als Objekt."""
    if not isinstance(raw, str):
        return raw
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return None


def parse_lesson_json(text: str) -> dict[str, Any]:
    """Liest ein Lektions-JSON aus eingefügtem Text, auch mit Codezaun oder Begleittext."""
    if not isinstance(text, str) or not text.strip():
        raise ValueError("Kein JSON gefunden: Die Eingabe ist leer.")
    candidates = [text.strip()]
    fence = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL)
    if fence:
        candidates.append(fence.group(1).strip())
    start, end = text.find("{"), text.rfind("}")
    if start != -1 and end > start:
        candidates.append(text[start : end + 1])
    for candidate in candidates:
        try:
            parsed = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if not isinstance(parsed, dict):
            raise ValueError(
                "Das JSON muss ein Objekt sein ({ … }), keine Liste oder kein einzelner Wert."
            )
        return parsed
    raise ValueError("Kein gültiges JSON gefunden. Bitte füge nur das JSON-Objekt der Lektion ein.")


def _format_error_location(loc: tuple[Any, ...]) -> str:
    parts: list[str] = []
    index = 0
    while index < len(loc):
        item = loc[index]
        if item == "sections" and index + 1 < len(loc) and isinstance(loc[index + 1], int):
            parts.append(f"Abschnitt {loc[index + 1] + 1}")
            index += 2
            continue
        if item == "challenge":
            parts.append("Aufgabe")
        elif isinstance(item, int):
            parts.append(f"Eintrag {item + 1}")
        else:
            parts.append(str(item))
        index += 1
    return ", ".join(parts) or "Lektion"


def _format_error_message(err: dict[str, Any]) -> str:
    error_type = str(err.get("type", ""))
    if error_type == "missing":
        return "fehlt"
    if error_type == "literal_error":
        ctx = err.get("ctx") or {}
        if "expected" in ctx:
            return f"ungültiger Wert (erlaubt: {ctx['expected']})"
        return "ungültiger Wert"
    if error_type.startswith(
        ("string_type", "int_", "bool_", "list_type", "dict_type", "model_type")
    ):
        return "falscher Typ"
    return f"ungültig ({err.get('msg', '')})"


def format_validation_errors(exc: ValidationError) -> list[str]:
    """Eine Zeile je Fehler, z. B. „Abschnitt 2, Aufgabe, question: fehlt“."""
    return [
        f"{_format_error_location(tuple(err.get('loc', ())))}: {_format_error_message(err)}"
        for err in exc.errors()
    ]


def _stored_sections(doc: dict[str, Any]) -> list[dict[str, Any]]:
    """Abschnitte einer gespeicherten Lektion, egal in welcher Form sie liegen."""
    challenge = _parse_json(doc.get("challenge"))
    raw = challenge.get("sections") if isinstance(challenge, dict) else None
    raw = _parse_json(raw or doc.get("sections"))
    sections = [_parse_json(section) for section in raw or []]
    return [section for section in sections if isinstance(section, dict)]


def save_lesson_to_appwrite(
    lesson: LessonStructure, topic: str, require_persistence: bool = False
) -> str:
    """
    Speichert die generierte Lektion in der Appwrite-Collection `lessons`
    mit dem Status 'draft'. Gibt die Dokument-ID zurück.

    Wenn Appwrite nicht konfiguriert ist (fehlende Credentials), wird die
    Lektion nicht persistiert, sondern eine lokale Dokument-ID zurückgegeben.
    So kann der Spider-Generierungspfad auch ohne eingerichtetes Appwrite
    abgeschlossen werden – die Lektion wird dem Client zurückgegeben, fehlt
    aber in den Appwrite-Drafts, bis die Credentials ergänzt werden.
    Mit ``require_persistence=True`` (manueller Import) wird stattdessen mit
    503 abgebrochen, damit nichts als gespeichert gilt, was es nicht ist.
    """
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        if require_persistence:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Appwrite ist im Backend nicht konfiguriert – die Lektion wurde nicht gespeichert.",
            )
        logger.warning(
            "Appwrite-Credentials nicht konfiguriert – Lektion wird nicht persistiert. "
            "Setze APPWRITE_PROJECT_ID und APPWRITE_API_KEY in backend/.env."
        )
        return f"local-{slugify_topic(topic)}"

    databases = get_databases()

    # Nur Attribute aus APPWRITE_SETUP.md: Unbekannte lehnt Appwrite ab.
    # Zeitstempel führt Appwrite selbst ($createdAt, $updatedAt).
    document = {
        "title": lesson.title,
        "category": lesson.category,
        "theory": lesson.theory,
        "challenge": _challenge_text(lesson),
        "status": "draft",
        "topic": topic,
    }

    try:
        result = _sdk_to_dict(
            databases.create_document(
                database_id=APPWRITE_DATABASE_ID,
                collection_id=APPWRITE_COLLECTION_ID,
                document_id=ID.unique(),
                data=document,
            )
        )
        return result["$id"]
    except Exception as exc:  # noqa: BLE001
        raise _api_error(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Appwrite-Fehler beim Speichern", exc
        )


def slugify_topic(topic: str) -> str:
    """Erzeugt eine sichere, dateisystem-taugliche ID-Komponente aus einem Thema."""
    return re.sub(r"[^a-z0-9]+", "-", topic.strip().lower()).strip("-") or "lesson"


# ---------------------------------------------------------------------------
# API-Endpunkte
# ---------------------------------------------------------------------------
@app.get("/")
async def root():
    return {
        "service": "ChemVibe Backend",
        "version": "2.1.0",
        "workflow": "agent and spider lesson generation (LangChain planning → Scrapy spider → validated draft → admin publication)",
        "endpoints": [
            "POST /generate-agent-lesson",
            "POST /generate-spider-lesson",
            "GET /admin/access",
            "POST /lessons/complete",
            "POST /account/delete",
            "POST /scraped-data",
            "GET /lessons",
            "GET /lessons/drafts",
            "GET /lessons/{lesson_id}",
            "POST /lessons/{lesson_id}/publish",
            "GET /generate-jobs/{job_id}",
            "DELETE /lessons/{lesson_id}",
        ],
    }


# ---------------------------------------------------------------------------
# Asynchrone Lektions-Generierung (Job-Pattern)
#
# Generierung dauert typischerweise 30-90s (LLM-Planung + Zyte/Spider +
# LLM-Strukturierung) und würde auf Heroku's 30-Sekunden-Router-Timeout (H12)
# laufen. Die POST-Endpunkte antworten daher sofort mit 202 Accepted + job_id;
# das Ergebnis wird im Hintergrund berechnet und über GET /generate-jobs/{id}
# abgefragt. Der Job-Status liegt in JSON-Dateien unter GENERATION_JOBS_DIR,
# damit er auch funktioniert, wenn uvicorn mit mehreren Worker-Prozessen läuft.
# Jobs verfallen nach 2 Stunden.
# ---------------------------------------------------------------------------
GENERATION_JOBS_DIR = Path(os.getenv("GENERATION_JOBS_DIR", "/tmp/chemvibe-generation-jobs"))
_GENERATION_JOB_TTL_SECONDS = 2 * 60 * 60


def _job_path(job_id: str) -> Path:
    return GENERATION_JOBS_DIR / f"{job_id}.json"


def _prune_generation_jobs() -> None:
    try:
        now = time.time()
        for path in GENERATION_JOBS_DIR.glob("*.json"):
            try:
                if now - path.stat().st_mtime > _GENERATION_JOB_TTL_SECONDS:
                    path.unlink(missing_ok=True)
            except OSError:
                continue
    except OSError:
        pass


def _write_generation_job(job: dict) -> None:
    GENERATION_JOBS_DIR.mkdir(parents=True, exist_ok=True)
    tmp = GENERATION_JOBS_DIR / f".{job['job_id']}.{os.getpid()}.tmp"
    tmp.write_text(json.dumps(job), encoding="utf-8")
    tmp.replace(_job_path(job["job_id"]))


def _read_generation_job(job_id: str):
    # job_id wird serverseitig erzeugt (32 Hex-Zeichen); alles andere ablehnen,
    # um Path-Traversal auszuschließen.
    if not re.fullmatch(r"[a-f0-9]{32}", job_id):
        return None
    try:
        job = json.loads(_job_path(job_id).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if time.time() - job.get("updated_at", 0) > _GENERATION_JOB_TTL_SECONDS:
        return None
    return job


def _create_generation_job(kind: str) -> dict:
    _prune_generation_jobs()
    now = time.time()
    job = {
        "job_id": uuid.uuid4().hex,
        "kind": kind,
        "status": "pending",
        "created_at": now,
        "updated_at": now,
        "status_code": None,
        "lesson": None,
        "error": None,
    }
    _write_generation_job(job)
    return job


def _finish_generation_job(
    job_id: str,
    *,
    status_value: str,
    status_code: int,
    lesson: Optional[dict] = None,
    error: Optional[str] = None,
) -> None:
    job = _read_generation_job(job_id) or {"job_id": job_id, "created_at": time.time()}
    job.update(
        {
            "status": status_value,
            "status_code": status_code,
            "lesson": lesson,
            "error": error,
            "updated_at": time.time(),
        }
    )
    try:
        _write_generation_job(job)
    except OSError:
        logger.exception("Konnte Generierungs-Job %s nicht speichern", job_id)


class GenerationJobResponse(BaseModel):
    job_id: str
    status: str


def _validate_generation_request(request: "GenerateLessonRequest") -> None:
    topic = request.topic.strip()
    if not topic:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Topic darf nicht leer sein",
        )
    # lesson_format="combined" braucht eine nicht-leere Formats-Liste, es sei
    # denn, lesson_type="auto" (dann wählt das LLM pro Abschnitt frei). Das
    # wird vor jeder kostenpflichtigen Arbeit (LLM-Planung, Zyte) geprüft.
    if (
        request.lesson_format == "combined"
        and not request.formats
        and request.lesson_type != "auto"
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="lesson_format='combined' erfordert eine nicht leere 'formats'-Liste",
        )


def _lesson_response(doc_id: str, lesson: LessonStructure) -> LessonResponse:
    response_lesson_type = (
        "combined" if lesson.lesson_type == "combined" else lesson.challenge.type
    )
    return LessonResponse(
        id=doc_id,
        title=lesson.title,
        category=lesson.category,
        lesson_type=response_lesson_type,
        status="draft",
        created_at=datetime.now(timezone.utc).isoformat(),
        theory=lesson.theory,
        challenge=lesson.challenge,
        sections=lesson.sections,
    )


async def _perform_generation(request: GenerateLessonRequest, kind: str) -> LessonResponse:
    topic = request.topic.strip()

    # Schritt 1: LangChain LLM plant das Scraping
    urls = await plan_scraping(topic)

    # Schritt 2: Rohdaten holen (Zyte oder Scrapy-Spider)
    if kind == "agent":
        raw_data = await fetch_with_zyte(urls)
        empty_detail = (
            "Alle Zyte-Anfragen sind fehlgeschlagen. Keine Lektion kann erstellt werden."
        )
    else:
        raw_data = await _run_spider(urls, topic)
        empty_detail = (
            "Alle Spider-Anfragen sind fehlgeschlagen. Keine Lektion kann erstellt werden."
        )

    # Abbrechen, wenn keine Quelle erfolgreich gescraped werden konnte, damit
    # das LLM keine Lektion aus leeren/fehlerhaften Daten halluziniert.
    if not any(item.get("status") == "success" for item in raw_data):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=empty_detail,
        )

    # Schritt 3: LangChain LLM strukturiert in JSON-Lektion
    lesson = await structure_lesson(
        topic,
        raw_data,
        request.difficulty,
        request.lesson_type,
        request.lesson_format,
        request.formats,
    )

    # Schritt 4: In Appwrite als Draft speichern
    doc_id = await asyncio.to_thread(save_lesson_to_appwrite, lesson, topic)
    return _lesson_response(doc_id, lesson)


async def _run_generation_job(job_id: str, kind: str, request_data: dict) -> None:
    try:
        request = GenerateLessonRequest(**request_data)
        lesson_response = await _perform_generation(request, kind)
    except HTTPException as exc:
        _finish_generation_job(
            job_id, status_value="failed", status_code=exc.status_code, error=str(exc.detail)
        )
        return
    except Exception:  # noqa: BLE001
        logger.exception("Lektions-Generierung (Job %s) fehlgeschlagen", job_id)
        _finish_generation_job(
            job_id,
            status_value="failed",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            error="Unerwarteter Fehler bei der Lektions-Generierung",
        )
        return
    _finish_generation_job(
        job_id,
        status_value="done",
        status_code=status.HTTP_201_CREATED,
        lesson=lesson_response.model_dump(mode="json"),
    )


@app.post(
    "/generate-agent-lesson",
    response_model=GenerationJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def generate_agent_lesson(
    request: GenerateLessonRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(require_appwrite_admin),
):
    """
    Agentenbasierter Lektions-Generator mit LangChain (asynchron).

    Der Generierungs-Workflow (LLM-Planung → Zyte → LLM-Strukturierung →
    Appwrite) läuft typischerweise 30-90 Sekunden und würde Heroku's
    30-Sekunden-Router-Timeout (H12) reißen. Deshalb wird die Arbeit als
    Hintergrund-Job gestartet: der Endpunkt antwortet sofort mit 202 Accepted
    und einer job_id. Das Ergebnis kann unter GET /generate-jobs/{job_id}
    abgefragt werden.
    """
    _validate_generation_request(request)
    job = _create_generation_job("agent")
    background_tasks.add_task(
        _run_generation_job, job["job_id"], "agent", request.model_dump()
    )
    return GenerationJobResponse(job_id=job["job_id"], status="pending")


@app.post(
    "/generate-spider-lesson",
    response_model=GenerationJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def generate_spider_lesson(
    request: GenerateLessonRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(require_appwrite_admin),
):
    """
    Spider-basierter Lektions-Generator (Scrapy statt Zyte), asynchron.

    Antwort wie bei /generate-agent-lesson: 202 Accepted + job_id, Ergebnis
    über GET /generate-jobs/{job_id} abfragen.
    """
    _validate_generation_request(request)
    job = _create_generation_job("spider")
    background_tasks.add_task(
        _run_generation_job, job["job_id"], "spider", request.model_dump()
    )
    return GenerationJobResponse(job_id=job["job_id"], status="pending")


@app.get("/generate-jobs/{job_id}")
async def get_generation_job(
    job_id: str, _: None = Depends(require_appwrite_admin)
):
    """Status eines Lektions-Generierungs-Jobs abfragen."""
    job = _read_generation_job(job_id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Generierungs-Job nicht gefunden oder abgelaufen",
        )
    payload = {"job_id": job["job_id"], "status": job["status"]}
    if job["status"] == "done":
        payload["status_code"] = job.get("status_code", 201)
        payload["lesson"] = job.get("lesson")
    elif job["status"] == "failed":
        payload["status_code"] = job.get("status_code", 500)
        payload["error"] = job.get("error") or "Unerwarteter Fehler bei der Lektions-Generierung"
    return payload


@app.get("/admin/access")
async def verify_admin_access(_: None = Depends(require_appwrite_admin)):
    """Confirm that the authenticated Appwrite user is authorized for the dashboard."""
    return {"authorized": True}


# Server-side XP rewards keyed by lesson difficulty. Clients cannot be
# trusted, so XP is always derived from the lesson stored in Appwrite.
# (No difficulty→XP mapping existed elsewhere in the codebase; medium keeps
# the previous flat 30 XP default.)
XP_BY_DIFFICULTY = {"easy": 20, "medium": 30, "hard": 50}
DEFAULT_XP_REWARD = XP_BY_DIFFICULTY["medium"]
# Fest eingebaute Lektionen (frontend/src/data/baseLessons.js), nicht in Appwrite.
BASE_LESSON_IDS = {"demo-1", "demo-2", "demo-3"}


def _lesson_difficulty_from_doc(doc: dict[str, Any]) -> Optional[str]:
    """Extract the difficulty from a lesson document.

    Checks the top-level challenge first (single-format lessons), then the
    per-section challenges (combined lessons). Handles the challenge field
    being stored as a JSON string.
    """

    tasks = [doc.get("challenge")]
    tasks += [section.get("challenge") for section in _stored_sections(doc)]
    for raw in tasks:
        task = _parse_json(raw)
        if isinstance(task, dict) and task.get("difficulty"):
            return str(task["difficulty"]).strip().lower()
    return None


async def _lesson_xp_reward(databases: Databases, lesson_id: str) -> int:
    """Derive the XP reward for a lesson from its stored difficulty.

    Falls back to the medium reward when Appwrite is temporarily unavailable or
    the lesson declares no difficulty — the client is never trusted to report
    XP. Unknown and unpublished lessons are rejected with 404.
    """
    if lesson_id in BASE_LESSON_IDS:
        return DEFAULT_XP_REWARD
    unknown = HTTPException(
        status_code=status.HTTP_404_NOT_FOUND, detail="Lektion nicht gefunden"
    )
    try:
        doc = await run_appwrite(
            databases.get_document,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=lesson_id,
        )
    except Exception as exc:  # noqa: BLE001
        # 400: Die ID hat kein gültiges Format, 404: Die Lektion gibt es nicht.
        if getattr(exc, "code", None) in (400, 404):
            raise unknown from exc
        logger.warning(
            "Lesson %s could not be loaded for XP derivation; using default: %s",
            lesson_id,
            exc,
        )
        return DEFAULT_XP_REWARD
    if doc.get("status", "published") != "published":
        raise unknown
    difficulty = _lesson_difficulty_from_doc(doc)
    return XP_BY_DIFFICULTY.get(difficulty or "", DEFAULT_XP_REWARD)


# ---------------------------------------------------------------------------
# Profil: Fortschritt schreibt nur das Backend, die App liest ihn nur.
# ---------------------------------------------------------------------------
MAX_HEARTS = 3
HEART_REGEN = timedelta(minutes=30)
# Die Uhren von Browser und Server gehen nie ganz gleich.
HEART_REGEN_TOLERANCE = timedelta(minutes=1)
FRESH_PROGRESS = {
    "xp": 0,
    "streak": 0,
    "hearts": MAX_HEARTS,
    "level": 1,
    "completed_lessons": "[]",
    "last_heart_regen": None,
    "last_lesson_date": None,
    "daily": None,
}
DEFAULT_SETTINGS = {
    "sound": True,
    "notifications": True,
    "language": "de",
    "demoMode": False,
}


class ProfileSettingsRequest(BaseModel):
    """Einstellungen, die Lernende ändern dürfen; alles andere wird ignoriert."""

    sound: Optional[bool] = None
    notifications: Optional[bool] = None
    language: Optional[Literal["de", "en"]] = None


async def _find_profile(databases: Databases, user_id: str) -> Optional[dict[str, Any]]:
    """Das neueste Profil des Nutzers, wie loadProfile im Frontend."""
    result = await run_appwrite(
        databases.list_documents,
        database_id=APPWRITE_DATABASE_ID,
        collection_id=APPWRITE_PROFILES_COLLECTION_ID,
        queries=[
            AppwriteQuery.equal("user_id", user_id),
            AppwriteQuery.order_desc("$createdAt"),
        ],
    )
    documents = result["documents"]
    return documents[0] if documents else None


async def _load_profile(databases: Databases, user_id: str) -> dict[str, Any]:
    """Das Profil des Nutzers. Fehlt es, wird es angelegt.

    Das Anlegen bei der Registrierung kann scheitern, etwa beim Neustart des Servers.
    Dann holt es der nächste Aufruf nach, und kein Fortschritt geht verloren.
    """
    profile = await _find_profile(databases, user_id)
    if profile is not None:
        return profile
    try:
        return await run_appwrite(
            databases.create_document,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_PROFILES_COLLECTION_ID,
            document_id=ID.unique(),
            data={
                **FRESH_PROGRESS,
                "user_id": user_id,
                "streak_freeze": 0,
                "daily_goal": 50,
                "settings": json.dumps(DEFAULT_SETTINGS),
            },
            permissions=[Permission.read(Role.user(user_id))],
        )
    except AppwriteException as exc:
        # 409: Ein anderer Prozess war schneller (user_id ist eindeutig).
        profile = await _find_profile(databases, user_id) if exc.code == 409 else None
        if profile is None:
            raise
        return profile


def _completed_lessons(profile: dict[str, Any]) -> list[dict[str, Any]]:
    """Geschaffte Lektionen; das Textfeld ist JSON, alte Einträge sind nur eine ID."""
    stored = _parse_json(profile.get("completed_lessons"))
    return [
        entry if isinstance(entry, dict) else {"lessonId": entry}
        for entry in (stored if isinstance(stored, list) else [])
    ]


def _next_streak(profile: dict[str, Any], today: date) -> int:
    """Der Streak, nachdem heute gelernt wurde. Jeder Tag zählt einmal."""
    streak = int(profile.get("streak") or 0)
    last = str(profile.get("last_lesson_date") or "")[:10]
    if last == today.isoformat():
        return max(1, streak)
    return streak + 1 if last == (today - timedelta(days=1)).isoformat() else 1


def _current_hearts(
    profile: dict[str, Any], now: datetime
) -> tuple[int, Optional[str]]:
    """Herzen samt fälliger Auffüllung (alle 30 Minuten eins) und Start der Uhr."""
    stored = profile.get("hearts")
    hearts = MAX_HEARTS if stored is None else int(stored)
    if hearts >= MAX_HEARTS:
        return MAX_HEARTS, None
    since_text = profile.get("last_heart_regen")
    try:
        since = datetime.fromisoformat(str(since_text).replace("Z", "+00:00"))
    except ValueError:
        return hearts, now.isoformat()
    if since.tzinfo is None:
        since = since.replace(tzinfo=timezone.utc)
    due = max(0, (now - since + HEART_REGEN_TOLERANCE) // HEART_REGEN)
    if not due:
        return hearts, since_text
    hearts = min(MAX_HEARTS, hearts + due)
    if hearts >= MAX_HEARTS:
        return hearts, None
    return hearts, (since + due * HEART_REGEN).isoformat()


async def _change_profile(
    user: dict[str, Any],
    change: Callable[[dict[str, Any]], dict[str, Any]],
) -> dict[str, Any]:
    """Liest das eigene Profil, speichert die Felder aus `change` und gibt es zurück."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Appwrite is not configured",
        )
    user_id = user.get("$id")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session"
        )
    databases = get_databases()
    async with _get_completion_lock(user_id):
        try:
            profile = await _load_profile(databases, user_id)
            data = change(profile)
            if not data:
                return profile
            await run_appwrite(
                databases.update_document,
                database_id=APPWRITE_DATABASE_ID,
                collection_id=APPWRITE_PROFILES_COLLECTION_ID,
                document_id=profile["$id"],
                data=data,
            )
            return {**profile, **data}
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            raise _api_error(
                status.HTTP_502_BAD_GATEWAY, "Profil konnte nicht gespeichert werden", exc
            )


async def _delete_rows(databases: Databases, collection_id: str, user_id: str) -> None:
    """Löscht alle Zeilen des Nutzers, auch wenn es mehr als eine Seite ist."""
    while True:
        page = await run_appwrite(
            databases.list_documents,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=collection_id,
            queries=[AppwriteQuery.equal("user_id", user_id), AppwriteQuery.limit(100)],
        )
        if not page["documents"]:
            return
        for document in page["documents"]:
            await run_appwrite(
                databases.delete_document,
                database_id=APPWRITE_DATABASE_ID,
                collection_id=collection_id,
                document_id=document["$id"],
            )


@app.post("/profile")
async def ensure_profile(user: dict[str, Any] = Depends(get_authenticated_appwrite_user)):
    """Gibt das eigene Profil zurück und legt es beim ersten Mal an."""
    return await _change_profile(user, lambda profile: {})


@app.post("/profile/hearts/lose")
async def lose_heart(user: dict[str, Any] = Depends(get_authenticated_appwrite_user)):
    """Zieht nach einem Fehler ein Herz ab."""

    def change(profile: dict[str, Any]) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        hearts, since = _current_hearts(profile, now)
        return {
            "hearts": max(0, hearts - 1),
            "last_heart_regen": since or now.isoformat(),
        }

    return await _change_profile(user, change)


@app.post("/profile/hearts/refill")
async def refill_hearts(user: dict[str, Any] = Depends(get_authenticated_appwrite_user)):
    """Füllt die Herzen auf, die nach der Serveruhr fällig sind."""

    def change(profile: dict[str, Any]) -> dict[str, Any]:
        hearts, since = _current_hearts(profile, datetime.now(timezone.utc))
        if (hearts, since) == (profile.get("hearts"), profile.get("last_heart_regen")):
            return {}
        return {"hearts": hearts, "last_heart_regen": since}

    return await _change_profile(user, change)


@app.post("/profile/reset")
async def reset_progress(user: dict[str, Any] = Depends(get_authenticated_appwrite_user)):
    """Löscht den eigenen Fortschritt samt Olympiade-Versuchen; Einstellungen bleiben."""
    user_id = user.get("$id")
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY or not user_id:
        return await _change_profile(user, lambda profile: {})  # meldet, was fehlt
    async with olympiad.attempts_lock(user_id):
        try:
            await _delete_rows(get_databases(), olympiad.ATTEMPTS, user_id)
        except Exception as exc:  # noqa: BLE001
            raise _api_error(
                status.HTTP_502_BAD_GATEWAY, "Fortschritt konnte nicht gelöscht werden", exc
            )

        def change(profile: dict[str, Any]) -> dict[str, Any]:
            data = dict(FRESH_PROGRESS)
            # Ohne die Spalte in Appwrite würde schon das Schreiben des Nullwerts scheitern
            if profile.get("practice") not in (None, "", "{}"):
                data["practice"] = None
            return data

        return await _change_profile(user, change)


@app.patch("/profile/settings")
async def update_profile_settings(
    request: ProfileSettingsRequest,
    user: dict[str, Any] = Depends(get_authenticated_appwrite_user),
):
    """Ändert nur die übergebenen Einstellungen."""

    def change(profile: dict[str, Any]) -> dict[str, Any]:
        try:
            stored = _parse_json(profile.get("settings"))
        except ValueError:
            stored = None
        settings = stored if isinstance(stored, dict) else DEFAULT_SETTINGS
        changes = request.model_dump(exclude_none=True)
        return {"settings": json.dumps({**settings, **changes})} if changes else {}

    return await _change_profile(user, change)


# ---------------------------------------------------------------------------
# Tagesaufgabe: eine Ankreuzfrage aus einer geschafften Lektion
# ---------------------------------------------------------------------------
DAILY_XP = 10
# Das Textfeld hat eine feste Größe; ältere Fragen dürfen wieder als neu gelten.
MAX_DAILY_SEEN = 200


class DailyAnswerRequest(BaseModel):
    lesson_id: str = Field(min_length=1, max_length=64)
    # Platz unter den Abschnitten; None, wenn die Lektion nur eine Aufgabe hat
    section: Optional[int] = Field(None, ge=0)
    option_id: str = Field(min_length=1, max_length=64)


def _daily_solution(lesson: dict[str, Any], section: Optional[int]) -> Optional[str]:
    """Die richtige Antwort der Frage, oder None, wenn dort keine Ankreuzfrage steht."""
    if section is None:
        task = _parse_json(lesson.get("challenge"))
    else:
        sections = _stored_sections(lesson)
        task = (
            _parse_json(sections[section].get("challenge"))
            if section < len(sections)
            else None
        )
    if not isinstance(task, dict) or task.get("type") not in ("quiz", "multiple_choice"):
        return None
    return task.get("correct_option_id") or task.get("correct")


@app.post("/daily")
async def answer_daily(
    request: DailyAnswerRequest,
    user: dict[str, Any] = Depends(get_authenticated_appwrite_user),
):
    """Prüft die Antwort auf die Tagesaufgabe. Nur die erste am Tag zählt."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Appwrite is not configured",
        )
    try:
        lesson = await run_appwrite(
            get_databases().get_document,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=request.lesson_id,
        )
    except Exception as exc:  # noqa: BLE001
        if getattr(exc, "code", None) in (400, 404):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Lektion nicht gefunden"
            ) from exc
        raise _api_error(
            status.HTTP_502_BAD_GATEWAY, "Lektion konnte nicht geladen werden", exc
        )
    solution = _daily_solution(lesson, request.section)
    if solution is None or lesson.get("status") != "published":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hier gibt es keine Frage für die Tagesaufgabe",
        )

    def change(profile: dict[str, Any]) -> dict[str, Any]:
        today = datetime.now(timezone.utc).date()
        stored = _parse_json(profile.get("daily"))
        daily = stored if isinstance(stored, dict) else {}
        if daily.get("date") == today.isoformat():
            return {}
        if all(
            entry.get("lessonId") != request.lesson_id
            for entry in _completed_lessons(profile)
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Diese Lektion hast du noch nicht geschafft",
            )
        correct = request.option_id == solution
        reward = DAILY_XP if correct else 0
        xp = int(profile.get("xp") or 0) + reward
        place = "-" if request.section is None else request.section
        seen = daily.get("seen")
        seen = {
            **(seen if isinstance(seen, dict) else {}),
            f"{request.lesson_id}:{place}": today.isoformat(),
        }
        newest = sorted(seen.items(), key=lambda item: str(item[1]))[-MAX_DAILY_SEEN:]
        return {
            "xp": xp,
            "level": xp // 100 + 1,
            "streak": _next_streak(profile, today),
            "last_lesson_date": today.isoformat(),
            "daily": json.dumps(
                {
                    "date": today.isoformat(),
                    "lessonId": request.lesson_id,
                    "section": request.section,
                    "optionId": request.option_id,
                    "correct": correct,
                    "xp": reward,
                    # Wann welche Frage dran war, damit sie sich abwechseln
                    "seen": dict(newest),
                }
            ),
        }

    return await _change_profile(user, change)


# ---------------------------------------------------------------------------
# Üben: falsche Ankreuzfragen merken, bis sie richtig beantwortet sind
# ---------------------------------------------------------------------------
# Das Textfeld hat höchstens 16383 Zeichen; 180 Einträge mit den größten erlaubten
# Schlüsseln passen hinein. Die ältesten richtigen Antworten fallen zuerst weg.
MAX_PRACTICE = 180


class PracticeAnswer(BaseModel):
    # Nur Zeichen aus Appwrite-IDs: Andere schreibt json.dumps als \uXXXX, und das Feld liefe über.
    lesson_id: str = Field(min_length=1, max_length=36, pattern=r"^[A-Za-z0-9._-]+$")
    section: Optional[int] = Field(None, ge=0, le=999)
    correct: bool


class PracticeRequest(BaseModel):
    answers: list[PracticeAnswer] = Field(min_length=1, max_length=20)


@app.post("/practice")
async def save_practice(
    request: PracticeRequest,
    user: dict[str, Any] = Depends(get_authenticated_appwrite_user),
):
    """Merkt sich je Frage, ob sie zuletzt falsch war. Der Browser ist hier vertrauenswürdig."""

    def change(profile: dict[str, Any]) -> dict[str, Any]:
        today = datetime.now(timezone.utc).date().isoformat()
        stored = _parse_json(profile.get("practice"))
        practice = stored if isinstance(stored, dict) else {}
        for answer in request.answers:
            place = "-" if answer.section is None else answer.section
            practice[f"{answer.lesson_id}:{place}"] = {
                "at": today,
                "wrong": not answer.correct,
            }
        # Sortiert wird so, dass die zuerst wegfallen, die gerade nicht falsch sind
        ordered = sorted(
            practice.items(),
            key=lambda item: (
                bool(item[1].get("wrong")) if isinstance(item[1], dict) else False,
                str(item[1].get("at") or "") if isinstance(item[1], dict) else "",
            ),
        )
        return {"practice": json.dumps(dict(ordered[-MAX_PRACTICE:]))}

    return await _change_profile(user, change)


# ---------------------------------------------------------------------------
# Account löschen
# ---------------------------------------------------------------------------
class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1, max_length=256)


async def _check_password(email: str, password: str) -> None:
    """Prüft das Passwort mit einer kurzen Anmeldung; einen anderen Weg bietet Appwrite nicht."""
    login_client = Client()
    login_client.set_endpoint(APPWRITE_ENDPOINT)
    login_client.set_project(APPWRITE_PROJECT_ID)
    try:
        await run_appwrite(
            Account(login_client).create_email_password_session,
            email=email,
            password=password,
            duration=60,
        )
    except AppwriteException as exc:
        if exc.code == 429:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Zu viele Versuche. Warte kurz und probiere es noch mal.",
            ) from None
        if exc.type in ("user_invalid_credentials", "general_argument_invalid"):
            # Nicht 401: Das hieße für die App, dass die Anmeldung abgelaufen ist.
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Das Passwort stimmt nicht.",
            ) from None
        raise


@app.post("/account/delete")
async def delete_account(
    request: DeleteAccountRequest,
    user: dict[str, Any] = Depends(get_authenticated_appwrite_user),
):
    """Löscht den eigenen Account samt Profilen und Olympiade-Versuchen. Das Passwort bestätigt es."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Appwrite is not configured",
        )
    user_id = user.get("$id")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session"
        )
    databases = get_databases()
    users = get_users()
    async with olympiad.attempts_lock(user_id), _get_completion_lock(user_id):
        try:
            await _check_password(user.get("email") or "", request.password)
            # Ändert nichts (wer angemeldet ist, ist aktiv), scheitert aber, wenn dem
            # API-Key users.write fehlt, und zwar bevor der Fortschritt weg ist.
            await run_appwrite(users.update_status, user_id=user_id, status=True)
            # Erst die Daten: Bleibt danach der Account stehen, kann man es wiederholen.
            await _delete_rows(databases, olympiad.ATTEMPTS, user_id)
            await _delete_rows(databases, APPWRITE_PROFILES_COLLECTION_ID, user_id)
            await run_appwrite(users.delete, user_id=user_id)
            return {"deleted": True}
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            raise _api_error(
                status.HTTP_502_BAD_GATEWAY, "Account konnte nicht gelöscht werden", exc
            )


@app.post("/lessons/complete")
async def complete_lesson(
    request: CompleteLessonRequest,
    user: dict[str, Any] = Depends(get_authenticated_appwrite_user),
):
    """Atomically update the authenticated user's progress after lesson completion."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Appwrite is not configured",
        )

    databases = get_databases()
    user_id = user.get("$id")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session")

    async with _get_completion_lock(user_id):
        try:
            profile = await _load_profile(databases, user_id)
            normalized_completed = _completed_lessons(profile)

            now = datetime.now(timezone.utc)
            today = now.date().isoformat()
            already_completed = any(
                isinstance(existing, dict)
                and existing.get("lessonId") == request.lesson_id
                or isinstance(existing, str)
                and existing == request.lesson_id
                for existing in normalized_completed
            )

            # XP serverseitig bestimmt: anhand der Schwierigkeit der in Appwrite
            # gespeicherten Lektion. Client-Werte (xp_reward/score/hearts_remaining)
            # werden ignoriert, damit Clients nicht mogeln konnen. Wiederholtes
            # Abschließen derselben Lektion gibt 0 XP.
            reward = (
                0
                if already_completed
                else await _lesson_xp_reward(databases, request.lesson_id)
            )

            # Es gilt der gespeicherte Herzstand; der Client kann ihn nur senken
            # (falls ein Herzverlust den Server vorher nicht erreicht hat).
            stored_hearts = profile.get("hearts")
            stored_hearts = MAX_HEARTS if stored_hearts is None else int(stored_hearts)
            new_hearts = min(request.hearts_remaining, stored_hearts)
            last_heart_regen = profile.get("last_heart_regen")
            if new_hearts >= MAX_HEARTS:
                last_heart_regen = None
            elif new_hearts < stored_hearts:
                last_heart_regen = last_heart_regen or now.isoformat()

            # Ging nur die Antwort verloren, versucht es die App noch einmal: Die XP
            # von heute bleiben dann im Eintrag stehen, statt auf 0 zu fallen.
            earned = reward or next(
                (
                    existing.get("xpEarned") or 0
                    for existing in normalized_completed
                    if existing.get("lessonId") == request.lesson_id
                    and str(existing.get("completedAt") or "")[:10] == today
                ),
                0,
            )

            entry = {
                "lessonId": request.lesson_id,
                "title": request.lesson_title,
                "category": request.lesson_category,
                "completedAt": now.isoformat(),
                "score": 100,
                "xpEarned": earned,
                "heartsRemaining": new_hearts,
                "timeSpentSeconds": request.time_spent_seconds,
            }
            updated_completed = [
                entry
                if isinstance(existing, dict)
                and existing.get("lessonId") == request.lesson_id
                else existing
                for existing in normalized_completed
            ]
            if not already_completed:
                updated_completed.append(entry)

            xp = int(profile.get("xp") or 0) + reward
            level = xp // 100 + 1
            streak = _next_streak(profile, now.date())

            await run_appwrite(
                databases.update_document,
                database_id=APPWRITE_DATABASE_ID,
                collection_id=APPWRITE_PROFILES_COLLECTION_ID,
                document_id=profile["$id"],
                data={
                    "completed_lessons": json.dumps(updated_completed),
                    "xp": xp,
                    "level": level,
                    "streak": streak,
                    "hearts": new_hearts,
                    "last_heart_regen": last_heart_regen,
                    "last_lesson_date": today,
                },
            )
            return {
                "xp": xp,
                "level": level,
                "streak": streak,
                "leveledUp": level > int(profile.get("level") or 1),
                "lessonEntry": entry,
            }
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            raise _api_error(
                status.HTTP_500_INTERNAL_SERVER_ERROR,
                "Appwrite-Fehler beim Abschließen der Lektion",
                exc,
            )
@app.get("/lessons", response_model=list[LessonResponse])
async def list_lessons(
    status_filter: Optional[str] = None, _: None = Depends(require_admin_mutation)
):
    """Listet alle Lektionen auf, optional gefiltert nach Status."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    databases = get_databases()

    queries = [AppwriteQuery.limit(500)]
    if status_filter:
        queries.append(AppwriteQuery.equal("status", status_filter))

    try:
        result = await run_appwrite(
            databases.list_documents,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            queries=queries,
        )
        lessons = []
        for doc in result["documents"]:
            challenge_data = doc.get("challenge") or {}
            if isinstance(challenge_data, str):
                challenge_data = json.loads(challenge_data)
            # lesson_type im Dokument ist "single" oder "combined" (aus
            # lesson_format gespeichert). "single" ist kein valider
            # LessonResponse-Wert, daher auf den Challenge-Typ abbilden;
            # "combined" beibehalten; fallback auf Challenge-Typ/Default.
            stored_lesson_type = doc.get("lesson_type")
            if stored_lesson_type == "single":
                lesson_type = challenge_data.get("type", "molecule_builder")
            elif stored_lesson_type == "combined":
                lesson_type = "combined"
            else:
                lesson_type = stored_lesson_type or challenge_data.get(
                    "type", "molecule_builder"
                )
            raw_order = doc.get("order")
            lessons.append(
                LessonResponse(
                    id=doc["$id"],
                    title=doc.get("title", ""),
                    category=doc.get("category", ""),
                    lesson_type=lesson_type,
                    status=doc.get("status", "draft"),
                    created_at=doc.get("$createdAt", ""),
                    topic=doc.get("topic"),
                    order=raw_order if isinstance(raw_order, int) else None,
                    difficulty=challenge_data.get("difficulty")
                    if isinstance(challenge_data, dict)
                    else None,
                )
            )
        return lessons
    except Exception as exc:  # noqa: BLE001
        raise _api_error(status.HTTP_500_INTERNAL_SERVER_ERROR, "Appwrite-Fehler", exc)


@app.get("/lessons/drafts", response_model=list[LessonResponse])
async def list_drafts(_: None = Depends(require_admin_mutation)):
    """Listet alle Lektionen mit Status 'draft' (für das Admin-Dashboard)."""
    return await list_lessons(status_filter="draft")


@app.post(
    "/lessons/import",
    response_model=LessonResponse,
    status_code=status.HTTP_201_CREATED,
)
async def import_lesson(
    request: ImportLessonRequest, _: None = Depends(require_admin_mutation)
):
    """Prüft ein eingefügtes Lektions-JSON und speichert es als Entwurf."""
    if len(request.json_text) > MAX_IMPORT_JSON_CHARS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Das JSON ist zu groß: höchstens 200 000 Zeichen.",
        )
    try:
        data = parse_lesson_json(request.json_text)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))

    try:
        lesson = LessonStructure(**data)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Die Lektion passt nicht zum Schema:\n"
            + "\n".join(format_validation_errors(exc)),
        )
    except TypeError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Die Lektion passt nicht zum Schema:\n" + str(exc),
        )

    try:
        validate_lesson(lesson)
        for task in _lesson_challenges(lesson):
            _require_playable(task)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Die Lektion ist inhaltlich nicht gültig: " + str(exc),
        )

    topic = (request.topic or "").strip() or lesson.title
    doc_id = await asyncio.to_thread(save_lesson_to_appwrite, lesson, topic, True)
    return _lesson_response(doc_id, lesson)


@app.post("/lessons/prompt")
async def lesson_prompt(request: PromptRequest, _: None = Depends(require_admin_mutation)) -> dict:
    """Liefert den exakten LLM-Prompt für den manuellen Import (kein LLM-Key nötig)."""
    if not request.topic.strip():
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Bitte gib ein Thema ein.")
    return {"prompt": build_import_prompt(request)}


@app.get("/lessons/{lesson_id}")
async def get_lesson(
    lesson_id: str, _: None = Depends(require_admin_mutation)
):
    """Gibt eine einzelne Lektion mit allen Details zurück."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    databases = get_databases()

    try:
        doc = await run_appwrite(
            databases.get_document,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=lesson_id,
        )
        return doc
    except AppwriteException as exc:
        if _is_appwrite_not_found(exc):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Lektion nicht gefunden",
            )
        raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc)
    except Exception as exc:  # noqa: BLE001
        raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc)


@app.post("/lessons/{lesson_id}/publish")
async def publish_lesson(
    lesson_id: str, _: None = Depends(require_admin_mutation)
):
    """Setzt eine Lektion von 'draft' auf 'published' (öffentlich im Lernpfad)."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    databases = get_databases()

    try:
        document = await run_appwrite(
            databases.get_document,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=lesson_id,
        )
        # Kombinierte Lektionen: jede Aufgabe in den Abschnitten einzeln prüfen.
        stored = _parse_json(document.get("challenge"))
        combined = document.get("lesson_type") == "combined" or (
            isinstance(stored, dict) and stored.get("type") == "combined"
        )
        if combined:
            for section in _stored_sections(document):
                task = _parse_json(section.get("challenge"))
                if task:
                    validate_challenge(Challenge(**task))
        else:
            if not isinstance(stored, dict):
                raise ValueError("Lesson has no readable challenge")
            validate_challenge(Challenge(**stored))
        doc = await run_appwrite(
            databases.update_document,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=lesson_id,
            data={
                "status": "published",
            },
        )
        return {
            "id": doc["$id"],
            "status": doc["status"],
            "message": "Lektion veröffentlicht",
        }
    except (ValidationError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Lektionen mit einer ungültigen Aufgabe können nicht veröffentlicht werden",
        ) from exc
    except AppwriteException as exc:
        if _is_appwrite_not_found(exc):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Lektion nicht gefunden",
            )
        raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc)
    except Exception as exc:  # noqa: BLE001
        raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc)


@app.delete("/lessons/{lesson_id}")
async def delete_lesson(
    lesson_id: str, _: None = Depends(require_admin_mutation)
):
    """Delete a lesson through the authenticated backend instead of from the browser."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Appwrite is not configured",
        )

    databases = get_databases()
    try:
        await run_appwrite(
            databases.delete_document,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=lesson_id,
        )
        return {"id": lesson_id, "deleted": True}
    except AppwriteException as exc:
        if _is_appwrite_not_found(exc):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Lektion nicht gefunden",
            )
        raise _api_error(
            status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler beim Löschen", exc
        )
    except Exception as exc:  # noqa: BLE001
        raise _api_error(
            status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler beim Löschen", exc
        )


@app.patch("/lessons/{lesson_id}")
async def update_lesson(
    lesson_id: str,
    payload: LessonUpdateRequest,
    _: None = Depends(require_admin_mutation),
):
    """Aktualisiert admin-editierbare Felder einer Lektion.

    Nicht übergebene Felder bleiben unverändert. Für das Difficulty-Feld wird
    das eingebettete Challenge-JSON aktualisiert.
    """
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Keine Änderungen übergeben",
        )

    for field in ("title", "category"):
        value = updates.get(field)
        if value is not None and not value.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Feld '{field}' darf nicht leer sein",
            )
        if isinstance(value, str):
            updates[field] = value.strip()

    databases = get_databases()

    difficulty = updates.pop("difficulty", None)
    if difficulty is not None:
        try:
            doc = await run_appwrite(
                databases.get_document,
                database_id=APPWRITE_DATABASE_ID,
                collection_id=APPWRITE_COLLECTION_ID,
                document_id=lesson_id,
            )
        except AppwriteException as exc:
            if _is_appwrite_not_found(exc):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Lektion nicht gefunden",
                ) from exc
            raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc) from exc
        raw_challenge = doc.get("challenge")
        challenge_data: Optional[dict] = None
        if isinstance(raw_challenge, str) and raw_challenge.strip():
            try:
                parsed = json.loads(raw_challenge)
                if isinstance(parsed, dict):
                    challenge_data = parsed
            except json.JSONDecodeError:
                challenge_data = None
        elif isinstance(raw_challenge, dict):
            challenge_data = dict(raw_challenge)
        if challenge_data is None and (sections := _stored_sections(doc)):
            challenge_data = {"type": "combined", "sections": sections}
        if challenge_data is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Diese Lektion hat keine lesbare Challenge; der Schwierigkeitsgrad kann nicht gesetzt werden",
            )
        challenge_data["difficulty"] = difficulty
        updates["challenge"] = json.dumps(challenge_data, ensure_ascii=False)

    try:
        doc = await run_appwrite(
            databases.update_document,
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=lesson_id,
            data=updates,
        )
    except AppwriteException as exc:
        if _is_appwrite_not_found(exc):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Lektion nicht gefunden",
            ) from exc
        raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc) from exc
    except Exception as exc:  # noqa: BLE001
        raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc)

    return {"id": doc.get("$id", lesson_id), "status": doc.get("status"), "updated": sorted(updates)}


@app.post("/lessons/reorder")
async def reorder_lessons(
    payload: LessonReorderRequest, _: None = Depends(require_admin_mutation)
):
    """Setzt das ``order``-Feld mehrerer Lektionen (0-basierte Reihenfolge im Lernpfad)."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    databases = get_databases()
    updated: list[str] = []
    for item in payload.updates:
        try:
            await run_appwrite(
                databases.update_document,
                database_id=APPWRITE_DATABASE_ID,
                collection_id=APPWRITE_COLLECTION_ID,
                document_id=item.id,
                data={"order": item.order},
            )
            updated.append(item.id)
        except AppwriteException as exc:
            if _is_appwrite_not_found(exc):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Lektion nicht gefunden: {item.id}",
                ) from exc
            raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc) from exc
        except Exception as exc:  # noqa: BLE001
            raise _api_error(status.HTTP_502_BAD_GATEWAY, "Appwrite-Fehler", exc)
    return {"updated": len(updated), "ids": updated}


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "chemvibe-backend"}


# ---------------------------------------------------------------------------
# Scraped-data ingestion endpoint (used by the Zyte spider)
# ---------------------------------------------------------------------------
class ScrapedDataRequest(BaseModel):
    spider: str = Field(..., description="Name of the spider that produced the items")
    items: list[dict[str, Any]] = Field(
        ..., description="Scraped items", max_length=MAX_INGEST_ITEMS
    )
    scraped_at: Optional[str] = Field(None, description="ISO timestamp when scraping occurred")


@app.post("/api/scraped-data", status_code=status.HTTP_201_CREATED)
@app.post("/scraped-data", status_code=status.HTTP_201_CREATED)
async def ingest_scraped_data(
    request: ScrapedDataRequest, _: None = Depends(require_spider_api_key)
):
    """Receives scraped items from the Zyte spider, structures them into a lesson
    via LangChain, and saves the lesson as a draft in Appwrite."""
    import logging

    logger = logging.getLogger("chemvibe.scraped_data")
    logger.info(
        "Received scraped data from spider=%s item_count=%d scraped_at=%s",
        request.spider,
        len(request.items),
        request.scraped_at,
    )
    for item in request.items:
        logger.debug("Scraped item: %s", item)

    if not request.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No scraped items received",
        )

    # Determine the topic from the scraped items (all items usually share one topic)
    topic = ""
    for item in request.items:
        if item.get("topic"):
            topic = item["topic"]
            break
    if not topic:
        topic = request.spider or "chemistry"

    # Convert scraped items into the raw_data format expected by structure_lesson
    raw_data = []
    for item in request.items:
        raw_data.append(
            {
                "url": item.get("url", ""),
                "status": "success",
                "data": {
                    "title": item.get("title", ""),
                    "text": item.get("text", ""),
                    "html": item.get("html", ""),
                    "language": item.get("language", ""),
                    "category": item.get("category", ""),
                    "topic": item.get("topic", ""),
                    "source": item.get("source", ""),
                    "scraped_at": item.get("scraped_at", ""),
                },
            }
        )

    try:
        # Structure the scraped data into a lesson via LangChain LLM
        lesson = await structure_lesson(topic, raw_data, "medium")

        # Save the lesson as a draft in Appwrite (blockierender SDK-Call über
        # Worker-Thread, um das Event-Loop nicht zu blockieren)
        doc_id = await asyncio.to_thread(save_lesson_to_appwrite, lesson, topic)

        return {
            "status": "ok",
            "message": "Scraped data processed into a lesson draft",
            "spider": request.spider,
            "lesson_id": doc_id,
            "title": lesson.title,
            "category": lesson.category,
            "lesson_status": "draft",
            "items_received": len(request.items),
            "scraped_at": request.scraped_at,
        }
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise _api_error(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "Fehler bei der Verarbeitung der gescrapten Daten",
            exc,
        )


# Erst hier, weil olympiad.py die Helfer von oben braucht.
import olympiad  # noqa: E402

app.include_router(olympiad.router)
