# Olympiade-Lehrplan und Appwrite-Lesefehler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Das Backend liest Appwrite-Dokumente wieder richtig (Veröffentlichen und Lektionsabschluss funktionieren), und das Admin-Dashboard zeigt einen Olympiade-Lehrplan, der das nächste Thema vorschlägt und das Import-Panel vorbefüllt.

**Architecture:** Task 1 korrigiert die zentrale Umwandlung `_sdk_to_dict` (eigener PR, sofort ausliefern). Der Lehrplan ist eine feste Datei `frontend/src/data/curriculum.js` plus reine Hilfsfunktionen in `frontend/src/utils/curriculum.js`; Lektionen werden über ihr Attribut `topic` (= Themen-ID) zugeordnet. Das Backend nimmt Lernziele in den Import-Prompt auf.

**Tech Stack:** FastAPI + pytest, Appwrite Python SDK 28.5, React 18 + Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-olympiad-curriculum-design.md`

## Global Constraints

- UI-Texte, Fehlermeldungen und Kommentare auf **Deutsch**.
- Baukasten-Design: vorhandene Klassen und Kit-Komponenten (`components/kit/Fields`, `btn`, `title`, `text-mute`, `text-ok`), hell und dunkel; keine neuen Farben.
- Demo-Modus (ohne `VITE_APPWRITE_PROJECT_ID`) funktioniert weiter: Lehrplan mit `DEMO_DRAFTS`, keine Appwrite-Aufrufe.
- Keine neuen Appwrite-Attribute; die Lektion trägt die Themen-ID im vorhandenen Attribut `topic`.
- Niveau → Schwierigkeit: `1 → "easy"`, `2 → "medium"`, `3 → "hard"`.
- Tests über die lokalen Kopien bzw. den `verify`-Skill, nie direkt im iCloud-Repo.
- Task 1 wird als eigener PR vor den übrigen Tasks gemergt.

## Review Focus

1. Eine Lektion ohne `topic` oder mit einem freien Thema („Aceton“) → zählt zu keinem Lehrplan-Thema, wird nicht als Fehler behandelt (Task 2).
2. Mehrere Lektionen zum selben Thema, eine veröffentlicht, eine Entwurf → Status „veröffentlicht“ (Task 2).
3. Alle Themen haben eine Lektion → kein „nächstes Thema“, stattdessen „Alle Themen haben eine Lektion.“ (Task 2, Task 4).
4. SDK-Dokumentlisten (`DocumentList`) und einzelne Dokumente (`Document`) werden beide flach; Antworten ohne `data` (z. B. Benutzerkonto) bleiben unverändert (Task 1).
5. Ein Attribut, das wirklich `data` heißt, auf einem Objekt ohne `$id` bleibt unangetastet (Task 1).

---

### Task 1: Appwrite-Dokumente flach lesen (Veröffentlichen, Abschluss)

**Files:**
- Modify: `backend/main.py` (`_sdk_to_dict`, ca. Zeile 1156), `frontend/src/components/AdminDashboard.jsx` (`publish`, Step 5)
- Test: `backend/test_main.py`, `frontend/src/components/AdminDashboard.test.jsx`

**Interfaces:**
- Produces: `_sdk_to_dict(obj)` liefert für SDK-Dokumente ein flaches Dict: Systemfelder (`$id`, `$createdAt`, …) plus alle eigenen Attribute auf oberster Ebene, ohne Schlüssel `data`. Regel: Ein Dict, das `$id` enthält und unter `data` ein Dict hat, wird zu `{**data, **rest}` (Systemfelder gewinnen). Rekursiv, also auch in `documents`-Listen.

- [ ] **Step 1: Failing tests** mit echten SDK-Modellen (`from appwrite.models.document import Document`, `from appwrite.models.document_list import DocumentList`, erzeugt mit `.with_data(response_dict, dict)`):
  - `test_sdk_to_dict_flattens_document`: `Document.with_data({"$id": "d1", "$sequence": "1", "$collectionId": "c", "$databaseId": "db", "$createdAt": "x", "$updatedAt": "x", "$permissions": [], "title": "T", "challenge": "{}"}, dict)` → Ergebnis hat `["title"] == "T"`, `["challenge"] == "{}"`, `["$id"] == "d1"` und keinen Schlüssel `"data"`.
  - `test_sdk_to_dict_flattens_document_list`: `DocumentList.with_data({"total": 1, "documents": [<wie oben>]}, dict)` → `result["documents"][0]["title"] == "T"`.
  - `test_sdk_to_dict_keeps_plain_data_key`: `_sdk_to_dict({"data": {"a": 1}})` bleibt unverändert (kein `$id`).
  - `test_publish_lesson_reads_sdk_document`: `appwrite_db.get_document.return_value` = echtes `Document` einer gültigen Single-Lektion (`challenge=json.dumps(LESSON_JSON["challenge"])`, `status="draft"`), `appwrite_db.update_document.return_value` = echtes `Document` mit `status="published"` → `POST /lessons/{id}/publish` mit `ADMIN_HEADERS` antwortet 200 und `{"status": "published"}`.
  - `test_complete_lesson_keeps_progress_with_sdk_documents`: `list_documents.return_value` = echte `DocumentList` mit einem Profil (`user_id="test-admin-user"`, `xp=30`, `streak=1`, `hearts=3`, `completed_lessons=json.dumps([{"lessonId": "alt", "xpEarned": 30}])`); `get_document.side_effect = AppwriteException("not found")` → nach `POST /lessons/complete` (`lesson_id="neu"`, `APPWRITE_ADMIN_HEADERS`) enthält `update_document`-`data["completed_lessons"]` beide `lessonId`s (`"alt"`, `"neu"`) und `data["xp"] == 60`.
- [ ] **Step 2: Run** `pytest test_main.py -q -k "sdk_to_dict or reads_sdk_document or keeps_progress_with_sdk"` → FAIL.
- [ ] **Step 3: Implement** die Regel in `_sdk_to_dict` (nach dem Umwandeln eines Dicts prüfen). Nichts an den Aufrufstellen ändern.
- [ ] **Step 4: Run** komplette Backend-Suite und `ruff check main.py` → PASS.
- [ ] **Step 5: Frontend-Meldung:** `publish` in `frontend/src/components/AdminDashboard.jsx` zeigt statt nur „Veröffentlichung fehlgeschlagen.“ den Servertext: `setError(\`Veröffentlichung fehlgeschlagen: ${err.message}\`)`. Test in `AdminDashboard.test.jsx`: `publishLesson` wirft `new Error("Lektion nicht gefunden")` → Alert enthält „Veröffentlichung fehlgeschlagen: Lektion nicht gefunden“.
- [ ] **Step 6: Commit** `fix: read Appwrite SDK documents flat so publish and completion work`
- [ ] **Step 7:** Branch pushen, PR öffnen, nach grüner CI mergen; Heroku-Backend deployen lassen (Nutzer). Danach im Dashboard den Entwurf „Aceton“ veröffentlichen.

### Task 2: Lehrplan-Daten und Hilfsfunktionen

**Files:**
- Create: `frontend/src/data/curriculum.js`, `frontend/src/utils/curriculum.js`
- Test: `frontend/src/utils/curriculum.test.js`

**Interfaces:**
- Produces:
  - `export const CURRICULUM_AREAS = [{ key, label }]` in dieser Reihenfolge: `organik` „Organische Chemie“, `analytik` „Analytik und Spektroskopie“, `physikalisch` „Physikalische Chemie“, `anorganisch` „Anorganische Chemie“.
  - `export const CURRICULUM = [{ id, area, title, level, types, goals }]` — `level` 1–3, `types` ⊆ Schlüssel von `ACTIVITIES` in `components/admin/GenerateForm.jsx`, `goals` 2–3 deutsche Sätze. Reihenfolge = Lernreihenfolge. Inhalt: Anhang A.
  - `levelDifficulty(level) -> "easy" | "medium" | "hard"`.
  - `topicStatus(topicId, lessons) -> "none" | "draft" | "published"` (Lektion zählt, wenn `lesson.topic === topicId`; veröffentlicht schlägt Entwurf).
  - `curriculumProgress(lessons) -> { total, published, draft, none, next }` — `next` ist das erste Thema in `CURRICULUM` mit Status `"none"`, sonst `null`.

- [ ] **Step 1: Failing tests:** jede `id` eindeutig; jedes `area` in `CURRICULUM_AREAS`; jedes `types`-Element ist ein `ACTIVITIES`-Schlüssel; `levelDifficulty(1/2/3)`; `topicStatus` mit `[]` → `"none"`, mit Entwurf → `"draft"`, mit Entwurf + veröffentlicht → `"published"`, mit `topic: "Aceton"` → `"none"`; `curriculumProgress([])` → `next.id === CURRICULUM[0].id`, `total === CURRICULUM.length`; wenn jedes Thema eine Lektion hat → `next === null`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (Daten exakt aus Anhang A). **Step 4: Run** → PASS, dann Frontend-Suite und Lint.
- [ ] **Step 5: Commit** `feat: olympiad curriculum data and progress helpers`

### Task 3: Lernziele und Zielgruppe im Import-Prompt

**Files:**
- Modify: `backend/main.py` (`PromptRequest`, `build_import_prompt`)
- Test: `backend/test_main.py`

**Interfaces:**
- Produces: `PromptRequest.learning_goals: Optional[list[str]] = Field(None, max_length=10)` (jedes Element höchstens 300 Zeichen, sonst 422). `build_import_prompt` hängt immer die Zeile `Zielgruppe: Schülerinnen und Schüler in der Vorbereitung auf die Chemie-Olympiade (IChO-Auswahlverfahren).` an und bei Lernzielen einen Block `Lernziele:` mit je `- <Ziel>`; beides vor einem eventuellen `Quelltext:`-Block.

- [ ] **Step 1: Failing tests:** Prompt enthält die Zielgruppenzeile (ohne Lernziele); mit `learning_goals=["SN1 und SN2 unterscheiden", "Stereochemie vorhersagen"]` enthält er `Lernziele:\n- SN1 und SN2 unterscheiden\n- Stereochemie vorhersagen`; mit `source_text` steht `Lernziele:` vor `Quelltext:`; 11 Ziele → 422.
- [ ] **Step 2–4:** RED, implementieren, GREEN; komplette Suite + ruff.
- [ ] **Step 5: Commit** `feat: add learning goals and olympiad audience to import prompt`

### Task 4: Lehrplan-Panel im Admin-Dashboard

**Files:**
- Create: `frontend/src/components/admin/Curriculum.jsx`, `frontend/src/components/admin/Curriculum.test.jsx`
- Modify: `frontend/src/services/appwrite.js`, `frontend/src/components/AdminDashboard.jsx`, `frontend/src/components/admin/ImportForm.jsx`, `frontend/src/services/lessonGenerator.js`, zugehörige Tests

**Interfaces:**
- Consumes: Task 2 (`CURRICULUM`, `CURRICULUM_AREAS`, `topicStatus`, `curriculumProgress`, `levelDifficulty`), Task 3 (`learning_goals`).
- Produces:
  - `fetchAllLessons()` in `services/appwrite.js`: Demo-Modus → `DEMO_DRAFTS`, sonst `fetchLessons()` (alle Status).
  - `fetchImportPrompt({ …, learningGoals })` sendet `learning_goals` (weggelassen, wenn leer).
  - `<Curriculum lessons={…} onCreate={(topic) => void} />`: oben „<veröffentlicht> von <total> Themen veröffentlicht“ und, wenn `next`, „Nächstes Thema: <title>“ mit Knopf „Lektion erstellen“ (`btn btn-core`); sonst „Alle Themen haben eine Lektion.“ Darunter je Bereich eine aufklappbare Liste (`<details>`) mit Themen: Titel, Niveau („Niveau 2“), Status-Text „keine Lektion“ / „Entwurf“ / „veröffentlicht“ und Knopf „Erstellen“ (bei „veröffentlicht“: „Weitere Lektion“).
  - `<ImportForm preset={topic|null} onCreated={…} />`: Ändert sich `preset`, werden Thema (= `preset.title`), Schwierigkeit (`levelDifficulty(preset.level)`), Aufbau (ein Typ → „Eine Aufgabe“ mit diesem Typ; mehrere → „Kombiniert“ mit diesen Typen) gesetzt und die Lernziele unter dem Thema als Liste angezeigt. Der Prompt bekommt `learningGoals: preset.goals`. Beim Speichern ist `topic` die Themen-ID (`preset.id`); ohne Preset wie bisher der eingegebene Text. Tippt der Admin das Thema um, wird das Preset verworfen.
  - `AdminDashboard`: lädt zusätzlich `fetchAllLessons()` (beim Öffnen, nach Import, nach Veröffentlichen); zeigt `<Curriculum>` über der Entwurfsliste; `onCreate` setzt das Preset und scrollt das Import-Panel ins Bild (`scrollIntoView({ behavior: "smooth", block: "start" })`).

- [ ] **Step 1: Failing tests:** `Curriculum`: ohne Lektionen → „0 von 34 Themen veröffentlicht“ und „Nächstes Thema: <CURRICULUM[0].title>“; Klick auf „Lektion erstellen“ ruft `onCreate` mit `CURRICULUM[0]`; ein Thema mit Entwurf zeigt „Entwurf“; alle belegt → „Alle Themen haben eine Lektion.“ `ImportForm`: Preset mit zwei Typen → Segment „Kombiniert“ aktiv, beide Checkboxen an, Lernziele sichtbar; „Prompt kopieren“ sendet `learningGoals`; Speichern sendet `topic: preset.id`; Thema ändern → Speichern sendet den getippten Text. `fetchAllLessons` im Demo-Modus ruft `listDocuments` nicht auf. `AdminDashboard`: Lehrplan wird angezeigt; „Lektion erstellen“ füllt das Thema im Import-Panel.
- [ ] **Step 2–4:** RED, implementieren, GREEN; Frontend-Suite, Lint, Build.
- [ ] **Step 5:** Sichtprüfung im Dev-Server (hell, dunkel, schmal) durch den Controller.
- [ ] **Step 6: Commit** `feat: olympiad curriculum panel that suggests the next lesson`

---

## Anhang A: Lehrplan (`frontend/src/data/curriculum.js`)

Format je Zeile: `id` · Bereich · Titel · Niveau · Aufgabentypen · Lernziele.

**organik**
1. `o-bindung` · Bindung und Hybridisierung am Kohlenstoff · 1 · molecule_builder, quiz · sp³, sp² und sp am Kohlenstoff erkennen; Bindungswinkel und Molekülgeometrie vorhersagen.
2. `o-nomenklatur` · IUPAC-Nomenklatur · 1 · quiz, molecule_builder · Alkane, Alkene, Alkine und einfache funktionelle Verbindungen benennen; aus einem Namen die Struktur zeichnen.
3. `o-gruppen` · Funktionelle Gruppen · 1 · drag_drop_groups, molecule_builder · Alkohole, Aldehyde, Ketone, Carbonsäuren, Ester, Amine und Amide erkennen; Stoffklassen zuordnen.
4. `o-isomerie` · Konstitutionsisomerie · 1 · molecule_builder, quiz · Isomere zu einer Summenformel finden; Ketten-, Stellungs- und Funktionsisomere unterscheiden.
5. `o-stereo` · Stereochemie: Chiralität, R/S und E/Z · 2 · quiz, tutorial · Stereozentren finden und nach CIP benennen; Enantiomere, Diastereomere und meso-Verbindungen unterscheiden.
6. `o-effekte` · Induktive und mesomere Effekte, Acidität · 2 · quiz, drag_drop_groups · Acidität und Basizität organischer Verbindungen über I- und M-Effekte vergleichen; Resonanzstrukturen zeichnen.
7. `o-radikal` · Radikalische Substitution · 1 · tutorial, reaction_arrow · Start, Kette und Abbruch der Halogenierung beschreiben; Selektivität über Radikalstabilität begründen.
8. `o-sn` · Nukleophile Substitution (SN1, SN2) · 2 · tutorial, reaction_arrow, quiz · SN1 und SN2 nach Substrat, Nukleophil, Abgangsgruppe und Lösungsmittel unterscheiden; Stereochemie vorhersagen.
9. `o-elim` · Eliminierung (E1, E2) · 2 · tutorial, quiz · E1 und E2 unterscheiden; Zaitsev- und Hofmann-Produkt vorhersagen; Konkurrenz zur Substitution einschätzen.
10. `o-addition` · Elektrophile Addition an Alkene und Alkine · 2 · reaction_arrow, quiz · Markownikow-Regel anwenden; Carbokation-Umlagerungen und anti-Addition von Brom erklären.
11. `o-aromaten` · Aromatizität und elektrophile aromatische Substitution · 2 · tutorial, quiz · Aromatizität mit der Hückel-Regel prüfen; dirigierende Wirkung von Substituenten vorhersagen.
12. `o-carbonyl` · Nukleophile Addition an Carbonylverbindungen · 2 · tutorial, reaction_arrow · Reaktivität von Aldehyden und Ketonen vergleichen; Halbacetale, Acetale, Imine und Grignard-Produkte bilden.
13. `o-saeurederivate` · Carbonsäuren und ihre Derivate · 2 · reaction_arrow, quiz · Reaktivitätsreihe der Derivate begründen; Veresterung, Verseifung und Amidbildung formulieren.
14. `o-enolat` · Enole, Enolate, Aldol- und Claisen-Reaktion · 3 · tutorial, reaction_arrow · Keto-Enol-Tautomerie erklären; Aldol- und Claisen-Produkte vorhersagen.
15. `o-redox` · Oxidation und Reduktion in der organischen Chemie · 2 · reaction_arrow, quiz · Oxidationszahlen am Kohlenstoff bestimmen; passende Oxidations- und Reduktionsmittel wählen.
16. `o-amine` · Amine und Stickstoffverbindungen · 2 · quiz, drag_drop_groups · Basizität von Aminen vergleichen; Amine herstellen und umsetzen.
17. `o-perizyklisch` · Diels-Alder-Reaktion · 3 · tutorial, quiz · Dien und Dienophil erkennen; Produkt und Stereochemie der Diels-Alder-Reaktion vorhersagen.
18. `o-biomolekuele` · Biomoleküle: Kohlenhydrate, Aminosäuren, Lipide · 2 · drag_drop_groups, quiz · Fischer- und Haworth-Projektion lesen; Peptidbindung und isoelektrischen Punkt erklären.
19. `o-polymere` · Polymere · 2 · quiz, drag_drop_groups · Polymerisation und Polykondensation unterscheiden; Monomere aus einem Polymer ableiten.
20. `o-retro` · Retrosynthese und Mehrstufensynthese · 3 · retrosynthesis, tutorial · Zielmoleküle in Synthesebausteine zerlegen; eine mehrstufige Synthese planen.

**analytik**
21. `a-titration` · Säure-Base- und Redoxtitration · 1 · quiz, tutorial · Äquivalenzpunkt und Gehalt berechnen; geeigneten Indikator wählen.
22. `a-ir` · IR-Spektroskopie · 2 · spectroscopy_match, quiz · Charakteristische Banden funktionellen Gruppen zuordnen; aus einem IR-Spektrum die Stoffklasse ableiten.
23. `a-nmr` · ¹H- und ¹³C-NMR-Spektroskopie · 3 · spectroscopy_match, quiz · Chemische Verschiebung, Integral und Kopplung deuten; aus Spektren eine Struktur ableiten.
24. `a-ms` · Massenspektrometrie · 3 · spectroscopy_match, quiz · Molekülion und Isotopenmuster erkennen; typische Fragmentierungen deuten.

**physikalisch**
25. `p-stoechiometrie` · Stöchiometrie und Stoffmenge · 1 · quiz, tutorial · Mit Stoffmenge, molarer Masse und Konzentration rechnen; Ausbeute und limitierenden Reaktanten bestimmen.
26. `p-thermo` · Thermochemie · 2 · quiz, tutorial · Reaktionsenthalpien mit dem Satz von Hess berechnen; Entropie und Gibbs-Energie anwenden.
27. `p-gleichgewicht` · Chemisches Gleichgewicht · 2 · quiz, tutorial · Gleichgewichtskonstanten aufstellen und berechnen; Verschiebungen nach Le Chatelier vorhersagen.
28. `p-saeurebase` · Säuren, Basen und Puffer · 2 · quiz, tutorial · pH-Werte starker und schwacher Säuren berechnen; Puffer mit der Henderson-Hasselbalch-Gleichung auslegen.
29. `p-kinetik` · Reaktionskinetik · 2 · quiz, tutorial · Geschwindigkeitsgesetze und Reaktionsordnung bestimmen; Arrhenius-Gleichung anwenden.
30. `p-elektrochemie` · Elektrochemie · 2 · quiz, tutorial · Zellspannungen aus Standardpotentialen berechnen; die Nernst-Gleichung anwenden.

**anorganisch**
31. `i-atombau` · Atombau und Periodensystem · 1 · quiz, drag_drop_groups · Elektronenkonfigurationen aufstellen; Trends im Periodensystem erklären.
32. `i-bindung` · Chemische Bindung und VSEPR · 1 · quiz, tutorial · Lewis-Formeln zeichnen; Molekülgeometrien mit dem VSEPR-Modell vorhersagen.
33. `i-hauptgruppen` · Chemie der Hauptgruppenelemente · 2 · quiz, drag_drop_groups · Typische Verbindungen und Reaktionen der Hauptgruppen kennen; Oxidationsstufen zuordnen.
34. `i-komplexe` · Komplexchemie · 3 · quiz, tutorial · Komplexe benennen und Koordinationszahlen bestimmen; Ligandenfeldaufspaltung und Isomerie erklären.
