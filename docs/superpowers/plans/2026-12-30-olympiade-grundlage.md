# Olympiade-Training, Teil 1 (Grundlage) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.
> Umgesetzt. Abweichungen: Ob ein Thema im Lehrplan steht, prüft die Redaktion im Frontend (dort liegt der Lehrplan).
> `alternatives` erlaubt bei Gleichungen und Strukturen weitere richtige Schreibweisen (z. B. die andere Grenzformel eines Aromaten).
> Die Palette einer Struktur heißt `palette`.

**Goal:** Aufgaben speichern, automatisch bewerten und im Admin-Bereich mit Lösung prüfen und veröffentlichen.

**Architecture:** Zwei Appwrite-Tabellen, die nur das Backend liest und schreibt. Das Backend prüft den Aufbau einer
Aufgabe und gibt Lösungen erst nach der Abgabe heraus; bewertet wird im Frontend (`utils/grading/`). Der
Olympiade-Reiter für Lernende folgt in Teil 2, bis dahin ändert sich für sie nichts.

**Tech Stack:** FastAPI, Appwrite, React, Vitest.

**Spec:** docs/superpowers/specs/2026-12-30-olympiade-training-design.md

## Global Constraints

- UI-Texte und Kommentare deutsch, Baukasten-Tokens, hell und dunkel; Demo-Modus läuft weiter.
- Lösungen verlassen das Backend für Lernende erst mit der Abgabe.
- Punkte: Aufgabe = Summe der Teilaufgaben. Halbe Punkte sind erlaubt.
- Nichts wird veröffentlicht, bevor jakob es geprüft hat.
- Tabellen zuerst live anlegen, dann mergen.

## Datenform

`content`: `{ "intro": str, "parts": [{ "id": "a", "type", "points", "topic", "prompt", "carry"?: str, ... }] }`
`solution`: `{ "a": { ..., "explanation": str }, ... }`

| type | im content | in der solution |
|---|---|---|
| `choice` | `options: [{id, text}]`, `multiple: bool` | `correct: [id]` |
| `number` | `unit: str` | `value: float`, `tolerance: 0.02`, `carried?: float` |
| `equation` | – | `equation: str`, `alternatives?: [str]` |
| `short` | – | `accepted: [str]` |
| `structure` | `palette?: [str]` | `target_smiles: str`, `alternatives?: [str]` |
| `self` | – | `checklist: [{text, points}]` |

`carry` ist der Text „Weiter mit: …“, `carried` das Ergebnis, das mit diesem Wert herauskommt.

## Review Focus

- `0,25`, `0.25`, `2,5e-1`, `2,5·10^-1`, `-1.234,5`: gleiche Zahl, sonst „keine Zahl“, nie still falsch.
- Lösungswert 0: Die Toleranz in Prozent ergibt 0, also zählt dann ein absoluter Abstand von `tolerance`.
- Gleichung mit Ladungen, Zuständen, Hydraten und Pfeilarten: `Fe^3+`, `Fe3+`, `(aq)`, `CuSO4·5H2O`, `->`, `→`, `⇌`.
- Entwurf, dessen eigene Lösung nicht die volle Punktzahl erreicht: lässt sich nicht veröffentlichen.
- Account oder Fortschritt gelöscht: Auch die Versuche sind weg, auch bei mehr als 100.

### Task 1: Zahlen, Ankreuzen, Kurzantwort bewerten

**Files:** Create `frontend/src/utils/grading/number.js`, `grading/index.js`, `grading/grading.test.js`

**Interfaces:** `parseNumber(text) -> number | null`;
`gradePart(part, solution, answer) -> { points: number, max: number, kind: "auto" | "self", state: "right" | "half" | "wrong" | "empty" | "unreadable" }`

- [x] Tests: `parseNumber` mit allen Schreibweisen oben; Toleranzgrenze innen und außen; `carried` gilt voll;
      Ankreuzen: alles richtig voll, genau ein Kreuz zu viel oder zu wenig halb, sonst 0, bei `multiple: false` nur voll oder 0;
      Kurzantwort ohne Rücksicht auf Leerzeichen, Tief- und Hochstellung; Formeln mit Groß- und Kleinschreibung (`Co` ist nicht `CO`), Namen ohne
- [x] Umsetzen, Tests grün, Commit

### Task 2: Reaktionsgleichungen bewerten

**Files:** Create `frontend/src/utils/grading/equation.js`, `grading/equation.test.js`

**Interfaces:** `parseEquation(text) -> { left: Map<string, number>, right: Map<string, number> } | null`;
`compareEquations(mine, target) -> "right" | "unbalanced" | "wrong"`

Stoffe werden als normierter Text verglichen, Zustände fallen weg, gleiche Stoffe einer Seite werden addiert.
Koeffizienten stimmen, wenn ein gemeinsamer Faktor sie alle ineinander überführt.

