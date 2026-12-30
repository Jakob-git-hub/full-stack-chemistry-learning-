# Tagesaufgabe

Stand: 2026-12-30 · Status: freigegeben von jakob (Karte, 2026-12-30)

## Wozu

Ein kleiner Grund, jeden Tag wiederzukommen, auch wenn alle Lektionen geschafft sind. Nebenbei wiederholt man,
was man schon gelernt hat.

## Verhalten

- Karte auf dem Lernpfad, unter der nächsten Lektion. Nach der Antwort: Erklärung und „Morgen gibt es die nächste“.
- Eine Ankreuzfrage pro Tag aus einer Lektion, die man geschafft hat; zuerst aus Lektionen, die am längsten zurückliegen.
- Ein Versuch, kein Herz. Richtig gibt 10 XP, die zum Tagesziel zählen. Mitmachen zählt immer für den Streak.
- Nur mit Account und mindestens einer geschafften Lektion mit so einer Frage. Sonst fehlt die Karte.
- Ein Tag ist ein UTC-Tag, wie beim Streak.
- Gespeichert werden Tag, Frage und ob die Antwort richtig war: neues Feld `daily` in `user_profiles`, Hinweis in der Datenschutzerklärung.

## Ansätze

| Ansatz | Bewertung |
|---|---|
| **Frage aus geschafften Lektionen** | gewählt: keine neuen Inhalte, passt zum eigenen Stand |
| Für alle dieselbe Frage | verworfen: fragt Themen ab, die manche noch nicht hatten |
| Täglich neu geschriebene Fragen | verworfen: Hunderte Fragen müssten geprüft werden |

## Nebenwirkung

Wiederholte Lektionen zählen jetzt ebenfalls für den Streak, wie schon im Demo-Modus. Bisher setzte eine
Wiederholung nur den letzten Lerntag; die Tagesaufgabe danach hätte den Tag deshalb nicht mehr zählen können.

## Nicht-Ziele

Erinnerungen, Rangliste, andere Aufgabentypen, Nachholen verpasster Tage.
