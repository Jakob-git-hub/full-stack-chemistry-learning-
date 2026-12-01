"""
ChemVibe Backend – Agentenbasierter Lektionen- & Aufgaben-Generator
FastAPI + LangChain + Zyte + Appwrite

Architektur (Agenten-Workflow):
1. LangChain LLM plant das Scraping (welche URLs für ein Thema)
2. Zyte API holt die Rohdaten
3. LangChain LLM strukturiert die Rohdaten in eine JSON-Lektion
   (title, category, theory, challenge mit Molekül-Puzzle für den React-Baukasten)
4. Appwrite Python SDK speichert die Lektion als status: "draft"

Alle API-Schlüssel und Konfigurationen über os.getenv().
"""

import asyncio
import ipaddress
import json
import logging
import os
import re
import socket
import time
from collections.abc import Callable
from datetime import datetime, timezone
from typing import Any, Optional

from dotenv import load_dotenv
from pydantic import ValidationError

load_dotenv()

import httpx
from appwrite.client import Client
from appwrite.exception import AppwriteException
from appwrite.id import ID
from appwrite.query import Query as AppwriteQuery
from appwrite.services.account import Account
from appwrite.services.databases import Databases
from fastapi import Depends, FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.output_parsers import StrOutputParser

# LangChain imports
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field

logger = logging.getLogger("chemvibe.security")

# ---------------------------------------------------------------------------
# Environment configuration
# ---------------------------------------------------------------------------
APPWRITE_ENDPOINT = os.getenv("APPWRITE_ENDPOINT", "https://cloud.appwrite.io/v1")
APPWRITE_PROJECT_ID = os.getenv("APPWRITE_PROJECT_ID", "")
APPWRITE_API_KEY = os.getenv("APPWRITE_API_KEY", "")
APPWRITE_DATABASE_ID = os.getenv("APPWRITE_DATABASE_ID", "chemvibe")
APPWRITE_COLLECTION_ID = os.getenv("APPWRITE_COLLECTION_ID", "lessons")

ZYTE_API_KEY = os.getenv("ZYTE_API_KEY", "")
ZYTE_API_URL = os.getenv("ZYTE_API_URL", "https://api.zyte.com/v1/extract")

LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_API_URL = os.getenv("LLM_API_URL", "https://integrate.api.nvidia.com/v1")
LLM_MODEL = os.getenv("LLM_MODEL", "nvidia/nemotron-3.5-super-49b-v1")

ALLOWED_ORIGINS_RAW = os.getenv("ALLOWED_ORIGINS", "")
ALLOWED_ORIGINS = [o.strip() for o in ALLOWED_ORIGINS_RAW.split(",") if o.strip()] if ALLOWED_ORIGINS_RAW else []

# ---------------------------------------------------------------------------
# Authentication / authorization configuration
# ---------------------------------------------------------------------------
# Other admin-facing backend endpoints use this API key.
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY", "")
# Appwrite user IDs allowed to generate lessons through the dashboard.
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
RATE_LIMIT_REQUESTS = int(os.getenv("RATE_LIMIT_REQUESTS", "60"))  # requests per window
RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "60"))
_rate_limit_state: dict[str, list[float]] = {}


