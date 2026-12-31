// Olympiade-Lehrplan: feste Themenliste in Lernreihenfolge.
// Eine Lektion gehört zu einem Thema, wenn ihr Attribut `topic` die Themen-ID trägt
// (siehe utils/curriculum.js). Die Lernziele fließen in den Import-Prompt ein.

export const CURRICULUM_AREAS = [
  { key: "organik", label: "Organische Chemie" },
  { key: "analytik", label: "Analytik und Spektroskopie" },
  { key: "physikalisch", label: "Physikalische Chemie" },
  { key: "anorganisch", label: "Anorganische Chemie" },
];

// Kapitel des Lernpfads, in der Reihenfolge des Lehrplans. `category` nimmt die
// Lektionen dieses Fachs auf, die zu keinem Thema gehören (siehe utils/path.js).
export const CURRICULUM_CHAPTERS = [
  {
    key: "molekuele",
    title: "Erste Moleküle",
    about: "Einfache Moleküle Atom für Atom zusammenstecken.",
    category: "Organic Chemistry",
    topics: [],
  },
  {
    key: "grundlagen",
    title: "Grundlagen der Organik",
    about: "Bindung, Namen, funktionelle Gruppen und der räumliche Bau.",
    topics: ["o-bindung", "o-nomenklatur", "o-gruppen", "o-isomerie", "o-stereo", "o-effekte"],
  },
  {
    key: "mechanismen",
    title: "Reaktionsmechanismen",
    about: "Substitution, Eliminierung, Addition und Aromaten.",
    topics: ["o-radikal", "o-sn", "o-elim", "o-addition", "o-aromaten"],
  },
  {
    key: "carbonyl",
    title: "Carbonylchemie",
    about: "Aldehyde, Ketone, Carbonsäuren und Enolate.",
    topics: ["o-carbonyl", "o-metallorganisch", "o-saeurederivate", "o-enolat"],
  },
  {
    key: "synthese",
    title: "Synthese und Naturstoffe",
    about: "Redox, Amine, Biomoleküle, Polymere und Retrosynthese.",
    topics: ["o-redox", "o-amine", "o-perizyklisch", "o-biomolekuele", "o-polymere", "o-retro"],
  },
  {
    key: "analytik",
    title: "Analytik und Spektroskopie",
    about: "Titration, IR, NMR und Massenspektrometrie.",
    category: "Analytical",
    topics: ["a-titration", "a-ir", "a-nmr", "a-ms"],
  },
  {
    key: "physikalisch",
    title: "Physikalische Chemie",
    about: "Stoffmenge, Energie, Gleichgewicht, Tempo und Strom.",
    category: "Physical Chemistry",
    topics: ["p-stoechiometrie", "p-thermo", "p-gleichgewicht", "p-saeurebase", "p-kinetik", "p-elektrochemie"],
  },
  {
    key: "anorganisch",
    title: "Anorganische Chemie",
    about: "Atombau, Molekülformen, Hauptgruppen und Komplexe.",
    category: "Inorganic Chemistry",
    topics: ["i-atombau", "i-bindung", "i-hauptgruppen", "i-komplexe"],
  },
];