- [x] Tests: `N2 + 3 H2 -> 2 NH3` gleich `6H2+2N2→4NH3`; falsch ausgeglichen gibt halbe Punkte; Seiten vertauscht ist falsch;
      `Fe^3+ + 3 OH^- -> Fe(OH)3` trennt Ladung und Plus; Elektronen `e-`; unvollständige Eingabe ergibt `null`
- [x] Umsetzen, in `gradePart` einbinden, Commit

### Task 3: Strukturen und Selbstbewertung

**Files:** Modify `grading/index.js`

**Interfaces:** Struktur-Antwort `{ atoms, bonds }` wie im Molekülbaukasten; Selbstbewertung `{ checked: [index] }`;
`gradeProblem(content, solution, answers) -> { parts: { [id]: Ergebnis }, auto, self, max }`;
`selfCheck(content, solution) -> string[]` meldet jede Teilaufgabe, deren Lösung nicht die volle Punktzahl erreicht

- [x] Tests: Struktur ohne Wasserstoffe richtig, Isomer falsch; Summe getrennt nach automatisch und selbst; `selfCheck` findet
      eine unlesbare Gleichung und eine nicht baubare Struktur
- [x] Umsetzen über `checkMolecule` und `modelForChallenge`, Commit

### Task 4: Aufgaben im Backend

**Files:** Create `backend/olympiad.py` (Modelle, Prüfung, Router), `backend/test_olympiad.py`; Modify `backend/main.py` (Router einbinden), `APPWRITE_SETUP.md`, `.github/workflows/ci-cd.yml` (Ruff auch für `olympiad.py`)

**Interfaces:** Admin: `GET /olympiad/admin/problems`, `POST /olympiad/admin/problems` (Import als Entwurf), `POST /olympiad/admin/problems/{id}/publish`, `DELETE /olympiad/admin/problems/{id}`.
Lernende: `GET /olympiad/problems` (Liste ohne Inhalt), `GET /olympiad/problems/{id}` (ohne `solution`)

- [x] Tests: Entwürfe sind für Lernende unsichtbar; `solution` steht in keiner Antwort an Lernende; Import nennt deutsche, pfadgenaue Fehler
      (fehlende Lösung, Punktsumme, unbekannter Typ, doppelte ID, unbekanntes Thema); ohne Admin-Recht 401 oder 403
- [x] Umsetzen, Commit

### Task 5: Versuche im Backend

**Files:** Modify `backend/olympiad.py`, `backend/main.py` (`/account/delete`, `/profile/reset`), Tests

**Interfaces:** `POST /olympiad/attempts` `{problem_id}` → Versuch; `PATCH /olympiad/attempts/{id}` `{answers}`;
`POST /olympiad/attempts/{id}/submit` → Versuch mit `solutions`; `PUT /olympiad/attempts/{id}/result` `{result}`; `GET /olympiad/attempts`.
Klausuren (`kind: "exam"`) kommen in Teil 3 dazu.

- [x] Tests: Fremde Versuche ergeben 404; nach der Abgabe lassen sich Antworten nicht mehr ändern; zweite Abgabe liefert dasselbe;
      Punkte über dem Höchstwert werden abgelehnt; einmalig 50 XP ab der Hälfte der automatischen Punkte; Streak über `_next_streak`;
      Löschen von Account und Fortschritt entfernt über 100 Versuche
- [x] Umsetzen, Commit

### Task 6: Prüfen und veröffentlichen im Admin-Bereich

**Files:** Create `frontend/src/components/admin/Problems.jsx`, `Problems.test.jsx`, `services/olympiadApi.js`; Modify `AdminDashboard.jsx` (Reiter „Olympiade“)

- [x] Tests: Vorschau zeigt je Teilaufgabe Text, Punkte, Lösung und Lösungsweg; meldet `selfCheck` etwas, ist „Veröffentlichen“ gesperrt und der Grund steht da
- [x] Umsetzen, im Browser ansehen (hell, dunkel, Telefon), `verify` laufen lassen, Commit
- [x] Tabellen live anlegen, Pull Request öffnen

## Danach

- **Teil 2, einzeln üben:** Reiter „Olympiade“, Aufgabenseite mit laufendem Speichern, Auswertung, „Meine Antwort stimmt“, Demo-Aufgabe, Datenschutz.
- **Teil 3, Probeklausur:** Zusammenstellung, Uhr, automatische Abgabe, Formelsammlung, Auswertung nach Bereichen.
- **Parallel:** 8 Aufgaben als Entwürfe und das Lehrplanthema „Metallorganische Chemie“ mit Lektion.

## Mitnehmen aus dem Review von PR 192

Im nächsten Push, sonst in diesem Teil: `seen` in `POST /daily` auf die jüngsten 200 Einträge begrenzen; Tagesaufgabe
neu wählen, wenn der Tab wieder sichtbar wird und ein neuer UTC-Tag begonnen hat. Je ein Test.
