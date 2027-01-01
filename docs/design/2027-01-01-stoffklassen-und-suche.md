# Stoffklassen und Suche im Lernpfad

Stand: 2027-01-01 · Zu: `docs/superpowers/specs/2027-01-01-stoffklassen-design.md`, `…-lernpfad-suche-design.md`
Neue CSS-Klassen: keine. Neue Farben, Schriften, Abstände: keine. Orange nur beim einen „Weiter“-Knopf je Ansicht.

## A) Stoffklassen (Nachschlagen, Reiter 2 von 3)

### Reiter und Breite
- `Tabs` in `Reference.jsx`: `TABS` bekommt `{ id: "substances", label: "Stoffklassen" }` zwischen Periodensystem und Baukasten.
- Bei 320 px passen drei Reiter nicht nebeneinander (rund 309 px bei 280 px Breite). Deshalb die `Tabs` in einen Wrapper:
  `<div className="max-sm:-mx-5 max-sm:-my-1.5 max-sm:overflow-x-auto max-sm:px-5 max-sm:py-1.5">`. Unter 640 px schiebt sich die Reihe seitlich, ab 360 px passt sie.

### Zustände
| Zustand | Was man sieht |
|---|---|
| Keine Klasse gewählt (Start) | Satz, darunter die 14 Chips ohne Auswahl. Kein Detail. |
| Klasse gewählt | Chip mit `aria-pressed`, Detail darunter. |
| Zeichnung liegt schon auf der Fläche | Beim Klick auf „Im Baukasten öffnen“ erscheint der Dialog. |

### Komponentenbaum (Reference → Tab `substances`)
```
StoffklassenPanel (neue Datei components/reference/SubstanceClasses.jsx, Export default)
├── p.text-lead.text-mute                       Startsatz (nur ohne Auswahl)
├── div.flex.flex-wrap.gap-1                    role="group" aria-label="Stoffklasse wählen"
│   └── button.chip × 14                        aria-pressed; Name als Text
├── p.sr-only role="status"                     „Ester gewählt.“
├── section.grid (ab md: zwei Spalten)          aria-labelledby="substance-title"  (nur mit Auswahl)
│   ├── Kopf: h2.title#substance-title          Name
│   ├── Links: dl.grid.gap-5
│   │   ├── div > dt.text-caption.text-mute + dd.font-[650]          „Funktionelle Gruppe“ → pattern, darunter group
│   │   ├── div > dt + dd                                           „Benennung“ → naming
│   │   ├── div > dt + dd                                           „Eigenschaften“ → traits
│   │   └── div > dt + ul.list-disc.pl-5.grid.gap-1.5               „Typische Reaktionen“ → reactions[]
│   └── Rechts: figure
│       ├── CutOut challenge={{ target_smiles: example.smiles }} state="done"
│       │   width={300} height={190} maxScale={0.62} depth={6} className="w-full"
│       └── p.text-caption.text-mute            „Beispiel: {example.name}“
└── button.btn.btn-core                         „Im Baukasten öffnen“ (Icon arrow-right), am Ende
    └── Dialog (kit/Dialog.jsx) labelledBy="replace-title", nur wenn Zeichnung liegt
        ├── h2.title#replace-title               „Zeichnung ersetzen?“
        ├── p.mt-2.text-lead.text-mute           „Die Zeichnung ist dann weg. Das lässt sich nicht zurückholen.“
        └── div.mt-8.grid.gap-2.sm:grid-cols-2
            ├── button.btn-quiet.sm:order-first data-autofocus   „Abbrechen“
            └── button.btn.btn-danger            „Zeichnung ersetzen“
```
Zuordnung der Daten: `pattern` und `group` stehen zusammen in der ersten Zeile. Heißen die Felder anders, gilt die Reihenfolge der Zeilen.
`state="done"` zeigt das fertige Teil, nicht den orangen Kern (`next`). Das Modell ist Stoff, kein Ziel.

### Verhalten
- Die Auswahl liegt im Zustand `lookup` in `App.jsx` (neuer Schlüssel `substance`, Start `null`), damit sie den Seitenwechsel übersteht.
- „Im Baukasten öffnen“: ohne Zeichnung sofort `onChange({ tab: "builder", draft: <Molekül> })`. Das Molekül hat dieselbe Form, die `MoleculeBuilder` selbst schreibt (Atome mit Position, Bindungen); der Aufbau steht im Baukasten-Code.
- Mit Zeichnung (`draft.atoms.length > 0`) zuerst der Dialog. Bestätigt: ersetzen. Abbrechen: nichts ändert sich.
- Nach dem Schließen des Dialogs holt `Dialog` den Fokus auf den Öffnen-Knopf zurück.

### Fokus und Bildschirmleser
- Reihenfolge: Reiter → Chips (Tab je Chip, Pfeiltasten nicht nötig) → Detail → „Im Baukasten öffnen“.
- Auswahl ändert nicht den Fokus. Die Status-Zeile sagt „Ester gewählt.“ an.
- Dialog: Fokus auf „Abbrechen“ (`data-autofocus`), Esc schließt, Fokus zurück.

### Größen
- Chips: 44 px hoch (`.chip`), 14 Stück brechen bei 320 px auf etwa fünf Zeilen um. Akzeptiert: Ein Dropdown hätte die Klassen versteckt.
- Unter 768 px: eine Spalte, Reihenfolge wie oben. Ab 768 px: Links Angaben, rechts das Modell (`minmax(0,1fr) minmax(0,21rem)`, Lücke `gap-x-10`).
- Dunkel: nur Tokens aus `index.css`; keine eigene Farbe.

