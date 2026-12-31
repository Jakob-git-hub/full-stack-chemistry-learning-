// ---------------------------------------------------------------------------
// Die eine Olympiade-Aufgabe des Demo-Modus, samt Lösung. Sie steht nur hier:
// Lösungen der echten Aufgaben gehören nicht ins öffentliche Repo.
// ---------------------------------------------------------------------------
export const DEMO_PROBLEM = {
  id: "demo-essig",
  title: "Wie sauer ist Essig?",
  area: "analytik",
  minutes: 20,
  points: 16,
  topics: ["o-gruppen", "a-titration", "p-stoechiometrie", "p-saeurebase", "o-saeurederivate"],
  content: {
    intro:
      "Haushaltsessig ist eine wässrige Lösung von Essigsäure. Um den Gehalt zu bestimmen, werden 10,0 mL Essig mit Wasser auf 100,0 mL verdünnt. 20,0 mL der verdünnten Lösung werden mit Natronlauge der Konzentration 0,100 mol/L titriert. Bis zum Äquivalenzpunkt werden 16,8 mL verbraucht.\n\nDichte des Essigs: 1,01 g/mL\nMolare Masse von Essigsäure: 60,05 g/mol\npKₛ von Essigsäure: 4,76",
    parts: [
      { id: "a", type: "structure", points: 2, topic: "o-gruppen", prompt: "Baue ein Molekül Essigsäure.", palette: ["carbon", "hydrogen", "oxygen"] },
      { id: "b", type: "equation", points: 2, topic: "a-titration", prompt: "Stelle die Gleichung für die Titration auf." },
      { id: "c", type: "number", points: 3, topic: "p-stoechiometrie", prompt: "Berechne die Konzentration der Essigsäure im unverdünnten Essig.", unit: "mol/L", carry: "Weiter mit: 0,80 mol/L" },
      { id: "d", type: "number", points: 3, topic: "p-stoechiometrie", prompt: "Berechne den Massenanteil der Essigsäure im Essig in Prozent.", unit: "%" },
      {
        id: "e", type: "choice", points: 2, topic: "a-titration", multiple: true,
        prompt: "Welche Indikatoren eignen sich für diese Titration? In Klammern steht der Umschlagsbereich.",
        options: [
          { id: "1", text: "Methylorange (pH 3,1 bis 4,4)" },
          { id: "2", text: "Phenolphthalein (pH 8,2 bis 10,0)" },
          { id: "3", text: "Bromphenolblau (pH 3,0 bis 4,6)" },
          { id: "4", text: "Thymolblau, zweiter Umschlag (pH 8,0 bis 9,6)" },
        ],
      },
      { id: "f", type: "short", points: 1, topic: "o-saeurederivate", prompt: "Essigsäure reagiert mit Ethanol zu einem Ester. Nenne ihn." },
      { id: "g", type: "self", points: 3, topic: "p-saeurebase", prompt: "Begründe, warum der pH-Wert am Äquivalenzpunkt über 7 liegt." },
    ],
  },
  solution: {
    a: { target_smiles: "CC(=O)O", explanation: "Essigsäure besteht aus einer Methylgruppe und einer Carboxygruppe." },
    b: {
      equation: "CH3COOH + NaOH -> CH3COONa + H2O",
      alternatives: ["CH3COOH + OH^- -> CH3COO^- + H2O", "CH3COOH + NaOH -> NaCH3COO + H2O", "CH3COOH + NaOH -> CH3COO^- + Na^+ + H2O"],
      explanation: "Die Säure gibt ein Proton an das Hydroxid-Ion ab. Beide reagieren im Verhältnis 1 : 1.",
    },
    c: {
      value: 0.84, tolerance: 0.02,
      explanation: "Verbrauch: n(NaOH) = 0,100 mol/L · 16,8 mL = 1,68 mmol, also 1,68 mmol Essigsäure in 20,0 mL.\nIn 100,0 mL sind es 5 · 1,68 mmol = 8,40 mmol. Sie stammen aus 10,0 mL Essig.\nc = 8,40 mmol / 10,0 mL = 0,840 mol/L",
    },
    d: {
      value: 4.99, tolerance: 0.02, carried: 4.76,
      explanation: "1 L Essig enthält 0,840 mol · 60,05 g/mol = 50,4 g Essigsäure und wiegt 1010 g.\nw = 50,4 g / 1010 g = 4,99 %",
    },
    e: { correct: ["2", "4"], explanation: "Am Äquivalenzpunkt liegt eine Acetat-Lösung vor, ihr pH-Wert beträgt etwa 8,7. Der Indikator muss in diesem Bereich umschlagen." },
    f: {
      accepted: ["Ethylacetat", "Essigsäureethylester", "Ethylethanoat", "Ethansäureethylester", "Essigester", "CH3COOC2H5", "CH3COOCH2CH3"],
      explanation: "Säure und Alkohol reagieren unter Abspaltung von Wasser zum Ester.",
    },
    g: {
      checklist: [
        { text: "Am Äquivalenzpunkt ist die Essigsäure vollständig zu Acetat umgesetzt.", points: 1 },
        { text: "Acetat ist eine Base und nimmt Protonen vom Wasser auf.", points: 1 },
        { text: "Dabei entstehen Hydroxid-Ionen, deshalb ist die Lösung basisch.", points: 1 },
      ],
      explanation: "CH₃COO⁻ + H₂O ⇌ CH₃COOH + OH⁻\nNatrium-Ionen beeinflussen den pH-Wert nicht.",
    },
  },
};
