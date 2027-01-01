# CLAUDE.md

ChemVibe is a gamified, Duolingo-style platform for learning organic chemistry.
UI text, code comments and most docs are in **German**; keep new user-facing
strings and comments German.

## Layout

| Path | What it is |
|------|------------|
| `frontend/` | React 18 + Vite + Tailwind app, Appwrite Web SDK |
| `backend/` | FastAPI service, almost all in `main.py` (~3200 lines); olympiad problems and attempts in `olympiad.py`, their scoring in `grading.py` |
| `chem_spider/` | Scrapy spider; `scrapy.cfg` must stay at the repo root (Zyte deploy) |
| `scripts/setup-env.sh` | Creates missing `.env` files from the templates |

## Commands

In a cloud-synced folder (OneDrive, iCloud), npm, Vitest and Vite can hang. To lint, test or build, use the `verify` skill if the repo lives in one.

Frontend (in `frontend/`):

```bash
npm ci
npm run dev      # port 5173
npm run lint
npm test
npm run build
```

Backend (in `backend/`, Python 3.11 as in CI):

```bash
pip install -r requirements.txt pytest pytest-asyncio
uvicorn main:app --reload
ruff check main.py olympiad.py grading.py
pytest -v
```

Spider (from the repo root):

```bash
pip install -r spider-requirements.txt
scrapy check     # needs network access to Wikipedia
scrapy crawl chemistry -a urls="<url>" -a topic="<topic>"
```

## Data flow

1. An admin creates a lesson in the dashboard panel (`admin/ImportForm.jsx`):
   `POST /lessons/prompt` returns the exact LLM prompt (no LLM key needed), the
   admin runs it in any LLM and pastes the JSON into `POST /lessons/import`,
   which validates it and saves it to Appwrite as `status: "draft"` (503 if
   Appwrite is not configured).
2. The old automatic generation (`/generate-agent-lesson`, `/generate-spider-lesson`,
   background jobs in `/tmp`) still exists but needs an LLM key and is no longer
   in the UI.
3. The admin edits and publishes. Learners read published lessons **directly
   from Appwrite** (`services/appwrite.js`).
4. `POST /lessons/complete` updates XP, streak and hearts server-side. Errors,
   including network failures, are shown with a retry. After a network failure or an expired session the
   lesson also waits in `localStorage` (`utils/unsaved.js`) and is delivered the next time the profile loads.
5. The profile is read directly from Appwrite but written only by the backend:
   `POST /profile` (create; every write also creates a missing profile), `/profile/hearts/lose`, `/profile/hearts/refill`,
   `/profile/reset`, `POST /practice` (right and wrong practice answers, field `practice`; view `practice`, questions picked in
   `utils/practice.js`, no XP or hearts), `POST /daily` (daily question from a finished lesson; the frontend picks it in
   `utils/daily.js`, the backend checks it), `PATCH /profile/settings` (`services/profileApi.js`). Built-in
   lesson ids are mirrored in `BASE_LESSON_IDS`.
6. `POST /account/delete` checks the password, then deletes all profile rows and
   the Appwrite account (the API key needs `users.write`). Password reset runs
   directly against Appwrite; `utils/recoveryLink.js` reads the emailed link and
   removes the secret from the URL before analytics start.

7. Olympiad problems (`backend/olympiad.py`, `/olympiad/*`) are never read from Appwrite by the app: the backend hands out
   `solution` only with the submission. The backend scores the stored answers (`backend/grading.py`) and pays 50 XP once per
   problem; points learners give themselves never pay XP. The same rules exist in the frontend (`utils/grading/`, for the
   admin preview and demo mode): change both, and add an example to `backend/grading_cases.json`, which tests both. Admins check and publish them in `admin/Problems.jsx`; a problem whose own
   solution doesn't score full points can't be published. Learners solve them, one part at a time, in `components/olympiad/` (main tab
   "Olympiade"; slots by topic from `data/topicModels.js`; views `olympiad` and `olympiad-problem`): `utils/olympiadAnswers.js` autosaves and keeps unsent answers in the
   browser; `services/olympiadDemo.js` is the same API for demo mode, with the one problem in `data/olympiadDemo.js`. Real
   problems and their solutions never go into this public repo. The timed exam (`kind: "exam"`, 8 problems
   picked by `EXAM_MIX`, 180 minutes on the server clock plus 2 minutes grace, one at a time) uses `/olympiad/exams` and the
   same answers, hand-in and scoring; `EXAM_MIX` is mirrored in `utils/exam.js`. Views `olympiad-exam` and
   `olympiad-exam-problem`, `ExamRun.jsx` hands in by itself when time is up. Its formula collection is `data/formulas.js`;
   the free molecule builder stays out of the exam because it names molecules. Demo mode has too few problems for an exam
   (design: `docs/superpowers/specs/2026-12-30-olympiade-training-design.md`).

The standalone spider can also push items to `POST /scraped-data`.

## Frontend

