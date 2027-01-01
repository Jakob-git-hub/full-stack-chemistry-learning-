# Meeting: Runde 1 „Üben“

**Datum:** 2027-01-01 · **Gegenstand:** Commit a19f1a1
**Gesprochen:** orch, frontend, backend, designer, qa, security · **Abwesend:** monitor (läuft nur im Hintergrund)

| Agent | Urteil | Aufwand |
|---|---|---|
| orch | fail: Demo-Modus verliert die Merkung | S |
| frontend | fail: derselbe Fehler | M |
| backend | pass | S |
| designer | pass, 320 px und dunkel nicht gerendert | S |
| qa | pass | S–M |
| security | pass | S |

## Risiken und was daraus wurde

1. Demo: Der Herzverlust überschreibt die gerade gemerkte falsche Antwort (orch, frontend). **Behoben** in `saveLocal`, mit Test.
2. `notify.sh`: Text landet ungeschützt im AppleScript (security). **Behoben**, Übergabe als Argumente.
3. `notify.sh`: ganze Hook-Daten in `/tmp` (security). **Behoben**, sie werden nicht mehr protokolliert.
4. Screen Reader lesen die Rückmeldung evtl. nicht vor (designer). **Behoben**, der Status-Bereich steht immer da.
5. Gehaltene Eingabetaste überspringt die Erklärung (qa). **Behoben**.
6. Tagesaufgabe und Gäste ohne Test (qa). **Behoben**, `App.practice.test.jsx`.
7. „Alles nachgeholt“ kann bei überlappenden Speicherungen ausbleiben (frontend). **Behoben**.
8. Scheitert das Merken in Lektion oder Tagesaufgabe, gibt es keinen neuen Versuch (backend, orch). **Akzeptiert**: Die Frage ist dann nur nicht markiert.
9. Über 180 Einträge fallen die ältesten weg (backend). **Akzeptiert**, steht so in der Spezifikation.
10. `lesson_id` wird nicht gegen bekannte Lektionen geprüft (security). **Akzeptiert**: nur das eigene Profil, begrenzt auf 180.

## Nicht bestätigt

- „Falsche Merkungen gehen nie weg“ (backend): `Practice.jsx` schickt auch richtige Antworten.
- „Falsche Lösung lässt die Seite abstürzen“ (designer): `questionsIn` lässt solche Fragen weg.
- „Falsche Reihenfolge“ (orch): Die älteste zuerst ist gewollt; die Spezifikation sagt es jetzt eindeutig.

## Empfehlung

**Ausliefern** nach den Korrekturen oben. Runden 2 und 3 wie geplant.
