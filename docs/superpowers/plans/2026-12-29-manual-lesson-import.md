# Manueller Lektions-Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Admin kopiert einen exakten Prompt, lässt ihn von einem beliebigen LLM beantworten, fügt das JSON ein und bekommt einen validierten Entwurf in Appwrite; außerdem wird das Speichern abgeschlossener Lektionen diagnostiziert und repariert.

**Architecture:** Zwei neue Admin-Endpoints in `backend/main.py` (`POST /lessons/prompt`, `POST /lessons/import`) nutzen die vorhandene Validierung (`LessonStructure`, `validate_lesson`, `_require_playable`) und `save_lesson_to_appwrite`. Ein neues Panel `ImportForm.jsx` im Admin-Dashboard ersetzt `GenerateForm` im Seitenbereich. Teil 2 (Abschluss durch Nutzer) beginnt mit einer Diagnose und endet mit einem Freigabe-Punkt.

**Tech Stack:** FastAPI + Pydantic + pytest (`backend/test_main.py`), React 18 + Vitest, Appwrite.

**Spec:** `docs/superpowers/specs/2026-12-29-manual-lesson-import-design.md`

## Global Constraints

- UI-Texte, Fehlermeldungen und Kommentare auf **Deutsch**.
- Design „Baukasten“: Tokens aus `frontend/src/index.css`, hell und dunkel; vorhandene Kit-Komponenten (`components/kit/Fields`) benutzen.
- Demo-Modus (ohne `VITE_APPWRITE_PROJECT_ID`) muss weiter funktionieren; das Import-Panel ist dort deaktiviert mit Hinweis.
- `challenge` wird als JSON-String gespeichert; keine unbekannten Appwrite-Attribute.
- Keine Secrets im Code. Kein LLM-Key nötig für die neuen Endpoints.
- Alte Generierungs-Endpoints und `GenerateForm.jsx` bleiben bestehen (nur nicht mehr eingebunden; `ACTIVITIES`/`activityLabel` werden weiter exportiert).
- Tests laufen über den `verify`-Skill, nicht direkt im iCloud-Repo.
- Commit-Nachrichten enden mit `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. JSON in Markdown-Codezaun oder mit Text davor/danach → wird akzeptiert (Task 1).
2. Leere Eingabe, JSON-Array oder Nicht-JSON → `422` mit verständlicher deutscher Meldung, nie `500` (Task 1, 3).
3. Sehr große Einfügung → `422` über Längenlimit (200 000 Zeichen), kein Parsen (Task 3).
4. Appwrite nicht konfiguriert → `503` mit klarer Meldung, kein „Erfolg“ mit `local-…`-ID (Task 3).
5. Kein oder falscher Admin-Zugang → `401`/`403`, nichts wird gespeichert (Task 2, 3).

---

### Task 1: Tolerantes JSON-Parsen und deutsche Fehlermeldungen

**Files:**
- Modify: `backend/main.py` (neben `_parse_json`, ca. Zeile 1580)
- Test: `backend/test_main.py`

**Interfaces:**
- Produces:
  - `parse_lesson_json(text: str) -> dict[str, Any]` — wirft `ValueError` mit deutscher Meldung (leer, kein JSON, kein Objekt).
  - `format_validation_errors(exc: ValidationError) -> list[str]` — je Fehler eine Zeile `"<Pfad>: <Meldung>"`, Pfad deutsch lesbar (`sections.1.challenge.target_smiles` → `Abschnitt 2, Aufgabe, target_smiles`; `challenge.x` → `Aufgabe, x`; sonstige Segmente unverändert).

- [ ] **Step 1: Failing tests** `test_parse_lesson_json_*` und `test_format_validation_errors_*`:
  - reines JSON-Objekt → dict;
  - ```` ```json\n{...}\n``` ```` und `"Hier ist deine Lektion:\n{...}\nViel Spaß"` → dasselbe dict;
  - `""`, `"   "`, `"kein json"`, `"[1,2]"` → `ValueError`, Meldung enthält „JSON“;
  - `LessonStructure(**{**LESSON_JSON, "challenge": {"type": "quiz"}})`-ValidationError (Feld fehlt) wird zu einer Liste, in der ein Eintrag mit `"Aufgabe"` beginnt; ein combined-Beispiel mit fehlendem Feld in `sections[1]` liefert einen Eintrag, der mit `"Abschnitt 2"` beginnt.
- [ ] **Step 2: Run** `pytest backend/test_main.py -k "parse_lesson_json or format_validation_errors" -v` → FAIL (Namen fehlen).
- [ ] **Step 3: Implement** beide Funktionen. Parsen: erst `json.loads(text.strip())`; sonst Codezaun entfernen; sonst von erstem `{` bis letztem `}` schneiden (wie in `structure_lesson`). Ergebnis muss `dict` sein.
- [ ] **Step 4: Run** dieselben Tests → PASS.
- [ ] **Step 5: Commit** `feat: parse pasted lesson JSON with German error paths`

### Task 2: Prompt-Bau und `POST /lessons/prompt`

**Files:**
- Modify: `backend/main.py` (`structure_lesson` ca. Zeile 1351, neuer Endpoint bei den `/lessons`-Routen)
- Test: `backend/test_main.py`

**Interfaces:**
- Consumes: `TYPE_INSTRUCTIONS`, `CHALLENGE_TYPE_GUIDE`, `TASK_TYPES`, `require_admin_mutation`.
- Produces:
  - `_lesson_system_prompt(topic: str, difficulty: str, lesson_type: str, lesson_format: str, formats: Optional[list[str]], source_hint: str = "den gescrapten Rohdaten") -> str` — der bisher in `structure_lesson` inline gebaute `system_prompt`, **unverändert im Ergebnis** (Standardwert von `source_hint` reproduziert den alten Text).
  - `build_import_prompt(request: PromptRequest) -> str`.
  - `class PromptRequest(GenerateLessonRequest)` mit zusätzlich `source_text: Optional[str] = Field(None, max_length=20000)`.
  - `POST /lessons/prompt` (Auth `require_admin_mutation`) → `{"prompt": str}`.

- [ ] **Step 1: Refactor absichern:** `pytest backend/test_main.py -k structure_lesson -v` muss vor und nach der Extraktion grün sein. `structure_lesson` ruft danach `_lesson_system_prompt(...)` auf.
- [ ] **Step 2: Failing tests:**
  - `test_prompt_endpoint_requires_admin` (ohne Header → 401/403);
  - `test_prompt_single_contains_type_instructions`: Request `lesson_type="quiz"` → Prompt enthält `TYPE_INSTRUCTIONS["quiz"]`, das Thema, und den Satz „Antworte ausschließlich mit dem JSON-Objekt“;
  - `test_prompt_combined_lists_formats`: `lesson_format="combined"`, `formats=["quiz","tutorial"]` → enthält beide Typ-Anweisungen und `"combined"`;
  - `test_prompt_with_source_text`: `source_text="Quelle XYZ"` → Prompt enthält „Quelle XYZ“ und **nicht** „gescrapten“;
  - `test_prompt_needs_no_llm_key`: `LLM_API_KEY` leer gepatcht → weiterhin 200.
- [ ] **Step 3: Run** → FAIL.
- [ ] **Step 4: Implement.** `build_import_prompt` = `_lesson_system_prompt(..., source_hint="dem untenstehenden Quelltext" bzw. "deinem Fachwissen")` plus bei `source_text` ein Abschnitt „Quelltext:\n…“. Endpoint ruft `_validate_generation_request`-artige Prüfung der Typen nicht erneut auf (Literal-Typen im Modell genügen).
- [ ] **Step 5: Run** `pytest backend/test_main.py -k "prompt or structure_lesson" -v` → PASS.
- [ ] **Step 6: Commit** `feat: add POST /lessons/prompt that builds the exact LLM prompt`

### Task 3: `POST /lessons/import`

**Files:**
- Modify: `backend/main.py` (`save_lesson_to_appwrite` ca. Zeile 1599, `_perform_generation` ca. Zeile 1796, neuer Endpoint)
- Test: `backend/test_main.py`

**Interfaces:**
- Consumes: `parse_lesson_json`, `format_validation_errors` (Task 1), `validate_lesson`, `_require_playable`, `_lesson_challenges`.
- Produces:
  - `save_lesson_to_appwrite(lesson, topic, require_persistence: bool = False) -> str` — bei `True` und fehlenden Credentials `HTTPException(503, "Appwrite ist im Backend nicht konfiguriert – die Lektion wurde nicht gespeichert.")`; Standard bleibt wie heute.
  - `_lesson_response(doc_id: str, lesson: LessonStructure) -> LessonResponse` — aus dem Ende von `_perform_generation` extrahiert; beide nutzen es.
  - `class ImportLessonRequest(BaseModel)`: `json_text: str = Field(..., max_length=200_000)`, `topic: Optional[str] = Field(None, max_length=300)`.
  - `POST /lessons/import` (Auth `require_admin_mutation`, Status 201) → `LessonResponse` mit `status="draft"`.

- [ ] **Step 1: Failing tests** (Fixtures `appwrite_db`, `ADMIN_HEADERS`, `LESSON_JSON`, `_combined_lesson()`):
  - `test_import_saves_valid_single_lesson_as_draft`: Body `json_text=json.dumps(LESSON_JSON)` → 201, `create_document` mit `data["status"] == "draft"`; Antwort-`id` ist die Mock-ID; fehlt `topic`, ist `data["topic"] == lesson.title`;
  - `test_import_accepts_fenced_json` (Zaun um `LESSON_JSON`) → 201;
  - `test_import_accepts_combined_lesson` → 201, Antwort `lesson_type == "combined"`;
  - `test_import_schema_error_returns_422_with_paths`: `challenge` ohne Pflichtfeld → 422, `detail` enthält `"Aufgabe"`; `create_document` nicht aufgerufen;
  - `test_import_unplayable_challenge_returns_422` (SMILES ungültig o. Ä., so wie bestehende `_require_playable`-Tests) → 422, nichts gespeichert;
  - `test_import_not_json_returns_422` (`"hallo"`, `"[]"`, `""`) → 422, nie 500;
  - `test_import_too_large_returns_422` (200 001 Zeichen) → 422;
  - `test_import_requires_admin` → 401/403;
  - `test_import_without_appwrite_config_returns_503`: `APPWRITE_API_KEY` auf `""` gepatcht → 503, Detail enthält „nicht konfiguriert“;
  - `test_import_appwrite_failure_returns_500` (`create_document.side_effect`) → 500, nicht 201.
- [ ] **Step 2: Run** `pytest backend/test_main.py -k import -v` → FAIL.
- [ ] **Step 3: Implement.** Reihenfolge im Endpoint: parse → `LessonStructure(**data)` (`ValidationError` → 422 mit `"\n".join(format_validation_errors(exc))`) → `validate_lesson` + `_require_playable` je Aufgabe (`ValueError` → 422) → `asyncio.to_thread(save_lesson_to_appwrite, lesson, topic, True)` → `_lesson_response`. `_api_error` nur für unerwartete Fehler benutzen, damit Details nicht verloren gehen.
- [ ] **Step 4: Run** `pytest backend/test_main.py -v` komplett (DNS-Hinweis aus CLAUDE.md beachten) und `ruff check backend/main.py` → PASS.
- [ ] **Step 5: Commit** `feat: add POST /lessons/import with validation and loud save failures`

### Task 4: Frontend-Service und Import-Panel

**Files:**
- Modify: `frontend/src/services/lessonGenerator.js`, `frontend/src/components/AdminDashboard.jsx`, `frontend/src/components/AdminDashboard.test.jsx`
- Create: `frontend/src/components/admin/ImportForm.jsx`, `frontend/src/components/admin/ImportForm.test.jsx`
- Test: `frontend/src/services/lessonGenerator.test.js`

**Interfaces:**
- Consumes: `requestAdminEndpoint(path, options, jwt?)` (wirft `Error` mit `detail`-Text), `ACTIVITIES` aus `GenerateForm.jsx`, `Field`/`FormError`/`Segments` aus `kit/Fields`.
- Produces:
  - `fetchImportPrompt({ topic, difficulty, lessonType, lessonFormat, formats, sourceText }) -> Promise<string>` → `POST /lessons/prompt`, Body mit `lesson_type`, `lesson_format`, `formats`, `source_text`.
  - `importLesson({ jsonText, topic }) -> Promise<object>` → `POST /lessons/import`, Body `{ json_text, topic }`.
  - `<ImportForm onCreated={() => Promise<void>} />` — Schritt 1: Thema, Schwierigkeit, Aufbau, Typ/Aktivitäten, optional Quelltext → Button „Prompt kopieren“ (`navigator.clipboard.writeText`; bei Fehlschlag Prompt in einem lesbaren Textfeld anzeigen). Schritt 2: Textfeld „JSON einfügen“ → Button „Als Entwurf speichern“. Fehler mehrzeilig anzeigen (`whitespace-pre-line`); Erfolg: `„<Titel>“ wurde als Entwurf gespeichert.` und `onCreated()`.

- [ ] **Step 1: Failing service tests:** `fetchImportPrompt` sendet an `/lessons/prompt` mit JWT-Header und gibt `prompt` zurück; `importLesson` sendet `json_text` an `/lessons/import`; ein `422` mit `detail` wirft `Error` mit genau diesem Text.
- [ ] **Step 2: Failing component tests** (`ImportForm.test.jsx`, Services gemockt): „Prompt kopieren“ ruft `fetchImportPrompt` und schreibt in die Zwischenablage; leeres Einfügefeld → Hinweis „Bitte füge zuerst das JSON ein.“ ohne Request; Backend-Fehler wird mehrzeilig angezeigt und das Feld behält den Text; Erfolg ruft `onCreated` und leert das Feld; ohne `VITE_APPWRITE_PROJECT_ID` sind beide Buttons deaktiviert mit Demo-Hinweis.
- [ ] **Step 3: Run** `lessonGenerator.test.js` und `ImportForm.test.jsx` → FAIL.
- [ ] **Step 4: Implement** Service-Funktionen und `ImportForm.jsx`; in `AdminDashboard.jsx` `<GenerateForm …/>` durch `<ImportForm onCreated={loadDrafts} />` ersetzen (Import von `GenerateForm` entfernen), die beiden Tests in `AdminDashboard.test.jsx` (Zeilen ~159/185, „Lektion generieren“) auf den neuen Ablauf umschreiben.
- [ ] **Step 5: Run** Frontend-Lint und Tests über den `verify`-Skill → PASS.
- [ ] **Step 6: Visuell prüfen** im Dev-Server (hell und dunkel, Mobil-Breite) über den `run`-Skill.
- [ ] **Step 7: Commit** `feat: admin panel to copy the LLM prompt and import lesson JSON`

### Task 5: Diagnose „Abschluss wird nicht gespeichert“ (Freigabe-Punkt)

**Files:**
- Modify: `docs/superpowers/specs/2026-12-29-manual-lesson-import-design.md` (Abschnitt „Befund“ ergänzen)
- Test: `frontend/src/services/lessonGenerator.test.js`, ggf. `backend/test_main.py`

**Interfaces:**
- Produces: dokumentierte Ursache + ein fehlschlagender Test, der sie festhält.

- [ ] **Step 1: Invoke `superpowers:systematic-debugging`.** Keine Fixes vor der Ursache.
- [ ] **Step 2: Reproduzieren:** Nutzer anmelden, Lektion abschließen, im Browser-Netzwerk-Tab Status und Antwort von `POST …/lessons/complete` notieren (der Nutzer führt das aus, falls kein Zugang besteht); danach in Appwrite prüfen, ob `completed_lessons`, `xp`, `streak` des Profils sich geändert haben. Verdachtsstellen in dieser Reihenfolge: `503 Appwrite is not configured` auf Heroku, `404 User profile not found`, JWT/Auth-Fehler, stiller Fallback in `completeLesson` (`lessonGenerator.js`, `catch`-Zweig), Offline-Pfad in `UserProfileContext.jsx`.
- [ ] **Step 3: Failing test** schreiben, der die gefundene Ursache reproduziert (Name `test_complete_lesson_…`), und ihn rot laufen lassen.
- [ ] **Step 4: Befund** (Ursache, Beleg, vorgeschlagener Fix) in die Spec schreiben, committen und dem Nutzer vorlegen. **Nicht weiter zu Task 6, bevor der Nutzer den Fix bestätigt hat.**
- [ ] **Step 5: Commit** `docs: record root cause of lesson completion not persisting`

### Task 6: Abschluss zuverlässig speichern (nach Freigabe aus Task 5)

**Files:** abhängig vom Befund; erwartet `frontend/src/services/lessonGenerator.js`, `frontend/src/context/UserProfileContext.jsx`, `frontend/src/App.jsx`, ggf. `backend/main.py`.

**Interfaces:**
- Consumes: den roten Test aus Task 5; `saveResult` in `App.jsx` zeigt bei geworfenem Fehler bereits `lessonError` mit „Erneut versuchen“.
- Produces (Entwurf laut Spec, bei Bedarf nach Befund anpassen): `completeLesson` in `lessonGenerator.js` fällt bei konfiguriertem Appwrite **nicht mehr still** auf `localStorage` zurück, sondern wirft; der Demo-Modus ohne Appwrite bleibt unverändert.

- [ ] **Step 1:** Roten Test aus Task 5 bestätigen; Zusatztests: Demo-Modus speichert weiter lokal (`result.offline === true`); bei konfiguriertem Appwrite und Backend-Fehler wirft `completeLesson`; erneuter Versuch nach Erfolg zählt XP nicht doppelt (`already_completed`).
- [ ] **Step 2:** Minimalen Fix gemäß Befund implementieren; Offline-Pfad aus Issue #127 in `UserProfileContext.jsx` nur anfassen, wenn der Befund es verlangt, und dann dessen vorhandene Tests mit anpassen.
- [ ] **Step 3:** Frontend- und Backend-Tests über den `verify`-Skill → PASS.
- [ ] **Step 4:** Manuell gegen Heroku prüfen: Lektion abschließen, Profil in Appwrite zeigt neuen Eintrag.
- [ ] **Step 5: Commit** `fix: persist completed lessons or tell the user when saving fails`