- `App.jsx` holds the view state (`view`, no router). Every view change goes through `go()`, which
  records it in `utils/viewHistory.js`, so the browser's back button and a reload stay inside the app. The hardcoded
  `BASE_LESSONS` are in `data/baseLessons.js` and are always shown ahead of
  published lessons.
- Connection problems: classify errors with `utils/network.js`. A failed request never means "signed out" or
  "0 XP": `AuthContext` sets `unreachable`, the profile stays `null` with `error`, and `App.jsx` shows
  `Unreachable` (`components/Connection.jsx`). Appwrite and backend calls time out. Failed code chunks land in
  `ErrorBoundary`, which retries when the network is back.
- An unfinished lesson is one draft in `utils/draft.js`: the molecule, or `work` for the other tasks (`useWork`).
- `utils/domGuard.js` keeps React alive when the browser translates the page. Text that changes in place
  needs a `key`, or the translated page keeps showing the old text.
- The learning path is grouped into chapters (`utils/path.js`, chapters in `data/curriculum.js`): by the lesson's
  `topic`, otherwise by its category; an unknown category becomes a chapter of its own at the end. Every curriculum
  topic must be in exactly one chapter. With more than 12 lessons the chapters fold.
- The long path also has a search (`components/PathSearch.jsx`, matching in `utils/lessonSearch.js`); hits replace the chapters.
- State lives in `context/AuthContext.jsx` and `context/UserProfileContext.jsx`
  (XP, hearts, streak, achievements).
- `components/MoleculeBuilder.jsx` + `utils/smilesUtils.js` validate built
  molecules against `target_smiles`.
- `components/reference/` is the page "Nachschlagen" (periodic table, substance classes, free molecule builder with 3D view),
  view `reference`, a main navigation tab like Lernpfad and Profil. Opened from the lesson bar, the
  lesson stays mounted but hidden, so "Zurück zur Lektion" finds it unchanged. Element data with its
  sources: `data/periodicTable.js`; the 14 substance classes: `data/substanceClasses.js`, their example goes onto the
  board through `utils/sketch.js`. `MoleculeBuilder` runs there with `free`, without a
  target; `utils/freeMolecule.js` names the result. `App.jsx` holds
  its state until a reload; only `chemvibe_model_turned` (a 3D model was turned once) is stored.
- `/impressum` and `/datenschutz` (`components/legal/`) render without auth.
  The operator's name and address come from `VITE_LEGAL_*`, never from the repo.
  When stored data, services or browser storage change, update `Privacy.jsx`.
- Admin UI: `AdminLogin`, `AdminDashboard`, `LearningTreeEditor`; open with
  Ctrl+Shift+A.

## Backend

- Task types are listed in `TASK_TYPES`. A new type also needs `Challenge`
  fields, `TYPE_INSTRUCTIONS`, `validate_challenge` and a frontend renderer.
- Auth dependencies: `require_appwrite_admin` (JWT in `X-Appwrite-JWT`, account with
  the Appwrite label `admin` or in `ADMIN_USER_IDS`, or `X-Admin-Api-Key`),
  `require_spider_api_key`, `get_authenticated_appwrite_user`.
- Fetched URLs go through `is_allowed_url` (SSRF guard).
- XP comes from the stored lesson difficulty, never from the client.
- Generation jobs are JSON files in `/tmp`, so they do not survive a restart.
- LLM is any OpenAI-compatible endpoint; the default is NVIDIA NIM.

## Rules

- No secrets in code. Use `.env` files (templates: `*.example`).
- Demo mode must keep working: without `VITE_APPWRITE_PROJECT_ID` the app uses
  demo data and stores progress in `localStorage`.
- Never call `client.ping()` at module level (caused a white screen); it runs
  after mount in `main.jsx`.
- Design: "Baukasten". Use the tokens in `frontend/src/index.css`, keep both light
  and dark themes, and see `docs/design/redesign-2026-12-28/README.md`.
- Appwrite rejects unknown attributes. `completed_lessons` and `settings` are
  JSON **strings**. Schema: `APPWRITE_SETUP.md`.
- `challenge` is stored as a JSON string.

## CI and deploy

`.github/workflows/ci-cd.yml` runs frontend (lint, test, build), backend (ruff,
pytest) and spider (`scrapy check`) jobs on pushes and PRs to `main`. There is no
deploy job: the frontend is deployed by Appwrite's GitHub integration, the
backend runs on Heroku.

## Known issues (checked 2026-12-28)

- Backend tests resolve real hostnames; without DNS, some fail. With DNS
  stubbed, all pass.
- `backend/requirements.txt` has no `scrapy`, which `/generate-spider-lesson`
  needs at runtime.
- The root `requirements.txt` is for the **spider** (Zyte build), not the
  backend.
- `tech-stack.md`, `SESSION_CONTEXT.md` and `.github/copilot-instructions.md`
  are partly stale (open PRs #1/#2, GitHub Pages deploy, components such as
  `Badges.jsx` and `CategoryCard.jsx` that do not exist). Trust the code.
