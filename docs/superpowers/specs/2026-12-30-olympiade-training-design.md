# Olympiade-Training: Aufgabensammlung und Probeklausur

Stand: 2026-12-30 · Status: freigegeben von jakob (Karte, 2026-12-30)

## Wozu

Lernende sollen sich mit ChemVibe auf die **2. Runde** des deutschen Auswahlverfahrens zur
Internationalen Chemie-Olympiade vorbereiten, die erste Klausur. Die Lektionen erklären die Themen,
üben aber nicht das, was die Klausur verlangt: lange, zusammenhängende Aufgaben selbst lösen, rechnen,
Gleichungen aufstellen, sich 180 Minuten einteilen.

Vorbild ist die [offizielle Übungsklausur 2027](https://www.scienceolympiaden.de/media/3661/download/59_IChO_2027_Runde2_U%CC%88bungsklausur_Angabe_v1.pdf):
180 Minuten, 8 Aufgaben mit je 15 bis 20 Punkten, Formelsammlung und Periodensystem liegen bei, ein
nicht grafikfähiger Taschenrechner ist erlaubt. Die 2. Runde für 2027 war am 20.11.2026; die nächste ist
vermutlich im November 2027 (Annahme, noch kein Termin veröffentlicht).

**Von jakob entschieden (2026-12-30):** Olympiade-Vorbereitung als nächste große Funktion; ganz
ausgearbeitet statt kleiner erster Fassung; Ziel ist die 2. Runde; Ansatz A; Ergebnisse dürfen im Account
gespeichert werden. Alles andere ist ein Vorschlag, die wichtigsten Punkte stehen unter „Meine Festlegungen“.

## Ansätze

| Ansatz | Bewertung |
|---|---|
| **A. Aufgabensammlung, aus der auch Klausuren entstehen** | gewählt: Jede geprüfte Aufgabe nützt sofort, und jede neue macht die Klausuren abwechslungsreicher. Mehr Arbeit als C. |
| B. Feste Probeklausuren | am nächsten am Original, aber erst mit 8 fertigen Aufgaben nutzbar und beim zweiten Mal wenig wert |
| C. Olympiade-Lektionen im Lernpfad | am wenigsten Arbeit, aber Lektionen zeigen sofort richtig oder falsch und kosten Herzen; keine Klausur, keine Auswertung |

## Was Lernende sehen

Neuer Hauptreiter **Olympiade** neben Lernpfad, Nachschlagen und Profil.

```
Olympiade · 2. Runde
[ Probeklausur starten ]   8 Aufgaben · 180 Minuten

Einzeln üben
Organik         Grignard und Verwandte      20 P.   noch offen
Physikalisch    Gleichgewicht in der Gasphase  20 P.   12 von 20
...
```

### Eine Aufgabe

Einleitungstext, darunter die Teilaufgaben a), b), c) mit Punktzahl, frei anspringbar. Eingaben speichern
sich laufend. Keine Herzen, keine Rückmeldung vor der Abgabe. Vor der Abgabe nennt die App offene
Teilaufgaben. Danach: Punkte, eigene Antwort, richtige Antwort und Lösungsweg je Teilaufgabe.

| Antwortart | Eingabe | Bewertung |
|---|---|---|
| Ankreuzen | eine oder mehrere Antworten | alles richtig: volle Punkte; genau ein Kreuz zu viel oder zu wenig: halbe Punkte, sonst 0. Gibt es nur eine richtige Antwort: voll oder 0 |
| Zahl | Zahlenfeld, Einheit steht dahinter; Komma, Punkt und `1,5e-3` gelten | richtig innerhalb der Toleranz der Aufgabe (Standard 2 %) |
| Reaktionsgleichung | Textfeld, z. B. `N2 + 3 H2 -> 2 NH3`, Vorschau mit tiefgestellten Zahlen | Stoffe und Verhältnis der Koeffizienten müssen stimmen; Reihenfolge und Vielfache sind egal; richtige Stoffe, falsch ausgeglichen: halbe Punkte |
| Kurzantwort | Formel oder Name | Liste gültiger Schreibweisen je Aufgabe |
| Struktur | Molekülbaukasten; Wasserstoffe dürfen fehlen | gleiche Struktur wie das Ziel |
| Selbst bewertet | Lösung auf Papier, optional Stichworte | nach der Abgabe Musterlösung und Punkteliste zum Abhaken |