export const CURRICULUM = [
  {
    id: "o-bindung",
    area: "organik",
    title: "Bindung und Hybridisierung am Kohlenstoff",
    level: 1,
    types: ["molecule_builder", "quiz"],
    goals: [
      "sp³, sp² und sp am Kohlenstoff erkennen.",
      "Bindungswinkel und Molekülgeometrie vorhersagen.",
    ],
  },
  {
    id: "o-nomenklatur",
    area: "organik",
    title: "IUPAC-Nomenklatur",
    level: 1,
    types: ["quiz", "molecule_builder"],
    goals: [
      "Alkane, Alkene, Alkine und einfache funktionelle Verbindungen benennen.",
      "aus einem Namen die Struktur zeichnen.",
    ],
  },
  {
    id: "o-gruppen",
    area: "organik",
    title: "Funktionelle Gruppen",
    level: 1,
    types: ["drag_drop_groups", "molecule_builder"],
    goals: [
      "Alkohole, Aldehyde, Ketone, Carbonsäuren, Ester, Amine und Amide erkennen.",
      "Stoffklassen zuordnen.",
    ],
  },
  {
    id: "o-isomerie",
    area: "organik",
    title: "Konstitutionsisomerie",
    level: 1,
    types: ["molecule_builder", "quiz"],
    goals: [
      "Isomere zu einer Summenformel finden.",
      "Ketten-, Stellungs- und Funktionsisomere unterscheiden.",
    ],
  },
  {
    id: "o-stereo",
    area: "organik",
    title: "Stereochemie: Chiralität, R/S und E/Z",
    level: 2,
    types: ["quiz", "tutorial"],
    goals: [
      "Stereozentren finden und nach CIP benennen.",
      "Enantiomere, Diastereomere und meso-Verbindungen unterscheiden.",
    ],
  },
  {
    id: "o-effekte",
    area: "organik",
    title: "Induktive und mesomere Effekte, Acidität",
    level: 2,
    types: ["quiz", "drag_drop_groups"],
    goals: [
      "Acidität und Basizität organischer Verbindungen über I- und M-Effekte vergleichen.",
      "Resonanzstrukturen zeichnen.",
    ],
  },
  {
    id: "o-radikal",
    area: "organik",
    title: "Radikalische Substitution",
    level: 1,
    types: ["tutorial", "reaction_arrow"],
    goals: [
      "Start, Kette und Abbruch der Halogenierung beschreiben.",
      "Selektivität über Radikalstabilität begründen.",
    ],
  },
  {
    id: "o-sn",
    area: "organik",
    title: "Nukleophile Substitution (SN1, SN2)",
    level: 2,
    types: ["tutorial", "reaction_arrow", "quiz"],
    goals: [
      "SN1 und SN2 nach Substrat, Nukleophil, Abgangsgruppe und Lösungsmittel unterscheiden.",
      "Stereochemie vorhersagen.",
    ],
  },
  {
    id: "o-elim",
    area: "organik",
    title: "Eliminierung (E1, E2)",
    level: 2,
    types: ["tutorial", "quiz"],
    goals: [
      "E1 und E2 unterscheiden.",
      "Zaitsev- und Hofmann-Produkt vorhersagen.",
      "Konkurrenz zur Substitution einschätzen.",
    ],
  },
  {
    id: "o-addition",
    area: "organik",
    title: "Elektrophile Addition an Alkene und Alkine",
    level: 2,
    types: ["reaction_arrow", "quiz"],
    goals: [
      "Markownikow-Regel anwenden.",
      "Carbokation-Umlagerungen und anti-Addition von Brom erklären.",
    ],
  },
  {
    id: "o-aromaten",
    area: "organik",
    title: "Aromatizität und elektrophile aromatische Substitution",
    level: 2,
    types: ["tutorial", "quiz"],
    goals: [
      "Aromatizität mit der Hückel-Regel prüfen.",
      "dirigierende Wirkung von Substituenten vorhersagen.",
    ],
  },
  {
    id: "o-carbonyl",
    area: "organik",
    title: "Nukleophile Addition an Carbonylverbindungen",
    level: 2,
    types: ["tutorial", "reaction_arrow"],
    goals: [
      "Reaktivität von Aldehyden und Ketonen vergleichen.",
      "Halbacetale, Acetale, Imine und Grignard-Produkte bilden.",
    ],
  },
  {
    id: "o-metallorganisch",
    area: "organik",
    title: "Metallorganische Chemie",
    level: 3,
    types: ["reaction_arrow", "quiz"],
    goals: [
      "Polarität der Kohlenstoff-Metall-Bindung und Reaktivität von Grignard- und Organolithiumverbindungen erklären.",
      "Produkte mit Carbonylverbindungen, Kohlenstoffdioxid und Wasser vorhersagen.",
    ],
  },
  {
    id: "o-saeurederivate",
    area: "organik",
    title: "Carbonsäuren und ihre Derivate",
    level: 2,
    types: ["reaction_arrow", "quiz"],
    goals: [
      "Reaktivitätsreihe der Derivate begründen.",
      "Veresterung, Verseifung und Amidbildung formulieren.",
    ],
  },
  {
    id: "o-enolat",
    area: "organik",
    title: "Enole, Enolate, Aldol- und Claisen-Reaktion",
    level: 3,
    types: ["tutorial", "reaction_arrow"],
    goals: [
      "Keto-Enol-Tautomerie erklären.",
      "Aldol- und Claisen-Produkte vorhersagen.",
    ],
  },
  {
    id: "o-redox",
    area: "organik",
    title: "Oxidation und Reduktion in der organischen Chemie",
    level: 2,
    types: ["reaction_arrow", "quiz"],
    goals: [
      "Oxidationszahlen am Kohlenstoff bestimmen.",
      "passende Oxidations- und Reduktionsmittel wählen.",
    ],
  },
  {
    id: "o-amine",
    area: "organik",
    title: "Amine und Stickstoffverbindungen",
    level: 2,
    types: ["quiz", "drag_drop_groups"],
    goals: [
      "Basizität von Aminen vergleichen.",
      "Amine herstellen und umsetzen.",
    ],
  },
  {
    id: "o-perizyklisch",
    area: "organik",
    title: "Diels-Alder-Reaktion",
    level: 3,
    types: ["tutorial", "quiz"],
    goals: [
      "Dien und Dienophil erkennen.",
      "Produkt und Stereochemie der Diels-Alder-Reaktion vorhersagen.",
    ],
  },
  {
    id: "o-biomolekuele",
    area: "organik",
    title: "Biomoleküle: Kohlenhydrate, Aminosäuren, Lipide",
    level: 2,
    types: ["drag_drop_groups", "quiz"],
    goals: [
      "Fischer- und Haworth-Projektion lesen.",
      "Peptidbindung und isoelektrischen Punkt erklären.",
    ],
  },
  {
    id: "o-polymere",
    area: "organik",
    title: "Polymere",
    level: 2,
    types: ["quiz", "drag_drop_groups"],
    goals: [
      "Polymerisation und Polykondensation unterscheiden.",
      "Monomere aus einem Polymer ableiten.",
    ],
  },
  {
    id: "o-retro",
    area: "organik",
    title: "Retrosynthese und Mehrstufensynthese",
    level: 3,
    types: ["retrosynthesis", "tutorial"],
    goals: [
      "Zielmoleküle in Synthesebausteine zerlegen.",
      "eine mehrstufige Synthese planen.",
    ],
  },
  {
    id: "a-titration",
    area: "analytik",
    title: "Säure-Base- und Redoxtitration",
    level: 1,
    types: ["quiz", "tutorial"],
    goals: [
      "Äquivalenzpunkt und Gehalt berechnen.",
      "geeigneten Indikator wählen.",
    ],
  },
  {
    id: "a-ir",
    area: "analytik",
    title: "IR-Spektroskopie",
    level: 2,
    types: ["spectroscopy_match", "quiz"],
    goals: [
      "Charakteristische Banden funktionellen Gruppen zuordnen.",
      "aus einem IR-Spektrum die Stoffklasse ableiten.",
    ],
  },
  {
    id: "a-nmr",
    area: "analytik",
    title: "¹H- und ¹³C-NMR-Spektroskopie",
    level: 3,
    types: ["spectroscopy_match", "quiz"],
    goals: [
      "Chemische Verschiebung, Integral und Kopplung deuten.",
      "aus Spektren eine Struktur ableiten.",
    ],
  },
  {
    id: "a-ms",
    area: "analytik",
    title: "Massenspektrometrie",
    level: 3,
    types: ["spectroscopy_match", "quiz"],
    goals: [
      "Molekülion und Isotopenmuster erkennen.",
      "typische Fragmentierungen deuten.",
    ],
  },
  {
    id: "p-stoechiometrie",
    area: "physikalisch",
    title: "Stöchiometrie und Stoffmenge",
    level: 1,
    types: ["quiz", "tutorial"],
    goals: [
      "Mit Stoffmenge, molarer Masse und Konzentration rechnen.",
      "Ausbeute und limitierenden Reaktanten bestimmen.",
    ],
  },
  {
    id: "p-thermo",
    area: "physikalisch",
    title: "Thermochemie",
    level: 2,
    types: ["quiz", "tutorial"],
    goals: [
      "Reaktionsenthalpien mit dem Satz von Hess berechnen.",
      "Entropie und Gibbs-Energie anwenden.",
    ],
  },
  {
    id: "p-gleichgewicht",
    area: "physikalisch",
    title: "Chemisches Gleichgewicht",
    level: 2,
    types: ["quiz", "tutorial"],
    goals: [
      "Gleichgewichtskonstanten aufstellen und berechnen.",
      "Verschiebungen nach Le Chatelier vorhersagen.",
    ],
  },
  {
    id: "p-saeurebase",
    area: "physikalisch",
    title: "Säuren, Basen und Puffer",
    level: 2,
    types: ["quiz", "tutorial"],
    goals: [
      "pH-Werte starker und schwacher Säuren berechnen.",
      "Puffer mit der Henderson-Hasselbalch-Gleichung auslegen.",
    ],
  },
  {
    id: "p-kinetik",
    area: "physikalisch",
    title: "Reaktionskinetik",
    level: 2,
    types: ["quiz", "tutorial"],
    goals: [
      "Geschwindigkeitsgesetze und Reaktionsordnung bestimmen.",
      "Arrhenius-Gleichung anwenden.",
    ],
  },
  {
    id: "p-elektrochemie",
    area: "physikalisch",
    title: "Elektrochemie",
    level: 2,
    types: ["quiz", "tutorial"],
    goals: [
      "Zellspannungen aus Standardpotentialen berechnen.",
      "die Nernst-Gleichung anwenden.",
    ],
  },
  {
    id: "i-atombau",
    area: "anorganisch",
    title: "Atombau und Periodensystem",
    level: 1,
    types: ["quiz", "drag_drop_groups"],
    goals: [
      "Elektronenkonfigurationen aufstellen.",
      "Trends im Periodensystem erklären.",
    ],
  },
  {
    id: "i-bindung",
    area: "anorganisch",
    title: "Chemische Bindung und VSEPR",
    level: 1,
    types: ["quiz", "tutorial"],
    goals: [
      "Lewis-Formeln zeichnen.",
      "Molekülgeometrien mit dem VSEPR-Modell vorhersagen.",
    ],
  },
  {
    id: "i-hauptgruppen",
    area: "anorganisch",
    title: "Chemie der Hauptgruppenelemente",
    level: 2,
    types: ["quiz", "drag_drop_groups"],
    goals: [
      "Typische Verbindungen und Reaktionen der Hauptgruppen kennen.",
      "Oxidationsstufen zuordnen.",
    ],
  },
  {
    id: "i-komplexe",
    area: "anorganisch",
    title: "Komplexchemie",
    level: 3,
    types: ["quiz", "tutorial"],
    goals: [
      "Komplexe benennen und Koordinationszahlen bestimmen.",
      "Ligandenfeldaufspaltung und Isomerie erklären.",
    ],
  },
];
