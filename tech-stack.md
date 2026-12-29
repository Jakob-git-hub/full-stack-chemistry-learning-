# Tech Stack & Architecture Guide for AI Agents & Developers

Welcome to the **ChemVibe** project repository! This file serves as the single source of truth for the project's technology stack, architecture, and coding guidelines. Any AI agent (like GitHub Copilot, Cursor, etc.) or human developer working on this codebase must adhere to the specifications outlined below.

---

## 1. Project Overview

**ChemVibe** is a gamified, Duolingo-style learning platform for organic chemistry. It combines a modern React frontend (Vite + Tailwind CSS) with a FastAPI backend (LangChain + Zyte + Appwrite) and a Scrapy spider for content scraping deployed to Zyte Scrapy Cloud.

---

## 2. Tech Stack Components

### Frontend (`/frontend`)
* **Framework:** React 18
* **Build Tool:** Vite (Port 5173)
* **Styling:** Tailwind CSS
* **Database Client:** Appwrite Web SDK v10
* **Testing:** Vitest + ESLint
* **Design:** "Baukasten", a molecular model kit in a foam case. Learning screens are calm and flat; only the landing page is fancy. Orange means "next step" and appears on one button per view. Tokens and rules live in `frontend/src/index.css`, the reasoning in `docs/design/redesign-2026-12-28/README.md`.
* **Font:** ChemVibe Sans, self-hosted in `frontend/src/assets/fonts` (licence beside it)

### Backend (`/backend` - Hosted on Heroku)
* **Language/Framework:** Python 3.x with **FastAPI**
* **AI Agent:** **LangChain** (ChatOpenAI, StrOutputParser) for lesson generation
* **Data Extraction:** **Zyte API** for web scraping educational chemistry content
* **Database Sync:** Appwrite Python Server SDK v10
* **Testing:** Pytest
* **Process:** `uvicorn main:app` (Procfile)

### Scrapy Spider (`/chem_spider` - Deploy to Zyte Scrapy Cloud)
* **Framework:** Scrapy 2.x
* **Spider:** `chemistry.py` – scrapes chemistry educational pages
- **Deploy:** Zyte Scrapy Cloud via `scrapy.cfg` (project = chem)
- **Pipeline:** Saves JSON + POSTs to FastAPI backend
- **API Trigger:** `POST https://app.zyte.com/api/runspider.json`

