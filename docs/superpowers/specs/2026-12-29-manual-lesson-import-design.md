# Lektionen per LLM-Prompt erstellen und als JSON importieren

Stand: 2026-12-29 · Status: zur Freigabe

## Hintergrund und Ziel

Die automatische Lektions-Generierung (`/generate-agent-lesson`,
`/generate-spider-lesson`) braucht einen LLM-API-Key, den es nicht gibt. Sie hat
deshalb nie funktioniert. Ziel: Der Admin erzeugt Lektionen mit einem beliebigen
LLM seiner Wahl (Chat-UI, kein Key nötig) und bringt das Ergebnis zuverlässig
als **Entwurf** in Appwrite.

## Teil 1: Prompt kopieren, JSON importieren (freigegeben: Ansatz A)

Ablauf im Admin-Dashboard (neues Panel neben/statt `GenerateForm.jsx`):

1. Admin wählt Thema, Schwierigkeit, Aufgabentyp (oder combined + Formate).
2. Backend liefert den exakten Prompt: `POST /lessons/prompt` (Admin-Auth,
   braucht keinen LLM-Key). Er wird aus `TYPE_INSTRUCTIONS`, `CHALLENGE_TYPE_GUIDE`
   und dem `LessonStructure`-Schema gebaut, damit er nicht von der Validierung
   abweicht. Optionales Feld „Quelltext“ ersetzt das Scraping.
3. Button „Prompt kopieren“. Der Admin lässt das LLM ein JSON erzeugen.
4. Admin fügt das JSON ein. `POST /lessons/import` (Admin-Auth):
   - tolerant parsen (Markdown-Codezäune, Text vor/nach dem JSON entfernen),
   - als `LessonStructure` laden, `validate_lesson` ausführen,
   - bei Fehlern `422` mit **deutschen, pfadgenauen Meldungen** zurückgeben
     (z. B. „Abschnitt 2: target_smiles fehlt“), die der Admin dem LLM zurückgeben kann,
   - sonst mit `save_lesson_to_appwrite` als `draft` speichern, danach der
     bestehende Ablauf (bearbeiten, veröffentlichen).
5. Die UI zeigt Erfolg erst, wenn Appwrite die Lektion wirklich gespeichert hat.

### Speichern muss laut scheitern

`save_lesson_to_appwrite` gibt ohne Appwrite-Credentials still eine
`local-…`-ID zurück. Für den Import wird das ein Fehler (`503`, klare
Meldung). Der Generierungspfad behält sein altes Verhalten, bis er entfernt wird.

### Nicht-Ziele

- Kein GitHub-Issue-Workflow, kein Action-Workflow, keine Secrets in GitHub.
- Kein Schreiben aus dem Browser direkt nach Appwrite (Validierung bleibt serverseitig).
- Die alten Generierungs-Endpoints und `GenerateForm` werden nicht gelöscht (eigene Aufräumaufgabe).
- Keine neuen Aufgabentypen, kein Schema-Umbau.

### Anti-Ziele

- Ein importiertes JSON, das später im Player abstürzt (darum dieselbe `validate_lesson`-Prüfung inkl. Spielbarkeit).
- Ein „Gespeichert“, das nicht in Appwrite steht.

## Teil 2: Abschluss von Lektionen durch Nutzer (eigenes Problem)

Abgeschlossene Lektionen sollen zuverlässig im Nutzerprofil in Appwrite landen.
Das ist unabhängig von Teil 1 und bekommt eigene Plan-Aufgaben. Es ist **noch
nicht reproduziert**; erster Schritt ist die Diagnose (Reproduktion gegen das
Heroku-Backend, `systematic-debugging`), nicht Raten.

Verdächtige Stellen:

- `completeLesson` in `lessonGenerator.js` fällt bei **jedem** Backend-Fehler still auf `localStorage` zurück; der Nutzer sieht keinen Hinweis.
- `POST /lessons/complete` antwortet `503`, wenn Appwrite im Backend nicht konfiguriert ist; auch das landet im stillen Fallback.
- Der Offline-Pfad in `UserProfileContext.jsx` schreibt direkt ins Profil und kann Backend-Regeln (XP serverseitig) umgehen.

Gewünschtes Verhalten (Entwurf, nach der Diagnose zu bestätigen): Wenn Appwrite konfiguriert ist
und das Speichern scheitert, bekommt der Nutzer eine sichtbare Meldung mit
„Erneut versuchen“ (`saveResult` in `App.jsx` hat dafür schon `lessonError`),
statt eines stillen lokalen Erfolgs. Der Demo-Modus ohne Appwrite bleibt unverändert.

## Ansätze (Kurzfassung)

| Ansatz | Bewertung |
|---|---|
| **A. Prompt + Import im Dashboard, Validierung im Backend** | gewählt: wenige bewegliche Teile, nutzt vorhandene Validierung und Auth |
| B. GitHub-Issue als Prompt-Träger plus Action | verworfen: nur Umweg für Text, braucht Secrets |
| C. Browser schreibt direkt nach Appwrite | verworfen: keine serverseitige Validierung |

## Randbedingungen

- Deutsche UI-Texte und Kommentare; Baukasten-Design und Tokens, hell und dunkel.
- Demo-Modus ohne `VITE_APPWRITE_PROJECT_ID` muss weiter funktionieren (Panel dort deaktiviert oder mit Demo-Hinweis).
- `challenge` wird als JSON-String gespeichert; keine unbekannten Appwrite-Attribute.
- Tests: Backend (`pytest`: Parser, Fehlermeldungen, Auth, Speichern), Frontend (Vitest). Ausführen über den `verify`-Skill.

## Dem Umsetzer überlassen

Name und Platzierung des Panels, genaue Fehlertexte, Prompt-Formulierung im Detail.

## Teil 3: Offene Issues #168 bis #174

Auf Wunsch des Nutzers gehören diese sieben Issues zum Umfang: #168 (Null Herzen
werden zu 3), #169 (Spider verliert Thema und Kategorie), #170 (nur 25 Lektionen
geladen), #171 (SMILES-Ringschluss mit Bindungssymbol), #172 (Passwort mindestens
8 Zeichen), #173 (Entwurfsvorschau im Demo-Modus), #174 (Demo-Modus ruft Appwrite
auf, Umschalter ohne Wirkung). Jedes Issue bekommt einen eigenen Fix mit Test.
PR #165 hat Fixes dafür, ist aber groß und im Konflikt mit `main`; er wird nicht
gemergt. Zu #174: Der Umschalter in den Einstellungen wird entfernt, weil der
Modus von `VITE_APPWRITE_PROJECT_ID` abhängt (Entscheidung des Planers).

#169 (Spider) wird nicht behoben und ist als „not planned“ geschlossen: Der Spider gehört zum ungenutzten Generierungsweg.