def _client_ip(request: Request) -> str:
    """Best-effort client IP for rate limiting (respects a single proxy hop)."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit_exceeded(request: Request) -> bool:
    """Return True if the client has exceeded the rate limit, recording the hit."""
    now = time.time()
    window_start = now - RATE_LIMIT_WINDOW_SECONDS
    ip = _client_ip(request)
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
async def require_admin_api_key(x_admin_api_key: Optional[str] = Header(None)) -> None:
    """Protect admin-facing mutating endpoints with ADMIN_API_KEY.

    When ADMIN_API_KEY is not configured (local dev / demo), the endpoint stays
    open but a warning is logged so the misconfiguration is visible.
    """
    if not ADMIN_API_KEY:
        logger.warning(
            "ADMIN_API_KEY is not configured; admin endpoint accessed without auth"
        )
        return
    if not x_admin_api_key or not _constant_time_compare(x_admin_api_key, ADMIN_API_KEY):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin API key required",
        )


def require_appwrite_admin(
    x_appwrite_jwt: str | None = Header(None),
) -> None:
    """Verify an Appwrite session and require its user ID in the admin allowlist."""
    if not APPWRITE_ADMIN_USER_IDS:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin Appwrite users are not configured",
        )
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
    except AppwriteException:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Appwrite session",
        ) from None

    if user.get("$id") not in APPWRITE_ADMIN_USER_IDS:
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
        logger.warning(
            "SPIDER_API_KEY is not configured; ingestion endpoint accessed without auth"
        )
        return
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
    if len(a) != len(b):
        return False
    result = 0
    for x, y in zip(a, b):
        result |= ord(x) ^ ord(y)
    return result == 0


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
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.0.0.0/24"),
    ipaddress.ip_network("192.0.2.0/24"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("198.51.100.0/24"),
    ipaddress.ip_network("203.0.113.0/24"),
    ipaddress.ip_network("224.0.0.0/4"),
    ipaddress.ip_network("240.0.0.0/4"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
    ipaddress.ip_network("ff00::/8"),
]


def _hostname_resolves_only_to_public_ips(host: str) -> bool:
    """Return True only if the hostname resolves and every address is public.

    An unresolvable hostname is rejected rather than allowed through, so it
    cannot bypass the SSRF filter (closes the "unresolvable hostnames pass the
    filter" weakness).
    """
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return False
    if not infos:
        return False
    resolved_any = False
    for info in infos:
        try:
            addr = ipaddress.ip_address(info[4][0])
        except (ValueError, IndexError):
            continue
        resolved_any = True
        if any(addr in net for net in _PRIVATE_NETWORKS):
            return False
    return resolved_any


def is_allowed_url(url: str) -> bool:
    """Return True only for http/https URLs that resolve to public IP addresses.

    Blocks private/reserved ranges (RFC 1918, loopback, link-local, metadata,
    multicast, documentation ranges) to mitigate SSRF when URLs are chosen by
    the LLM or supplied by external callers.

    Hostnames that cannot be resolved are rejected instead of allowed, and
    every resolved address must be public. Re-invoke immediately before the
    outbound request to narrow DNS rebinding / TOCTOU windows, since the
    hostname may resolve differently by the time the remote fetcher connects.
    """
    try:
        parsed = httpx.URL(url)
    except Exception:
        return False
    if parsed.scheme not in ("http", "https"):
        return False
    host = parsed.host
    if not host:
        return False
    try:
        addr = ipaddress.ip_address(host)
    except ValueError:
        # Hostname: every resolved address must be public; an unresolvable
        # hostname is rejected rather than allowed through.
        return _hostname_resolves_only_to_public_ips(host)
    return not any(addr in net for net in _PRIVATE_NETWORKS)


# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------
app = FastAPI(
    title="ChemVibe Backend",
    description="Agentenbasierter Lektionen- und Aufgaben-Generator mit LangChain",
    version="2.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next: Callable) -> JSONResponse:
    """Simple per-IP sliding-window rate limiter applied to all requests."""
    if rate_limit_exceeded(request):
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": "Rate limit exceeded. Please try again later."},
            headers={"Retry-After": str(RATE_LIMIT_WINDOW_SECONDS)},
        )
    return await call_next(request)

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
class GenerateLessonRequest(BaseModel):
    topic: str = Field(..., description="Chemie-Thema, z.B. 'Nukleophile Substitution'")
    difficulty: Optional[str] = Field("medium", description="easy | medium | hard")


class LessonResponse(BaseModel):
    id: str
    title: str
    category: str
    status: str
    created_at: str


class Challenge(BaseModel):
    type: str = "molecule_builder"
    question: str
    difficulty: str
    target_smiles: Optional[str] = None
    target_atoms: Optional[list[dict[str, Any]]] = None
    target_bonds: Optional[int] = Field(
        None,
        description="Total bond order in the target molecule; double bonds count as 2.",
    )
    preplaced_atoms: Optional[list[dict[str, Any]]] = None
    palette_atoms: list[dict[str, str]]


class LessonStructure(BaseModel):
    title: str
    category: str
    theory: str
    challenge: Challenge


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
# Schritt 1: LangChain LLM plant das Scraping
# ---------------------------------------------------------------------------
async def plan_scraping(topic: str) -> list[str]:
    """
    Das LangChain LLM entscheidet, welche URLs über Zyte abgerufen werden sollen.
    Gibt eine Liste von URLs zurück.
    """
    llm = get_llm(temperature=0.3)

    system_prompt = """
Du bist ein erfahrener Chemie-Rechercheur. Gegeben ein Thema aus der Organischen Chemie,
entscheide du, welche Webseiten (URLs) am besten geeignet sind, um verlässliche,
strukturierte Informationen zu diesem Thema zu sammeln.

Antworte ausschließlich mit einem JSON-Array von URL-Strings, z.B.:
["https://en.wikipedia.org/wiki/Nucleophilic_substitution", "https://www.masterorganicchemistry.com/2017/12/04/sn2-reactions/"]

Wähle seriöse Bildungsquellen (Wikipedia, MasterOrganicChemistry, ChemLibreTexts, university-Webseiten).
Keine Erklärungen, kein Markdown, nur das JSON-Array.
""".strip()

    user_prompt = f"Thema: {topic}"

    messages = [
        SystemMessage(content=system_prompt),
        HumanMessage(content=user_prompt),
    ]
    chain = llm | StrOutputParser()
    content = await run_llm_with_timeout(chain, messages)

    # JSON-Array aus der Antwort extrahieren
    try:
        urls = json.loads(content)
        if isinstance(urls, list) and all(isinstance(u, str) for u in urls):
            return urls
    except (json.JSONDecodeError, TypeError):
        pass

    # Fallback: URLs aus dem Text extrahieren
    urls = re.findall(r'https?://[^\s"\']+', content)
    if urls:
        return urls

    # Letzter Fallback: Wikipedia
    return [f"https://en.wikipedia.org/wiki/{topic.replace(' ', '_')}"]


# ---------------------------------------------------------------------------
# Schritt 2: Zyte Daten holen (httpx, da LangChain kein natives Zyte-Tool hat)
# ---------------------------------------------------------------------------
async def fetch_with_zyte(urls: list[str]) -> list[dict[str, Any]]:
    """
    Ruft die Zyte-Extraktions-API für jede URL auf und gibt die Rohdaten zurück.
    """
    if not ZYTE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ZYTE_API_KEY ist nicht konfiguriert",
        )

    results: list[dict[str, Any]] = []

    async with httpx.AsyncClient(timeout=60.0) as client:
        for url in urls:
            # Validate immediately before the outbound request: the hostname
            # may be rebound between an earlier check and the remote fetch
            # (DNS rebinding / TOCTOU), so the connected address must be
            # public at request time. Zyte performs the actual remote fetch,
            # so this is the last validation point inside this process.
            if not is_allowed_url(url):
                logger.warning("SSRF: blocked disallowed URL %s", url)
                results.append(
                    {
                        "url": url,
                        "status": "error",
                        "error": "URL nicht erlaubt (private oder reservierte Adresse)",
                    }
                )
                continue
            try:
                response = await client.post(
                    ZYTE_API_URL,
                    auth=(ZYTE_API_KEY, ""),
                    json={"url": url},
                )
                if response.status_code == 200:
                    data = response.json()
                    results.append(
                        {
                            "url": url,
                            "status": "success",
                            "data": data,
                        }
                    )
                else:
                    results.append(
                        {
                            "url": url,
                            "status": "error",
                            "error": f"Zyte returned {response.status_code}: {response.text}",
                        }
                    )
            except Exception as exc:  # noqa: BLE001
                results.append(
                    {
                        "url": url,
                        "status": "error",
                        "error": str(exc),
                    }
                )

    return results


# ---------------------------------------------------------------------------
# Schritt 3: LangChain LLM strukturiert in JSON-Lektion
# ---------------------------------------------------------------------------
async def structure_lesson(
    topic: str, raw_data: list[dict[str, Any]], difficulty: str
) -> LessonStructure:
    """
    Das LangChain LLM analysiert die gescrapten Rohdaten und generiert eine
    strukturierte JSON-Lektion mit title, category, theory und challenge
    (Molekül-Puzzle für den React-Baukasten).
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

    system_prompt = """
Du bist ein erfahrener Chemie-Didaktik-Experte und erstellst Lektionen für eine
gamifizierte Lernplattform im Duolingo-Stil.

Gegeben sind gescrapten Rohdaten zu einem Chemie-Thema. Erstelle daraus eine
strukturierte Lektion im folgenden JSON-Format:

{
  "title": "Titel der Lektion",
  "category": "z.B. Reaktionsmechanismen",
  "theory": "Kurze, verständliche Erklärung im Duolingo-Stil (freundlich, motivierend, einfach)",
  "challenge": {
    "type": "molecule_builder",
    "question": "Die konkrete Fragestellung für den Nutzer (z.B. 'Baue das Produkt einer nukleophilen Substitution von Chlormethan mit Hydroxid-Ion')",
    "difficulty": "easy | medium | hard",
    "target_smiles": "SMILES-String der Zielstruktur, z.B. 'CO' für Methanol",
    "target_atoms": [
      {"type": "carbon", "x": 200, "y": 200},
      {"type": "oxygen", "x": 280, "y": 200},
      {"type": "hydrogen", "x": 140, "y": 160}
    ],
    "target_bonds": 5,
    "preplaced_atoms": [],
    "palette_atoms": [
      {"type": "carbon", "symbol": "C", "name": "Kohlenstoff"},
      {"type": "hydrogen", "symbol": "H", "name": "Wasserstoff"},
      {"type": "oxygen", "symbol": "O", "name": "Sauerstoff"}
    ]
  }
}

Wichtige Regeln:
- theory: Maximal 3-4 Sätze, einfach und motivierend geschrieben.
- challenge: Ein konkretes Molekül-Puzzle, das zum Thema passt.
- target_smiles: Ein valider SMILES-String für die Zielmolekül-Struktur.
- target_atoms: Liste von Atomen mit Typ und Position (x, y im Canvas-Koordinatensystem).
- target_bonds: Summe der Bindungsordnungen; Einfachbindungen zählen 1, Doppelbindungen 2.
- preplaced_atoms: Atome, die bereits auf dem Canvas platziert sind (bei easy/medium).
- palette_atoms: Verfügbare Atom-Typen für den Nutzer.
- Antworte AUSSCHLIESSLICH mit dem JSON-Objekt, kein Markdown, kein Erklärtext.
""".strip()

    user_prompt = f"""
Thema: {topic}
Schwierigkeitsgrad: {difficulty}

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
        return LessonStructure(**lesson_data)
    except ValidationError as exc:
        raise _api_error(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "LLM-Antwort entspricht nicht dem erwarteten Schema",
            exc,
        )


# ---------------------------------------------------------------------------
# Schritt 4: In Appwrite speichern (als Draft)
# ---------------------------------------------------------------------------
def save_lesson_to_appwrite(lesson: LessonStructure, topic: str) -> str:
    """
    Speichert die generierte Lektion in der Appwrite-Collection `lessons`
    mit dem Status 'draft'. Gibt die Dokument-ID zurück.
    """
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    databases = get_databases()

    document = {
        "title": lesson.title,
        "category": lesson.category,
        "theory": lesson.theory,
        "challenge": lesson.challenge.model_dump(),
        "status": "draft",
        "topic": topic,
    }

    try:
        result = databases.create_document(
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=ID.unique(),
            data=document,
        )
        return result["$id"]
    except Exception as exc:  # noqa: BLE001
        raise _api_error(
            status.HTTP_500_INTERNAL_SERVER_ERROR, "Appwrite-Fehler beim Speichern", exc
        )


# ---------------------------------------------------------------------------
# API-Endpunkte
# ---------------------------------------------------------------------------
@app.get("/")
async def root():
    return {
        "service": "ChemVibe Backend",
        "version": "2.1.0",
        "workflow": "agent-based lesson generator (LangChain plan → Zyte → LangChain structure → Appwrite draft)",
        "endpoints": [
            "POST /generate-agent-lesson",
            "GET /admin/access",
            "GET /lessons",
            "GET /lessons/drafts",
            "GET /lessons/{lesson_id}",
            "POST /lessons/{lesson_id}/publish",
        ],
    }


@app.post("/generate-agent-lesson", response_model=LessonResponse, status_code=status.HTTP_201_CREATED)
async def generate_agent_lesson(
    request: GenerateLessonRequest, _: None = Depends(require_appwrite_admin)
):
    """
    Agentenbasierter Lektions-Generator mit LangChain.

    Workflow:
    1. LangChain LLM plant das Scraping (welche URLs für das Thema?)
    2. Zyte holt die Rohdaten von den URLs
    3. LangChain LLM strukturiert die Rohdaten in eine JSON-Lektion
    4. Speichern in Appwrite als status: "draft"
    """
    topic = request.topic.strip()
    if not topic:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Topic darf nicht leer sein",
        )

    try:
        # Schritt 1: LangChain LLM plant das Scraping
        urls = await plan_scraping(topic)

        # Schritt 2: Zyte holt die Daten
        raw_data = await fetch_with_zyte(urls)

        # Schritt 3: LangChain LLM strukturiert in JSON-Lektion
        lesson = await structure_lesson(topic, raw_data, request.difficulty)

        # Schritt 4: In Appwrite als Draft speichern
        doc_id = save_lesson_to_appwrite(lesson, topic)

        return LessonResponse(
            id=doc_id,
            title=lesson.title,
            category=lesson.category,
            status="draft",
            created_at=datetime.now(timezone.utc).isoformat(),
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise _api_error(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "Unerwarteter Fehler bei der Lektions-Generierung",
            exc,
        )


@app.get("/admin/access")
async def verify_admin_access(_: None = Depends(require_appwrite_admin)):
    """Confirm that the authenticated Appwrite user is authorized for the dashboard."""
    return {"authorized": True}


@app.get("/lessons", response_model=list[LessonResponse])
async def list_lessons(
    status_filter: Optional[str] = None, _: None = Depends(require_admin_api_key)
):
    """Listet alle Lektionen auf, optional gefiltert nach Status."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    databases = get_databases()

    queries = []
    if status_filter:
        queries.append(AppwriteQuery.equal("status", status_filter))

    try:
        result = databases.list_documents(
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            queries=queries,
        )
        lessons = []
        for doc in result["documents"]:
            lessons.append(
                LessonResponse(
                    id=doc["$id"],
                    title=doc.get("title", ""),
                    category=doc.get("category", ""),
                    status=doc.get("status", "draft"),
                    created_at=doc.get("$createdAt", ""),
                )
            )
        return lessons
    except Exception as exc:  # noqa: BLE001
        raise _api_error(status.HTTP_500_INTERNAL_SERVER_ERROR, "Appwrite-Fehler", exc)


@app.get("/lessons/drafts", response_model=list[LessonResponse])
async def list_drafts(_: None = Depends(require_admin_api_key)):
    """Listet alle Lektionen mit Status 'draft' (für das Admin-Dashboard)."""
    return await list_lessons(status_filter="draft")


@app.get("/lessons/{lesson_id}")
async def get_lesson(
    lesson_id: str, _: None = Depends(require_admin_api_key)
):
    """Gibt eine einzelne Lektion mit allen Details zurück."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    databases = get_databases()

    try:
        doc = databases.get_document(
            database_id=APPWRITE_DATABASE_ID,
            collection_id=APPWRITE_COLLECTION_ID,
            document_id=lesson_id,
        )
        return doc
    except Exception as exc:  # noqa: BLE001
        raise _api_error(
            status.HTTP_404_NOT_FOUND, "Lektion nicht gefunden", exc
        )


@app.post("/lessons/{lesson_id}/publish")
async def publish_lesson(
    lesson_id: str, _: None = Depends(require_admin_api_key)
):
    """Setzt eine Lektion von 'draft' auf 'published' (öffentlich im Lernpfad)."""
    if not APPWRITE_PROJECT_ID or not APPWRITE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Appwrite-Credentials sind nicht konfiguriert",
        )

    databases = get_databases()

    try:
        doc = databases.update_document(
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
    except Exception as exc:  # noqa: BLE001
        raise _api_error(
            status.HTTP_404_NOT_FOUND,
            "Lektion nicht gefunden oder konnte nicht veröffentlicht werden",
            exc,
        )


@app.get("/admin/verify")
async def admin_verify(_: None = Depends(require_admin_api_key)):
    """Prüft, ob der übermittelte Admin-API-Key gültig ist."""
    return {"valid": True}


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "chemvibe-backend"}


# ---------------------------------------------------------------------------
# Scraped-data ingestion endpoint (used by the Zyte spider)
# ---------------------------------------------------------------------------
class ScrapedDataRequest(BaseModel):
    spider: str = Field(..., description="Name of the spider that produced the items")
    items: list[dict[str, Any]] = Field(..., description="Scraped items")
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

        # Save the lesson as a draft in Appwrite
        doc_id = save_lesson_to_appwrite(lesson, topic)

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