**Folgefehler:** Wie in der Übungsklausur („Weiter mit: …“) gibt es Zwischenwerte zum Weiterrechnen. Baut eine Teilaufgabe auf einem berechneten Wert auf, nennt sie einen
Ersatzwert („Weiter mit: 0,25 mol“). Das Ergebnis mit dem Ersatzwert und das mit dem richtigen Wert gelten beide voll.

### Probeklausur

- 8 Aufgaben aus der Sammlung: je 2 organisch, anorganisch und physikalisch, 1 Analytik, 1 gemischt mit
  Ankreuz- und Kurzfragen. Noch nie bearbeitete zuerst, dann die am längsten zurückliegenden.
- Der Knopf ist erst aktiv, wenn die Sammlung diese Mischung hergibt. Vorher steht dort, wie viele Aufgaben fehlen.
- Die Uhr läuft ab dem Start weiter, auch nach dem Schließen; man kann zurückkehren. Nach 180 Minuten
  gibt die App das zuletzt Gespeicherte ab. Es läuft höchstens eine Klausur, sie lässt sich abbrechen.
- Erreichbar sind Periodensystem und eine eigene, neu geschriebene Formelsammlung. Der freie
  Molekülbaukasten ist in der Klausur gesperrt, weil er Moleküle benennt.
- **Auswertung:** Punkte gesamt und je Bereich, Zeit, automatisch und selbst bewertete Punkte getrennt.
  Für die zwei schwächsten Themen steht dort je ein Link zur passenden Lektion.
  Keine Aussage, ob es für die 3. Runde reicht.

### Fortschritt und Gäste

- Erste Abgabe einer Aufgabe mit mindestens der Hälfte der automatisch bewerteten Punkte: einmalig 50 XP
  (wie eine schwere Lektion). Jede Abgabe zählt für den Streak.
- Bearbeiten braucht einen Account, wie die veröffentlichten Lektionen. Gäste sehen den Reiter mit einer
  kurzen Erklärung und „Account erstellen“. Der Demo-Modus enthält eine Aufgabe und speichert lokal.

## Aufgaben schreiben und prüfen

Claude schreibt Entwürfe, **jakob prüft die Chemie und veröffentlicht**. Im Admin-Bereich kommt dafür eine
Liste mit Vorschau samt Lösungen und Knopf „Veröffentlichen“. Ein Entwurf wird beim Speichern geprüft:
Punkte ergeben die Summe, jede Teilaufgabe hat eine Lösung, Strukturen sind baubar, und die eigene
Lösung erreicht in der Bewertung die volle Punktzahl.

