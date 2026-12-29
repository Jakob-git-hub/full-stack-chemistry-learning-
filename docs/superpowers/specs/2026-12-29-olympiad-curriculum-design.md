# Olympiade-Lehrplan im Admin-Workflow und Veröffentlichen reparieren

Stand: 2026-12-29 · Status: zur Freigabe

## Hintergrund

1. **Veröffentlichen geht nicht.** Ursache gefunden: Das Appwrite-Python-SDK 28.5
   (`backend/requirements.txt`) liefert Dokumente als Modelle, deren
   `model_dump(by_alias=True)` die eigenen Attribute unter einem Schlüssel `data`
   verschachtelt (`{"$id": …, "data": {"title": …, "challenge": …}}`).
   `_sdk_to_dict` in `backend/main.py` übernimmt das unverändert. Jeder Zugriff wie
   `document.get("challenge")` liefert deshalb `None`:
   - `POST /lessons/{id}/publish` meldet immer „ungültige Aufgabe“ (422).
     Nachgestellt mit dem echten Entwurf „Aceton“: Alle sechs Aufgaben bestehen
     `validate_challenge`; der Fehler liegt nur im Auslesen.
   - **`POST /lessons/complete` überschreibt den Fortschritt:** `completed_lessons`,
     `xp`, `streak` werden als leer gelesen und mit nur der neuen Lektion
     zurückgeschrieben. Das erklärt, warum im Profil nur eine Lektion und 30 XP stehen.
   - Ebenso betroffen: XP nach Schwierigkeit (`_lesson_xp_reward`), `GET /lessons`,
     `GET /lessons/{id}`, Bearbeiten, Sortieren, Admin-Prüfung über `is_admin`.
   Die Tests haben das nicht gefunden, weil die Mocks schon flache Dicts liefern.
2. **Der Admin weiß nicht, welche Lektion als Nächstes dran ist.** Zielgruppe der App:
   **Vorbereitung auf die Chemie-Olympiade** (IChO-Auswahlverfahren). Es gibt keinen
   Lehrplan, nur freie Themen.

## Ziele

- Veröffentlichen, Abschließen und alle Lesezugriffe sehen die echten Attribute.
  Zuerst ausliefern (eigener PR), weil jeder Lektionsabschluss gerade Fortschritt löscht.
- Ein fester, geordneter **Olympiade-Lehrplan** im Admin-Dashboard: Bereiche → Themen,
  je Thema Lernziele, Niveau und passende Aufgabentypen.
- Je Thema ist sichtbar, ob es keine Lektion, einen Entwurf oder eine veröffentlichte
  Lektion hat; oben steht der Fortschritt („12 von 34 Themen veröffentlicht“) und das
  **nächste Thema** mit „Lektion erstellen“.
- „Lektion erstellen“ füllt das Import-Panel vor (Thema, Schwierigkeit, Aufgabentypen)
  und gibt die Lernziele und die Zielgruppe in den Prompt.

## Nicht-Ziele

- Kein Lehrplan-Editor (die Liste liegt im Code, Änderungen per Commit).
- Kein Lernpfad-Umbau für Lernende; der Lehrplan ist ein Admin-Werkzeug.
- Keine neuen Aufgabentypen; Themen ohne passenden Typ nutzen Quiz und Tutorial.
- Keine Datenrettung des überschriebenen Fortschritts (nicht wiederherstellbar).

## Entscheidungen (meine, zur Prüfung)

- **Lehrplan-Inhalt:** angelehnt an den Aufbau des IChO-Syllabus (Niveau 1 = Schulstoff,
  2 = nationale Runden, 3 = IChO), Schwerpunkt Organik, dazu Analytik, Physikalische und
  Anorganische Chemie. Eigene Formulierung, keine Kopie des Syllabus. Niveau → Schwierigkeit:
  1 = easy, 2 = medium, 3 = hard.
- **Verknüpfung Lektion ↔ Thema:** über das vorhandene Attribut `topic` der Lektion, das die
  Themen-ID trägt (z. B. `o-sn`). Kein neues Appwrite-Attribut.
- **Nächstes Thema:** das erste Thema in Lehrplan-Reihenfolge ohne jede Lektion.
- **Zielgruppenzeile im Import-Prompt:** immer enthalten.

## Randbedingungen

Deutsch in UI und Kommentaren; Baukasten-Tokens, hell und dunkel; Demo-Modus funktioniert
(Lehrplan mit Demo-Entwürfen); Appwrite lehnt unbekannte Attribute ab.

## Ansätze

| Ansatz | Bewertung |
|---|---|
| **A. Fester Lehrplan im Frontend-Code, Abgleich über `topic`** | gewählt: kein Schema-Umbau, sofort nutzbar |
| B. Lehrplan als Appwrite-Collection mit Editor | verworfen: braucht Schema, Rechte und UI, ohne dass jetzt jemand den Lehrplan pflegen muss |
| C. LLM schlägt das nächste Thema vor | verworfen: braucht einen LLM-Key und ist nicht reproduzierbar |
