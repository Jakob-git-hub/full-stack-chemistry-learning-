# ChemVibe Launch-Film (25,5 s, 1920×1080, 60 fps, 120 BPM)

## Richtung
- **Charakter:** greifbar, warm, schnell.
- **Welt:** helles Labor-Tagebuch (Cremepapier, weiße Karten), eine Vollfläche in Indigo.
- **Idee:** Ein Molekül entsteht wie ein Bauwerk, Atom für Atom, auf den Schlag.
- **Signatur:** der bernsteinfarbene Auswahlring der App. Er geht am ersten Schlag am C-Atom an und endet um das Logo.

## Einstellungen
| Takt | Bild | Worte |
|---|---|---|
| 1.1 | Makro auf das C-Atom, Ring geht an | |
| 1.2 | Titel über dem weichen Baukasten, Flug hindurch | ChemVibe / Organische Chemie zum Anfassen. |
| 2.2 | H-Atome werden gezogen und rasten auf 2.3, 2.4, 3.1, 3.2 ein | Baue Moleküle selbst. |
| 4.1 | Gegenschuss, vier Bindungen ziehen sich | |
| 5.1 | Klick auf „Überprüfen" (5.3), „Richtig! 30 XP verdient." auf 6.1 | |
| 6.3 | XP zählt hoch, Streak 6→7, Levelaufstieg | XP, Streak, Level. |
| 8.1 | Quiz: falsche Antwort kostet ein Leben, dann richtig | |
| 9.1 | Lernpfad, drei Haken landen | |
| 10.1 | Vollfläche Indigo | Lernen wie ein Spiel. |
| 11.1 | Logo mit Ring, Name, Zeile; Ausklang ab 13.1 | ChemVibe / Organische Chemie, Molekül für Molekül. |

## Platzhalter (vor dem Veröffentlichen prüfen)
- Streak 6→7, Level 2 (XP 30 pro Lektion stammt aus der App).
- Quizfrage „Welche funktionelle Gruppe hat Methanol?": die App kann Quiz-Aufgaben, diese Frage ist aber nicht Teil der Basis-Lektionen.
- Die Oberfläche ist nachgebaut und für die Kamera verdichtet (z. B. Icons sauber gezeichnet).
- Keine Web-Adresse im Abspann, weil keine bekannt ist.

## Musik
`tools/music.py` erzeugt `public/song.wav` selbst (synthetisiert, keine Fremdrechte).

## Neu rendern (in `motion/`)
```bash
npm ci
uv run --no-project --with numpy python tools/music.py
npx remotion render src/index.ts ChemVibe out/chemvibe-launch.mp4
```
