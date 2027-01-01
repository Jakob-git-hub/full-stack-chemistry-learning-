# Appwrite Setup Guide for ChemVibe

## 1. Create Appwrite Project

1. Go to [Appwrite Cloud Console](https://cloud.appwrite.io/console)
2. Click **"Create Project"**
3. Name: `ChemVibe` (or your preferred name)
4. Copy the **Project ID** → paste into `.env` as `VITE_APPWRITE_PROJECT_ID`

## 2. Create Database

1. In your project, go to **Databases** → **Create Database**
2. Name: `chemvibe_db`
3. Copy the **Database ID** → paste into `.env` as `VITE_APPWRITE_DATABASE_ID`

## 3. Create Collections

### Collection 1: `lessons`
1. In your database, click **Create Collection**
2. Name: `lessons`
3. Collection ID: `lessons` (auto-generated)
4. Add these **Attributes** (all required unless noted):

| Attribute ID | Type | Size/Options | Required | Description |
|--------------|------|--------------|----------|-------------|
| `title` | String | 255 | ✅ | Lesson title |
| `category` | String | 100 | ✅ | e.g., "Alkane", "Alkohole" |
| `theory` | String | 10000 | ✅ | Theory explanation |
| `challenge` | String or `text` | 16383 (`text`) | ✅ | JSON string of the challenge object. Combined lessons store `{"type":"combined","difficulty":…,"sections":[…]}` here |
| `status` | String | 20 | ✅ | Enum: "draft", "published" |
| `topic` | String | 255 | ❌ | Optional topic tag |
| `order` | Integer | min 0 | ❌ | Position in the learning path |

   Don't add `created_at` or `updated_at`: Appwrite keeps `$createdAt` and `$updatedAt` itself, and the backend sends no
   dates. A required date attribute would make every save fail.

5. **Indexes** (for performance):
   - `status` (Key: `status`, Type: Key)
   - `category` (Key: `category`, Type: Key)

6. **Permissions** (Settings → Permissions):
   - **Read**: `role:users` (any signed-in user; anonymous reads are rejected on purpose)
   - **Create**: `label:admin` (only backend/admin creates)
   - **Update**: `label:admin`
   - **Delete**: `label:admin`
   - Also grant `read` to `label:admin`. A user only counts as admin here if they carry the `admin` label in Appwrite Auth.
   - The app's backend writes lessons with its server-side API key; the frontend never writes lessons.

### Collection 2: `user_profiles`
1. Create Collection → Name: `user_profiles`
2. Collection ID: `user_profiles`
3. Add these **Attributes**:

| Attribute ID | Type | Size/Options | Required | Description |
|--------------|------|--------------|----------|-------------|
| `user_id` | String | 26 | ✅ | Appwrite Account user $id |
| `xp` | Integer | - | ✅ | Default: 0 |
| `streak` | Integer | - | ✅ | Default: 0 |
| `hearts` | Integer | - | ✅ | Default: 3 |
| `level` | Integer | - | ✅ | Default: 1 |
| `last_heart_regen` | DateTime | - | ❌ | Last regeneration timestamp |
| `completed_lessons` | Text (`text`) | ~16383 chars max | ✅ | **JSON-encoded array** of lesson entries (objects with `lessonId`, `title`, `xpEarned`, ...). Serialized/deserialized by frontend `profileData.js` and backend `/lessons/complete`. Legacy plain-number values (`"0"`) must be migrated to `"[]"`. The live column is `text`; a very long history could hit the size limit, so switch it to `mediumtext` if profiles approach it. |
| `streak_freeze` | Integer | - | ❌ | Default: 0 |
| `daily_goal` | Integer | - | ❌ | Default: 50 |
| `last_lesson_date` | String | 32 | ❌ | ISO date (`YYYY-MM-DD`) of the last completed lesson |
| `daily` | Text (`text`) | - | ❌ | **JSON-encoded object**: last answer to the daily question and when each question was asked. Written by `POST /daily`. Must exist before that backend version is deployed |
| `practice` | Text (`text`) | - | ❌ | **JSON-encoded object** `{"<lesson>:<section or ->": {"at": "YYYY-MM-DD", "wrong": bool}}`, at most 180 entries so it always fits the field. Written by `POST /practice` and cleared by `/profile/reset`. Without the column only practice answers fail to save |
| `settings` | String | 4096 | ❌ | **JSON-encoded object** (e.g. `{"sound":true,"animations":true}`) |
| `is_admin` | Boolean | - | ❌ | Unused. Admin rights come from the `admin` label on the account (section 10) |

4. **Indexes**:
   - `user_id` (Key: `user_id`, Type: **Unique**)

5. **Permissions** — grant no table-level permissions. Enable **Document Security** on the collection; the backend creates each document with only `read` for `user:{user_id}`. The app reads the profile directly and changes it only through the backend (`/profile`, `/lessons/complete`).

### Collection 3: `problems` (olympiad problems)

ID `problems` (override: `APPWRITE_PROBLEMS_COLLECTION_ID`). **No permissions at all**: only the backend reads it, because
`solution` must not reach learners before they submit. Must exist before that backend version is deployed.

| Attribute ID | Type | Size/Options | Required | Description |
|--------------|------|--------------|----------|-------------|
| `title` | `varchar` | 255 | ✅ | |
| `area` | `varchar` | 32 | ✅ | `organik`, `analytik`, `physikalisch`, `anorganisch` or `gemischt` |
| `topics` | `text` | - | ✅ | JSON array of curriculum topic IDs |
| `points` | Double | min 0 | ✅ | Sum of the parts |
| `minutes` | Integer | min 1 | ✅ | |
| `order` | Integer | min 0 | ✅ | |
| `status` | `varchar` | 20 | ✅ | `draft` or `published` |
| `content` | `mediumtext` | - | ✅ | JSON: intro and parts, visible to learners |
| `solution` | `mediumtext` | - | ✅ | JSON: one solution per part |

Index: `status` (Key).

### Collection 4: `attempts` (olympiad attempts)

ID `attempts` (override: `APPWRITE_ATTEMPTS_COLLECTION_ID`). **No permissions at all.** Deleting the account or the progress
deletes these rows too, so both fail with 502 while this table is missing.

| Attribute ID | Type | Size/Options | Required | Description |
|--------------|------|--------------|----------|-------------|
| `user_id` | `varchar` | 36 | ✅ | |
| `kind` | `varchar` | 16 | ✅ | `practice` or `exam` (8 problems, 180 minutes) |
| `problem_ids` | `text` | - | ✅ | JSON array |
| `answers` | `mediumtext` | - | ✅ | JSON: problem → part → answer |
| `started_at` | DateTime | - | ✅ | |
| `submitted_at` | DateTime | - | ❌ | Set once; answers are final from then on |
| `result` | `mediumtext` | - | ❌ | JSON: problem → part → points and `auto`/`self` |
| `rewarded` | `text` | - | ❌ | JSON array of problems that paid XP in this attempt |
| `points`, `max_points` | Double | min 0 | ❌ | |

Index: `user_id` (Key).

## 4. Configure Authentication

1. Go to **Auth** → **Settings**
2. **Email/Password**: Enable ✅
3. **Email Verification**: Enable ✅ (optional but recommended)
4. **Password Recovery**: Enable ✅. The email links to `/reset-password` on the frontend's domain, so that domain must be known to Appwrite (section 5). Emails use the German template (`client.setLocale("de")`) and show the Appwrite project name
5. **Session Settings**:
   - Session Length: 365 days (or your preference)
   - Limit Sessions: 10

## 5. Configure Platform (for Web)

1. Go to **Auth** → **Platforms** → **Add Platform**
2. Choose **Web App**
3. Name: `ChemVibe Frontend`
4. Hostname: `localhost` (for dev) + your production domain(s), e.g. the Appwrite Sites domain `full-stack-chemistry-learning.appwrite.network`
5. Save

> **Live state:** the reference project currently has **no platforms registered**. Add the web platforms above or browser auth/database calls may be blocked.

## 6. Configure CORS (if needed)

1. Go to **Settings** → **CORS**
2. Add: `http://localhost:5173` (Vite default)
3. Add your production domain

## 7. Set Environment Variables

```bash
# In frontend directory
cp .env.example .env
# Edit .env with your values
```

```env
VITE_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
VITE_APPWRITE_PROJECT_ID=your-actual-project-id
VITE_APPWRITE_DATABASE_ID=your-actual-database-id
VITE_APPWRITE_LESSONS_COLLECTION_ID=lessons            # or the collection's real ID, see §11
VITE_APPWRITE_PROFILES_COLLECTION_ID=user_profiles     # or the collection's real ID, see §11
VITE_BACKEND_API_URL=http://localhost:8000             # Heroku URL in production
```

## 8. Test Connection

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 - you should see the app load with demo data (since no lessons exist yet).

## 9. Add Demo Lessons (Optional)

Use the Admin Dashboard (Ctrl+Shift+A; sign in with an Appwrite user that has
the `admin` label) or Appwrite Console to add lessons:

```json
{
  "title": "Methan aufbauen",
  "category": "Alkane",
  "theory": "Methan (CH₄) ist das einfachste Alkan...",
  "challenge": "{\"type\":\"molecule_builder\",\"question\":\"Baue Methan (CH₄)...\",\"difficulty\":\"easy\",\"target_smiles\":\"C\",\"target_atoms\":[{\"type\":\"carbon\",\"x\":350,\"y\":250},{\"type\":\"hydrogen\",\"x\":350,\"y\":150},{\"type\":\"hydrogen\",\"x\":450,\"y\":250},{\"type\":\"hydrogen\",\"x\":350,\"y\":350},{\"type\":\"hydrogen\",\"x\":250,\"y\":250}],\"target_bonds\":4,\"preplaced_atoms\":[{\"type\":\"carbon\",\"x\":350,\"y\":250}],\"palette_atoms\":[{\"type\":\"carbon\",\"symbol\":\"C\",\"name\":\"Kohlenstoff\"},{\"type\":\"hydrogen\",\"symbol\":\"H\",\"name\":\"Wasserstoff\"}]}",
  "status": "published",
  "topic": "Grundlagen"
}
```

## 10. Backend Environment (for lesson generation)

Create `/backend/.env`:

```env
# Appwrite
APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
APPWRITE_PROJECT_ID=your-project-id
APPWRITE_API_KEY=your-api-key-from-appwrite-console
APPWRITE_DATABASE_ID=your-database-id
APPWRITE_COLLECTION_ID=lessons
APPWRITE_PROFILES_COLLECTION_ID=user_profiles

# Zyte API (used by the backend for scraping)
ZYTE_API_KEY=your-zyte-api-key
ZYTE_API_URL=https://api.zyte.com/v1/extract

# Shared secrets and CORS
SPIDER_API_KEY=shared-secret-also-set-in-zyte   # protects the scraped-data ingestion endpoint
ADMIN_API_KEY=your-admin-api-key
ALLOWED_ORIGINS=https://your-frontend-domain    # defaults to * if unset

# LLM (OpenAI-compatible endpoint - works with HuggingFace TGI, vLLM, etc.)
LLM_API_KEY=your-llm-api-key
LLM_API_URL=https://api.openai.com/v1  # or your HF endpoint
LLM_MODEL=gpt-4o-mini  # or your model name

# Optional: Appwrite user IDs that are admins without the "admin" label
ADMIN_USER_IDS=
```

The admin dashboard signs in through Appwrite Email/Password authentication. Give
each admin the label `admin` (Auth → Users → user → Labels); users cannot change
their own labels. As an alternative, list user `$id`s in `ADMIN_USER_IDS`
(comma-separated) in the Heroku config vars. The frontend sends a short-lived
Appwrite session JWT to Heroku; Heroku validates it with Appwrite and saves the
generated lesson using its existing server-side Appwrite API key. Do not put
`APPWRITE_API_KEY` or `ADMIN_API_KEY` in frontend environment variables.

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "Appwrite not configured" | Check `.env` values, restart dev server |
| CORS errors | Add `localhost:5173` to Appwrite CORS settings |
| Auth not persisting | Check Platform hostname includes `localhost` |
| Permission denied | Verify collection permissions match user roles |
| Profile not creating | Check `user_profiles` collection has `user_id` as Unique index |

## Production Deployment

Three parts run in three places:

| Part | Host | Appwrite-related config |
|------|------|-------------------------|
| Frontend (`frontend/`) | Appwrite Sites (static React build) | `VITE_*` variables at build time; its domain must be a registered platform |
| Backend (`backend/`, FastAPI) | Heroku (`Procfile`) | All `APPWRITE_*`, `ADMIN_USER_IDS`, `ZYTE_API_KEY`, `LLM_*`, `SPIDER_API_KEY`, `ALLOWED_ORIGINS` as config vars |
| Spider (`chem_spider/`, Scrapy) | Zyte Scrapy Cloud | `BACKEND_API_URL` (the Heroku URL), `SPIDER_API_KEY` (same value as on Heroku), `ZYTE_API_KEY`. It never talks to Appwrite directly: it POSTs scraped data to the Heroku backend, which writes to Appwrite |

1. Add the production domain to Platform settings
2. Set the Heroku config vars and the Zyte project settings above
3. Use a **permanent** Appwrite API key on Heroku (see §11)
## 11. Live deployment state (fra.cloud.appwrite.io)

This repository's reference instance:

- **Project ID**: `6ae104eb001d990f63e6` (project name: ChemLeaner)
- **Endpoint**: `https://fra.cloud.appwrite.io/v1`
- **Database ID**: `6ae347430032fa3b3d1a` (`chemvibe_db`)
- **`lessons` collection ID**: `6ae34795003d2e6b65ff` — `read("users")` for everyone signed in, writes for `label:admin`; indexes `status` and `category` (key) created and available.
- **`user_profiles` collection ID**: `6ae3491c0021a86ab1b0` — **Document Security enabled** (document-level permissions required).

### API keys

- The backend requires a **permanent** API key from the Appwrite Console (Project → **API Keys** → Create API key, with the scopes `databases.read`, `databases.write` and `users.write`). Without `users.write`, learners cannot delete their account: `POST /account/delete` then answers 502 and deletes nothing.
- **CLI-generated ephemeral keys do not work** for the Python SDK / REST `X-Appwrite-Key` auth: they are rejected with `api_key_invalid`, and when sent as a Bearer token they authenticate as a restricted principal (documents list returns `total: 0`, document reads 404, `lessons` list 401). Do not paste ephemeral keys into `backend/.env` expecting them to work.
- Store the permanent key only in `backend/.env` (`APPWRITE_API_KEY`). Never commit it, and never put it in frontend env or client-side code.

### Notes on `user_profiles`

- `completed_lessons` and `settings` are TEXT/STRING attributes holding **JSON**. The backend `/lessons/complete` and the frontend `profileData.js` both `JSON.parse`/`JSON.stringify` them. Legacy numeric strings (`"0"`) must be migrated to `"[]"`.
- Unknown attributes in create/update payloads are rejected by the API (`document_invalid_structure`) — keep payloads exactly aligned with the attribute list above.