## B) Suche im Lernpfad (nur langer Pfad, mehr als 12 Lektionen)

### Platz
Im Block „`mb-8`“ in `LearningPath.jsx`: erst der Fortschritt (Zahl und `Groove`), dann das Suchfeld, dann die Kapitel. Das Suchfeld gehört zur Übersicht, nicht zu den Kapiteln.

### Zustände
| Zustand | Was man sieht |
|---|---|
| Leer | Kapitel wie bisher, Kapitelköpfe klappen. |
| Tippen, Treffer | Treffer ersetzen die Kapitel: `ul` mit `GRID`, `LessonSlot` je Treffer. |
| Kein Treffer | Ein Satz an der Stelle der Treffer, der Suchknopf darunter. |

### Komponentenbaum
```
Suchblock (im mb-8-Block, nur wenn foldable)
├── div.element-search (position: relative)      ref, um das Feld zu finden
│   ├── Field (kit/Fields.jsx)                   label="Lektion suchen", type="search",
│   │                                            placeholder="z. B. SN2 oder Ester",
│   │                                            hint="Titel, Formel, Thema, Lernziel oder Kapitel"
│   └── p.element-count.figures (aria-hidden)    „3 Treffer“ / „1 Treffer“ / „Kein Treffer“
├── div.flex.justify-end
│   └── button.btn-quiet                         „Suche leeren“ (Icon close), disabled wenn leer
├── p.sr-only role="status"                      Ansage, siehe unten
└── Ergebnis:
    ├── ul.GRID × LessonSlot (state done/next/later, note = Kapitel · Stand)   bei Treffern
    └── p.text-lead.text-mute                   bei keinem Treffer (die Ansage kommt aus dem sr-only-Status)
```
Hinweis: `Field` gibt keine Ref weiter. Den Eingang holt der Code über `ref` am Wrapper (`querySelector("input")`).
`findLessons(query, lessons)` aus `utils/lessonSearch.js` bekommt die Lektionen selbst; das Kapitel leitet es über `buildChapters` ab. Die Einträge `{ lesson, chapter }` sind deshalb nicht nötig.

### Copy (sichtbar und Ansage)
- Label: „Lektion suchen“. Platzhalter: „z. B. SN2 oder Ester“. Hinweis: „Titel, Formel, Thema, Lernziel oder Kapitel“.
- Zähler (Zeile des Feldnamens): „1 Treffer“ / „{n} Treffer“ (ab 2) / „Kein Treffer“.
- Ansage: „1 Treffer für „SN2“.“ / „{n} Treffer für „{q}“.“ / „Keine Lektion passt zu „{q}“.“
- Kein Treffer, sichtbar: „Zu „{q}“ gibt es keine Lektion. Such nach einem Namen, einer Formel oder einem Thema.“
- Knopf: „Suche leeren“. Nichts anderes ist orange; das Orange des Pfads („Weiterlernen“) bleibt oben.
- Null-Eingabe: kein Zähler, keine Ansage, Treffer sind die Kapitel.

### Verhalten
- Suche läuft lokal über die geladenen Lektionen; nichts wird gespeichert oder gesendet.
- „Suche leeren“ ist bei leerem Feld `disabled` (kein Sprung im Layout, keine Fokusfalle). Beim Leeren Fokus zurück ins Feld.
- Esc im Feld leert die Suche und lässt den Fokus im Feld.
- Kapitelköpfe sind während der Suche nicht da; beim Leeren kommen die Kapitel wieder, mit dem Stand, den sie vorher hatten.
- Der Suchtext überlebt kein Neuladen (Zustand nur in der Seite).

### Fokus
- Nicht automatisch ins Feld. Auf dem Telefon würde sonst die Tastatur aufspringen.
- Reihenfolge: Feld → „Suche leeren“ → Treffer (Kacheln) → Kapitel.
- Treffer sind `LessonSlot`-Knöpfe mit dem Namen „Lektion starten: …“; Enter startet wie im Pfad.

### Bildschirmleser
- Der Zähler ist `aria-hidden`; die Ansage kommt nur über den sr-only-Status (ein Status, kein Doppel).
- Die Ansage ändert sich bei jeder Eingabe. Das ist gewollt und kurz.

### Größen
- Feld: 48 px hoch (`.field`). Knopf: `btn-quiet`, 44 px.
- 320 px: Treffer in zwei Spalten wie im Pfad (`GRID`); Zähler neben dem Feldnamen passt in eine Zeile.
- Ab 768 px: drei Spalten; ab 1024 px vier, wenn das Kapitel breit ist (wie im Pfad).
- Dunkel: Tokens; die Suche erbt `paper` aus `.field`.

## Prüfung
- Geprüft mit Grep in `frontend/src`: `.chip`, `.tabs`, `.tab`, `.element-search`, `.element-count`, `.btn-core`, `.btn-foam`, `.btn-quiet`, `.btn-danger`, `.label`, `.title`, `.groove`, `.slot` (index.css 443–470), `Icon` mit `arrow-right`, `arrow-left`, `close`, `check`; `Dialog`, `Field`, `CutOut` (`kit/`), `LessonSlot`.
- Nicht genutzt: `.chips` (scrollt auf dem Telefon, 14 Klassen wären versteckt), `.element-facts` (Werte sind zu lang für seine Zeile).
- Übersetzung (`utils/domGuard.js`): Zähler, Ansage und Satz ohne Treffer ändern sich an Ort und Stelle, also bekommen sie `key={query}` (ebenso der Detailbereich mit `key={substance.id}`).
