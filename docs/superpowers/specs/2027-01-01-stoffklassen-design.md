# Stoffklassen

Stand: 2027-01-01 · Status: freigegeben von jakob (im Gespräch, 2027-01-01) · Runde 2 von 3

## Wozu

Nachschlagen kennt bisher Elemente und den Baukasten, aber keine organische Chemie. Wer in einer Lektion über „Ester“
stolpert, soll in Sekunden sehen, woran man ihn erkennt, wie er heißt und wie er reagiert.

## Verhalten

- Dritter Reiter „Stoffklassen“ in Nachschlagen, zwischen Periodensystem und Molekülbaukasten.
- 14 Klassen, zum Auswählen. Zur gewählten steht da: funktionelle Gruppe, Benennung mit Beispiel, typische Reaktionen,
  Eigenschaften und ein Beispielmolekül als Modell.
- „Im Baukasten öffnen“ legt das Beispiel auf die freie Fläche. Liegt dort schon eine Zeichnung, fragt ein Dialog vorher.
- Die Auswahl übersteht den Seitenwechsel wie das gewählte Element (`lookup` in `App.jsx`).

## Ansätze

| Ansatz | Bewertung |
|---|---|
| **Fester Inhalt in `data/substanceClasses.js`** | gewählt: ohne Netz und ohne Account lesbar, im Pull Request prüfbar |
| Inhalte in Appwrite | verworfen: 14 kurze Texte, die sich kaum ändern |

## Nicht-Ziele

Reaktionsmechanismen, Stoffklassen der Biochemie, Verknüpfung mit Lektionen.
