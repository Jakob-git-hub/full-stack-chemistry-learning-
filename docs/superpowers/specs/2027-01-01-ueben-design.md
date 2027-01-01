# Üben

Stand: 2027-01-01 · Status: freigegeben von jakob (im Gespräch, 2027-01-01) · Runde 1 von 3

## Wozu

Für Lernende, die regelmäßig kommen und ihr Chemiewissen ausbauen wollen. Bisher merkt sich nichts, welche Fragen
falsch waren. Wer eine Lektion geschafft hat, sieht ihre Fragen nur noch zufällig in der Tagesaufgabe.

## Verhalten

- Karte „Üben“ auf dem Lernpfad, unter der Tagesaufgabe. Sie erscheint nur mit Profil und mindestens einer Ankreuzfrage
  aus einer geschafften Lektion. Der Knopf ist nicht orange: Orange bleibt bei der nächsten Lektion.
- Eine Runde hat bis zu 8 Fragen. Reihenfolge: Fragen, deren letzte Antwort falsch war (älteste zuerst), dann nie geübte, dann die am längsten
  nicht geübten.
- Ein Versuch je Frage. Danach stehen Lösung und Erklärung da, und es geht auf Knopfdruck weiter.
- Kein Herz, keine XP, kein Streak. Üben soll nichts kosten und sich nicht ausnutzen lassen.
- Am Ende: wie viele richtig waren, und aus welchen Lektionen die falschen kamen; jede lässt sich von dort öffnen.
- Eine falsche Antwort merkt sich die App beim Üben, in der Lektion und in der Tagesaufgabe. Eine richtige Antwort beim
  Üben oder in der Tagesaufgabe löscht die Markierung. Eine richtige Antwort in der Lektion löscht sie nicht: Dort darf
  man raten, bis es stimmt.
- Jede Antwort wird sofort gespeichert. Scheitert das, geht die Runde weiter, und die Antwort geht mit der nächsten noch
  einmal mit. Bleibt am Ende etwas übrig, steht dort „Erneut speichern“.

## Ansätze

| Ansatz | Bewertung |
|---|---|
| Fehler im Browser merken | verworfen: jedes Gerät hätte seine eigene Liste |
| **Fehler im Profil merken** | gewählt von jakob: dieselbe Liste auf Telefon und Laptop |

## Daten

Neues Feld `practice` (Text) in `user_profiles`, ein JSON-Objekt:
`{"<lektion>:<abschnitt oder ->": {"at": "2027-01-01", "wrong": true}}`. Höchstens 180 Einträge, mehr passt nicht sicher in ein Textfeld (16.383 Zeichen); zuerst fallen die ältesten
ohne Fehler weg.

`POST /practice` nimmt `{"answers": [{"lesson_id", "section", "correct"}]}` (1 bis 20) und glaubt dem Browser: Die Liste
gehört nur der Person selbst, und es gibt nichts zu gewinnen.

Das Feld muss in Appwrite angelegt werden. Fehlt es, scheitert nur das Speichern der Übungen; Anlegen, Lektionen,
Tagesaufgabe und Zurücksetzen laufen weiter. Darum steht `practice` nicht in `FRESH_PROGRESS`.

## Nicht-Ziele

Andere Aufgabentypen als Ankreuzfragen, Erinnerungen, feste Wiederholungsabstände, Üben für Gäste.
