# ChemVibe redesign: design log

Started 2026-12-28. Brief from Jakob: redesign the website completely, with a completely new core design theme, keeping the
design laws, design principles, design tips and UX animation skills in mind.

**Second brief, same day (Jakob):** "the design shouldnt be too complicated for using the learning, only the landing page
should be really fancy". This outranks the first one:

- **Learning screens** (path, lesson, builder, quiz, tutorial, result, profile) get subtraction only: calm surface, one
  level of depth, one orange action at a time, nothing to decode.
- **The landing page** gets the show. There wasn't one, newcomers landed on the lesson picker, so it is new. It sits
  above the real path and only newcomers see it: no account, no finished lesson, no draft, no lesson started this session.
- Auth and admin stay plain.

## Working rules

- Work happens in a mirror on local disk (`node_modules` in iCloud Drive is evicted and hangs). Finished screens are
  synced back into `frontend/`.
- No commit, no push: a push to `main` deploys.
- `chemvibe_*` localStorage keys hold learner progress. They keep their names. A stored `warm` theme maps to light.
- The brief overrides the old "pastels, glass, Inter" rule in `tech-stack.md`, `.github/copilot-instructions.md` and
  `SESSION_CONTEXT.md`. Those sections get rewritten at the end.
- Ruled out because this repo has already done it: cream lab journal with a serif, dark orbs and glass, pastel cards.

## Jobs, most used first (assumed from the product's core loop, there are no usage numbers)

1. Start the next lesson.
2. Build the molecule.
3. Read the theory.
4. See what the lesson brought and go on.
5. Check progress (streak, XP, lives, history, achievements).
6. Sign in to keep progress. Change settings.
7. Admin: generate, review and publish lessons.

## Test contract that stays

- Builder: the canvas is the first `<svg>`, atoms are the only `g[transform]`, bonds are the only `<line>` (one per
  stroke), `transform` updates at once and snaps to the 40 grid, `onComplete(30)` fires within 300 ms.
- App: `Lektion starten: <title>` opens a lesson, category headings, `Menü öffnen`, theme toggle labels, tracking calls.
- AuthForm, AdminLogin, AdminDashboard, LessonActivity, contexts and services.

Assertions that pin the old look get rewritten so they protect the same behaviour. Every one is listed below.

## Bugs found in the current build that the redesign has to fix