### Database (Appwrite Cloud)
* **Service:** Appwrite Cloud (https://fra.cloud.appwrite.io/v1)
* **Project:** ChemLeaner (`6ae104eb001d990f63e6`)
* **Collections:**
  * `lessons`: title, category, theory, challenge (JSON), status ("draft"|"published"), topic, order
  * `user_profiles`: user_id, xp, streak, hearts, level, last_heart_regen, completed_lessons

---

## 3. Repository Structure (Monorepo)

```text
chem-vibe-project/
│
├── frontend/                 # React 18 + Vite + Tailwind + Appwrite Web SDK
│   ├── src/
│   │   ├── App.jsx           # Main app: AuthProvider, UserProfileProvider, Views
│   │   ├── main.jsx          # React 18 createRoot, Appwrite ping after mount
│   │   ├── components/
│   │   │   ├── MoleculeBuilder.jsx   # SVG molecule builder (drag-drop, bonds, validation)
│   │   │   ├── LessonActivity.jsx    # Picks the exercise for each task type (components/lesson/)
│   │   │   ├── AdminDashboard.jsx    # Draft management (list, view, publish, delete)
│   │   │   ├── AuthForm.jsx          # Login/register modal
│   │   │   ├── Header.jsx            # Header for every view: navigation, streak, hearts, theme, account menu
│   │   │   ├── LearningPath.jsx      # Learning path; every lesson is a cut-out in its molecule's shape
│   │   │   ├── landing/              # Landing page for newcomers
│   │   │   ├── kit/                  # Shared parts: icons, dialog, tabs, fields, switch
│   │   │   ├── LessonInProgress.jsx  # During-lesson: theory, callouts, progress, hearts, pause
│   │   │   ├── LessonResult.jsx      # After-lesson: the built molecule turns into a 3D model; XP, streak, share
│   │   │   ├── Profile.jsx           # Profile: overview, history, badges, settings tabs
│   │   │   ├── LessonHistory.jsx     # Completed lessons list with filter & retry
│   │   │   └── AchievementBadge.jsx  # Single locked/unlocked badge with progress
│   │   ├── context/
│   │   │   ├── AuthContext.jsx       # Appwrite Account auth (session, register, login, logout)
│   │   │   └── UserProfileContext.jsx # User progress (XP, streak, hearts, level, achievements, lesson history, streak freeze, daily goal, settings, demo persistence)
│   │   └── services/
│   │       └── appwrite.js           # Appwrite client config + fetch functions
│   ├── index.html            # Entry point with <div id="root"></div>
│   ├── package.json, vite.config.js, tailwind.config.js
│   └── .env                  # Appwrite config
│
├── backend/                  # FastAPI + LangChain + Zyte + Appwrite (Heroku)
│   ├── main.py               # Agent workflow: Plan → Scrape → Structure → Save Draft
│   ├── requirements.txt, Procfile, .env.example, test_main.py
│
├── chem_spider/              # Scrapy spider (Zyte Scrapy Cloud deploy)
│   ├── spiders/chemistry.py  # Main spider (URLs, topic, category, difficulty)
│   ├── items.py, middlewares.py, pipelines.py, settings.py
│
├── scrapy.cfg                # Scrapy config (ROOT level for Zyte deploy)
├── spider-requirements.txt   # Python deps for spider
├── .env.spider.example       # Spider env variables
│
├── tech-stack.md             # This file (Agent & Developer guidelines)
├── SESSION_CONTEXT.md        # Session context for future work
├── SPIDER_README.md          # Spider documentation
├── .github/workflows/ci-cd.yml # CI/CD: frontend lint/test/build, backend ruff/pytest, deploy Pages
└── README.md
```

---

## 4. Rules for AI Agents Contributing Code

1. **Maintain the Vibe:** All UI changes must preserve the warm, organic, student-friendly aesthetic. Avoid harsh, default Bootstrap styling.
2. **Keep Separation Clean:** Do not mix Python backend code into the frontend folder or vice versa.
3. **Environment Variables:** Never hardcode API keys, Appwrite endpoints, or Zyte tokens. Always reference them via `.env` or environment configuration.
4. **Appwrite Ping:** Never call `client.ping()` at module level in `appwrite.js`. Call it after React mounts in `main.jsx` (non-blocking) to avoid white screen on startup.
5. **Demo Mode:** When Appwrite is not configured, the frontend should gracefully fall back to demo data (demo lessons, local state for XP/hearts).
6. **Zyte Spider:** `scrapy.cfg` must remain at the repository root for Zyte Scrapy Cloud deployment to work.
7. **Pull Requests:** Create feature branches from `main`, open PRs targeting `main`. Review before merging.

---

## 5. Frontend Views & State

| View | Route/State | Description |
|------|-------------|-------------|
| Skill Tree | `view="skilltree"` | Learning path grouped by category. Newcomers (no account, lesson or draft) see the landing page above it |
| Lesson In Progress | `view="lesson-in-progress"` | During-lesson: theory cards, Did-you-know callouts, progress bar, hearts, pause/resume, Molecule Builder |
| Lesson Result | `view="lesson-result"` | After-lesson: 3D model of the molecule, XP, time, hearts, streak, next lesson, share |
| Profile | `view="profile"` | Profile overview with tabs: overview, history, badges, settings |
| Auth | `view="auth"` | Login/Register modal |
| Admin | `showAdmin=true` | Appwrite-authenticated lesson generation, draft review, publish/delete (Ctrl+Shift+A) |

---

## 6. Frontend Components & Gamification

### New Components

| Component | Path | Description |
|-----------|------|-------------|
| LessonInProgress | `src/components/LessonInProgress.jsx` | During-lesson screen: theory cards, progress indicator, hearts, pause/resume, and lesson activity |
| LessonActivity | `src/components/LessonActivity.jsx` | Picks the exercise: molecule builder, tutorial, quiz, sorting, reaction, spectrum or retrosynthesis |
| LessonResult | `src/components/LessonResult.jsx` | After-lesson screen: the drawing unfolds into a 3D model; XP, time, hearts, streak, next lesson, repeat, back to the path, share |
| Profile | `src/components/Profile.jsx` | Profile section with tabs: overview (avatar, level, XP bar, streak, hearts, stats), history, badges, settings |
| LessonHistory | `src/components/LessonHistory.jsx` | Completed lessons list with category filter, retry button, empty state |
| AchievementBadge | `src/components/AchievementBadge.jsx` | Single badge: locked/unlocked state, progress bar, icon |
| LearningPath | `src/components/LearningPath.jsx` | Learning path with the next lesson on top |
| Landing | `src/components/landing/Landing.jsx` | Landing page for newcomers |

### Achievements (Badges)
Defined in `UserProfileContext.jsx` (`ACHIEVEMENT_DEFINITIONS`):
- **Erstes Molekül** — 1 Lektion abgeschlossen
- **Organic Chemistry Novice** — 3 Lektionen der Kategorie "Organic Chemistry"
- **7-Tage-Streak** — Streak von 7 Tagen
- **100 XP** — 100 Gesamt-XP gesammelt
- **Perfektionist** — Lektion mit 3 verbleibenden Herzen abgeschlossen

### Gamification Features
- **Level:** `Level = floor(XP / 100) + 1`, XP-Bar mit Fortschritt zum nächsten Level
- **Streak:** Einmal pro Kalendertag erhöhbar, Datum basiert, Flame-Icon
- **Hearten:** Max. 3, regenerieren alle 30 Minuten, Verlust bei falschem Versuch
- **Streak Freeze:** Schützt den Streak bei verpasstem Tag (begrenzte Anzahl)
- **Tagesziel:** XP-Tagesziel mit Fortschrittsbalken
- **Demo-Modus:** Fortschritte werden unter `chemvibe_demo_profile` in localStorage persistiert

---

## 7. Backend Agent Workflow

1. **Plan:** LLM decides which URLs to scrape for a chemistry topic
2. **Scrape:** Zyte Extraction API fetches raw data from URLs
3. **Structure:** LLM structures raw data into JSON lesson (title, category, theory, and a requested molecule-builder, tutorial, or quiz challenge)
4. **Save:** Appwrite Python SDK saves lesson as `status: "draft"`

---

## 8. CI/CD (GitHub Actions)

Workflow (`.github/workflows/ci-cd.yml`):
- **frontend:** ESLint + Vitest + Vite build
- **backend:** Ruff + Pytest
- **spider:** install `spider-requirements.txt` → `scrapy check` (validates the Scrapy project without network calls; `scrapy.cfg` stays at repo root)

**Frontend deployment:** handled by the Appwrite GitHub integration (Appwrite Hosting builds and deploys on push to `main`); there is no `appwrite-deploy` job in CI.

---

## 9. Appwrite Collections Required

### `lessons`
- `title` (string), `category` (string), `theory` (string)
- `challenge` (string, JSON; `type` is a task type from `backend/LESSON_JSON_TEMPLATE.md`, or `combined` with `sections`), `status` (string: "draft" | "published")
- `topic` (string), `order` (integer); dates come from `$createdAt` and `$updatedAt`

The admin generator sends the selected `lesson_type` to the Heroku
`POST /generate-agent-lesson` endpoint. Omitted types default to
`molecule_builder` for older clients and spider ingestion. Tutorial challenges
contain guided `steps`; quiz challenges contain `options`, `correct_option_id`,
and `explanation`. The frontend renders the activity from the saved
`challenge.type` payload.

### `user_profiles`
- `user_id` (string), `xp` (integer), `streak` (integer)
- `hearts` (integer), `level` (integer)
- `last_heart_regen` (datetime), `completed_lessons` (array)

---

## 9. Open Pull Requests

| PR | Branch | Description |
|----|--------|-------------|
| #1 | `feat/fix-white-screen-and-appwrite-demo-mode` | Fix white screen on app startup + Appwrite demo mode |
| #2 | `feat/zyte-spider` | Add Zyte Scrapy spider for chemistry content scraping |

**Recommendation:** Merge PR #1 first (fixes white screen), then PR #2 (spider project).

---

Erstellt: 2026-10-28
Projekt: ChemVibe – Gamified Organic Chemistry Learning Platform
Stack: React 18 + Vite + Tailwind + Appwrite (Frontend) | FastAPI + LangChain + Zyte + Appwrite (Backend) | Scrapy (Spider)
