# Suche im Lernpfad

Stand: 2027-01-01 · Status: freigegeben von jakob (im Gespräch, 2027-01-01) · Runde 3 von 3

## Wozu

Im langen Lernpfad sind die Kapitel zugeklappt. Wer „SN2“ oder „Ester“ lernen will, soll nicht blättern müssen.

## Verhalten

- Suchfeld über den Kapiteln, nur im langen Pfad (mehr als 12 Lektionen).
- Gesucht wird in Titel, Molekülname, Formel, Lehrplanthema, Lernzielen und Kapitel. CH4 findet CH₄, Umlaute und
  Bindestriche sind egal. Mehrere Wörter müssen alle passen.
- Während der Suche stehen die Treffer statt der Kapitel da, die besten zuerst. Jeder nennt sein Kapitel und lässt sich
  starten. Ohne Treffer steht dort ein Satz und ein Knopf, der die Suche leert.
- Die Suche läuft im Browser über die geladenen Lektionen. Die Eingabe wird nicht gespeichert oder verschickt.

## Ansätze

| Ansatz | Bewertung |
|---|---|
| **Im Browser suchen** | gewählt: alle Lektionen sind schon geladen, geht ohne Netz |
| Volltextsuche in Appwrite | verworfen: braucht Indizes und Netz, findet keine Lernziele |

## Nicht-Ziele

Filter, Suche im Lektionstext, Suche über Nachschlagen und Olympiade.