| # | Bug | Where |
| --- | --- | --- |
| 1 | The sixth atom lands at x = 760 on a 700 wide canvas, invisible | `MoleculeBuilder.addAtom` |
| 2 | On a phone atoms are about 4 px in radius and the delete dot about 2 px | `MoleculeBuilder` |
| 3 | The validator works out why a molecule is wrong and never shows it | `MoleculeBuilder.validateMolecule` |
| 4 | Theory progress never advances (`onScroll` on a div that doesn't scroll) | `LessonInProgress` |
| 5 | "Wusstest du schon?" leaves a stray "? " in front of the fact | `renderTheoryContent` |
| 6 | A second sticky header in lesson, result and profile, and the header remounts on every view change | `App`, views |
| 7 | An empty progress bar reads as full (grey track darker than the page) | `ProgressBar` |
| 8 | `chemvibe-slide`, `chemvibe-page`, `chemvibe-serif` have no CSS, so cards have no surface | everywhere |
| 9 | Signed-out visitors in production have `profile === null`: history, achievements and settings render blank | `Profile` |
| 10 | Difficulty and category show as raw English keys (`easy`, `Organic Chemistry`) | everywhere |
| 11 | Several icons are broken paths (flame, heart, bolt, user) | `Profile`, `App`, `StatCard` |
| 12 | The colour picker in settings fights the header's light/dark toggle, and its Tailwind classes are never generated | `Profile` |

## Directions

Three rough prototypes with the same content, home and builder, at 1440 and 390: `directions/index.html`.

| Direction | Axis | Wins when | Costs |
| --- | --- | --- | --- |
| **Baukasten** | Material | The app is about building. Open bonding sites show as holes, every lesson has its own shape, state comes from the material. | Most drawing work: spheres, cut-outs and a 3D geometry engine |
| Skelettformel | Layout and type | One loud poster. Best bond-order control. | Methane, lesson one, has no skeletal formula. Every lesson is the same dot. Labels collide past about 10 lessons |
| Elektronendichte | Atmosphere | A picture to look at. Bonding visibly merges two atoms. | Can't show how many bonds are missing. Lines compete with text. Reads as a hiking map |

**Picked: Baukasten.** It improves the builder most (the core task), holds up with 40 lessons because each one is a new
shape, and can't be reskinned for another subject. The obvious choice would have been a Duolingo path of round buttons.

### The idea in one paragraph

A molecular model kit lies in a case with two-layer foam, the kind workshops use so a missing tool shows up in a bright
colour. The app is that case. A finished lesson is a model lying in its cut-out. The next one is a cut-out that goes
through to the bright core. Later ones are only pressed into the surface. Everything else follows from the same rule:
the interface is cut into the foam, and only atoms are solid.

## System

Everything lives as tokens in `frontend/src/index.css`, whose header explains the two volumes.

| Volume | Where | Character |
| --- | --- | --- |
| Default | All learning screens, sign-in, admin | Flat light foam. Only atoms, models and their slots have depth. |
| `.show` | Landing page and its header | Deeper mint, grain, cut letters, the orange core glowing underneath |

| Token | Meaning |
| --- | --- |
| `core` | Orange. The next step, on one button per view. |
| `ok` | Dark green (light green in dark mode). Progress bars, switches that are on, correct answers. |
| `foam`, `foam-in`, `foam-deep` | Surface, sunken areas, open slots |
| `paper` | Reading text, menus, dialogs |
| `--press` 120 ms, `--pop-in` 180, `--panel-in` 240, `--move` 280, `--travel` 380 | Durations. Exits are shorter. |

In dark mode the orange has 79% of its light chroma at the same hue. The typeface is ChemVibe Sans, self-hosted.

### Broken on purpose

- Cut edges on the landing page and the model slots are hard and opaque. They stand for cut foam, a soft shadow would not.
- Neutrals are tinted green, not blue, to match the foam.
- The orange fill has less than 3:1 against the foam. The button carries a dark text label that passes.
- In the reveal after a lesson the model turns for 1240 ms, longer than a single move should. It is the payoff.
- The loose atom on the landing page hops until it is touched.

## Moving moments

The storyboards with times sit at the top of `result/show.js`, `landing/Landing.jsx` and `landing/Story.jsx`.

1. **Landing.** The full stop of the headline is a hydrogen atom. Tapping it completes the methane model, orange floods
   the letters, the model lifts, turns, drops into its slot, and the orange drains back.
2. **"So läuft eine Lektion".** One slot, three steps while scrolling: a page, the drawing, the 3D model.
3. **After a lesson.** The learner's own flat drawing unfolds into the model.

With reduced motion all three only change colour or cross-fade.

## Critique

One round by a fresh critic. The scores are from **before** the fixes; nobody scored it again.

| Area | Score |
| --- | --- |
| Landing page, weighted | 7.8 (design 8.0, usability 7.5, creativity 8.5, content 6.5) |
| Learning screens, "plain enough for a beginner" | 6.5 |

| Finding | Fix |
| --- | --- |
| "Zusammen / stecken" broke without a hyphen | The hyphen is a metal bond stick |
| Tapped atoms lay loose on the board | They attach at once. Methane takes four taps. |
| Guidance stopped after the first step | One line always says what comes next |
| Three generic cards explained a lesson | One scene that builds a molecule |
| Orange meant too many things | Progress and switches are green |
| Giant level number, difficulty labels, stick counts | Removed |

Found afterwards while checking small windows, and fixed: no room for atoms at 320 × 568, 360 × 640 and on phones held
sideways; page cut off at 320 px; tiny headline on phones held sideways; the bond hint got stuck while a bond was
selected; the first frame of a flying atom had invalid coordinates. On low windows "Überprüfen" now stays pinned to the
bottom edge, the molecule scales so three atoms always fit on top of each other, and a phone held sideways gets the tray
beside the board.

Kept despite the critique: "Überprüfen" can be pressed before the molecule is finished, and registering asks for the
password twice. Existing tests pin both.

## Behaviour that changed

- **Repeating a lesson** replaces its history entry and gives no extra XP.
- **Grades** are gone from result and history. The app always reports 100 points, so they said nothing.
- **Result:** confetti, estimated time and the summary are gone. Copying shows a message on the page, not an alert.
- **Settings:** notifications, language and accent colour are gone because nothing read them. Stored values stay.
- **Hearts** refill everywhere in the app. An expired streak shows 0.
- **Drafts:** leaving a lesson keeps the molecule and the time.
- **Admin:** deleting asks in a dialog. Lessons move within their category. The link to the admin area is on the sign-in page.
- **Methanol lesson:** the task said to add a hydroxy group to methane, which is wrong chemistry. It now reads "ein
  Kohlenstoff mit drei Wasserstoffen und einer OH-Gruppe".
- `@studio-freight/lenis` is uninstalled.

## Changed test assertions

**App.** The Preloader mock is gone. New: the landing page shows only for newcomers and starts methane; the loose atom plugs in.

**Lesson**

| Before | After |
| --- | --- |
| "Organic Chemistry" | "Organische Chemie" |
| "Nächste ▶" (2×) | "Losbauen" |
| "Theorie 0%", "Aktivität 0%" | A progress bar above 0 that never shrinks |
| "3 / 3" | "3 von 3 Herzen" |
| "⏸ Pause" | "Pause" |

**Result**

| Before | After |
| --- | --- |
| "100", two "2", `.chemvibe-slide` | Rows "Herzen: 2 von 3" and "Streak: Drei Tage …", progress bar "Fortschritt in Level 2" |
| `window.alert` was called | The page says "Ergebnis in die Zwischenablage kopiert!" |
| #124: CSS class of the grade | No grade is shown while every lesson reports 100 points |
| #121: badge appears after a delay | Badge appears at once |

**Profile**

| Before | After |
| --- | --- |
| "Level 2", "150", "3", `.chemvibe-slide` | Heading "Level 2", "150 XP gesammelt", "5 Tage", "3 von 3" |
| "50% zum nächsten Level" | Progress bar at 50 |
| "30 / 50 XP heute" | "30 von 50 XP" and a progress bar at 60 |
| "1 abgeschlossene Lektionen" | Dropped, the number is no longer shown |
| "Jetzt prüfen" | Tests for the automatic refill |
| Title "Zurück zum Lernpfad" | Button "Weiterlernen" |
| `./Badges` mock | Removed |

Builder, sign-in and admin keep every original assertion. New test files cover board, checking, hearts, history,
admin order and builder gestures.

## Checks

| Check | Result |
| --- | --- |
| Tests | 182 pass (108 + 74) |
| ESLint | 1 warning, in `services/appwrite.test.js`, there before |
| Production build | Passes with the project's own config |
| Guest → methane → register → signed in, wrong password, returning visitor, admin | Work against a mocked Appwrite and backend |
| First lesson by keyboard alone | Works. After bonding, focus returns to the atom in the tray. |
| Overflow and console errors, main screens, eight sizes from 320 to 1920 px, both themes | Clean |
| "Überprüfen" visible without scrolling, eight sizes down to 320 × 568 and 844 × 390 | Yes. On the lowest windows "Verbinden" needs a short scroll. |

Not run: a real phone, a screen reader, Safari and Firefox, the live Appwrite and backend.

## Open

- `public/social.png` is linked with a relative path. Most services need the full address, and the domain isn't in the repo.
- Retrosynthesis lessons generated before `steps` was part of the format have no solution. They still show a notice.
- There is no "Passwort vergessen". The reset link would lead to a view that doesn't exist.
- A lesson finished as a guest doesn't move into a new account.
- `StatCard`, `XPBar` (with test), `Preloader`, `BaseView` and `UserMenu` are no longer used.