Zum Start 8 Aufgaben, genau eine Klausur. Darunter die Schwerpunkte der
[Themenliste 2027](https://www.scienceolympiaden.de/media/3660/download/59_IChO_2027_Runde2_Checkliste_Themen_26-07-23.pdf?v=1):
Komplexchemie, Gleichgewichte in der Gasphase, metallorganische Chemie. Die letzte fehlt im Lehrplan und
bekommt dort ein eigenes Thema samt Lektion. Die Schwerpunkte wechseln jedes Jahr und werden angepasst, sobald
die neue Liste erscheint. Alle Aufgaben sind selbst geschrieben, nichts wird aus offiziellen Klausuren übernommen.

## Technik

- **Neue Appwrite-Tabellen**, beide ohne Rechte für Clients, nur über das Backend:
  - `problems`: `title`, `area`, `topics` (Themen-IDs des Lehrplans), `points`, `minutes`, `status`, `order`,
    `content` und `solution` (JSON als `mediumtext`).
  - `attempts`: `user_id` (Index), `kind` (`practice`/`exam`), `problem_ids`, `answers`, `result` (JSON),
    `started_at`, `submitted_at`, `points`, `max_points`.
- **Lösungen verlassen das Backend erst mit der Abgabe.** Deshalb liest die App Aufgaben nicht direkt aus Appwrite.
- **Bewertet wird auf dem Server** (von jakob geändert am 2026-12-30, vorher nur im Frontend): Die Abgabe liefert
  Punkte und Lösungen, und nur diese Punkte zählen für XP. Dieselben Regeln gibt es im Frontend für die Vorschau in
  der Redaktion und den Demo-Modus; gemeinsame Beispiele halten beide gleich. Selbst vergebene Punkte
  („Meine Antwort stimmt“, Punkteliste) zählen in der Auswertung, aber nicht für XP.
- **Endpunkte:** Aufgabenliste, Aufgabe ohne Lösung, Versuch beginnen, Antworten speichern, abgeben (sperrt die
  Antworten, liefert Lösungen), Ergebnis speichern; für Admins Liste, Import, Veröffentlichen.
  Für die Klausurzeit zählt die Serveruhr.
- Struktur-Aufgaben nutzen nur Elemente des Baukastens. Lithium- und Magnesiumverbindungen fragen wir als
  Formel ab. Stereochemie lässt sich im Baukasten nicht prüfen, sie kommt in Ankreuzfragen vor.
- „Account löschen“ und „Fortschritt löschen“ entfernen auch die Versuche. `Privacy.jsx` nennt die neuen Daten,
  bevor die Funktion live geht. `APPWRITE_SETUP.md` bekommt die Tabellen.
- Baukasten-Design, hell und dunkel, mit Tastatur und auf dem Telefon bedienbar. Der vierte Hauptreiter muss
  auch bei 360 px Breite passen.

## Reihenfolge

1. Tabellen, Endpunkte, Bewertung, Admin-Vorschau.
2. Einzeln üben, mit den ersten geprüften Aufgaben. Ab hier für Lernende nützlich.
3. Probeklausur, Formelsammlung, Auswertung.

Die 8 Aufgaben entstehen parallel dazu. Jeder Schritt ist ein eigener Pull Request.

## Nicht-Ziele

Rangliste, 3. und 4. Runde, Hausaufgabenrunde (1. Runde), Aufgaben-Editor, Bewertung durch eine KI,
Zeichnen von Mechanismen in der App, gekürzte Klausuren.

## Woran es scheitern würde

- Falsche Musterlösungen: schlimmer als keine Aufgabe. Darum die Prüfung durch jakob.
- Richtige Antworten, die als falsch gelten. Zahlen, Gleichungen und Kurzantworten bekommen darum Tests mit vielen
  Schreibweisen, und nach der Abgabe lässt sich jede automatische Bewertung mit „Meine Antwort stimmt“ selbst korrigieren;
  solche Punkte zählen als selbst bewertet.
- Verlorene Antworten in einer 180-Minuten-Klausur. Ohne Netz bleiben sie im Browser und werden nachgereicht. Nach
  Ablauf der Zeit nimmt der Server nur an, was bis zu zwei Minuten danach ankommt.

## Meine Festlegungen, bitte prüfen

1. Eigener Hauptreiter statt eines Bereichs im Lernpfad.
2. Halbe Punkte bei genau einem Fehler im Ankreuzen. Die offizielle Musterlösung nennt dafür keine Regel.
3. Die Klausuruhr läuft weiter, wenn man die App schließt.
4. 50 XP je Aufgabe, einmalig, ab der Hälfte der Punkte.
5. Start mit 8 Aufgaben; neues Lehrplanthema „Metallorganische Chemie“.
6. Selbst bewertete Punkte stehen in der Auswertung getrennt.

## Bleibt dem Bauenden überlassen

Gestaltung im Detail, Format der Antworten im JSON, Aufteilung in Komponenten, Takt des automatischen Speicherns.
