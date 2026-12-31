// ---------------------------------------------------------------------------
// Formelsammlung für die Probeklausur, selbst zusammengestellt nach den Themen
// der 2. Runde. Schreibweise (siehe components/olympiad/Formulas.jsx):
//   _{…} tiefgestellt   ^{…} hochgestellt   [[Zähler|Nenner]] Bruch
// ---------------------------------------------------------------------------
export const FORMULAS = [
  {
    title: "Konstanten",
    rows: [
      ["Avogadro-Konstante", "N_{A} = 6,022 · 10^{23} mol^{−1}"],
      ["Gaskonstante", "R = 8,314 J/(mol · K)"],
      ["Faraday-Konstante", "F = 96 485 C/mol"],
      ["Planck-Konstante", "h = 6,626 · 10^{−34} J · s"],
      ["Lichtgeschwindigkeit", "c = 2,998 · 10^{8} m/s"],
      ["Boltzmann-Konstante", "k_{B} = 1,381 · 10^{−23} J/K"],
      ["Elementarladung", "e = 1,602 · 10^{−19} C"],
      ["Ionenprodukt des Wassers, 25 °C", "K_{W} = 1,0 · 10^{−14}"],
      ["Umrechnungen", "0 °C = 273,15 K\n1 bar = 10^{5} Pa = 100 kPa\n1 atm = 101 325 Pa\n1 eV = 1,602 · 10^{−19} J"],
    ],
  },
  {
    title: "Stoffmenge und Gase",
    rows: [
      ["Stoffmenge", "n = [[m|M]] = [[N|N_{A}]]"],
      ["Konzentration", "c = [[n|V]]"],
      ["Verdünnen", "c_{1} · V_{1} = c_{2} · V_{2}"],
      ["Massenanteil, Stoffmengenanteil", "w_{i} = [[m_{i}|m_{ges}]]   x_{i} = [[n_{i}|n_{ges}]]"],
      ["Dichte", "ϱ = [[m|V]]"],
      ["Ideales Gas", "p · V = n · R · T"],
      ["Partialdruck", "p_{i} = x_{i} · p_{ges}"],
    ],
  },
  {
    title: "Energie",
    rows: [
      ["Wärme", "q = m · c_{p} · ΔT"],
      ["Reaktionsenthalpie", "Δ_{R}H° = Σ ν · Δ_{f}H°(Produkte) − Σ ν · Δ_{f}H°(Edukte)"],
      ["Freie Enthalpie", "ΔG = ΔH − T · ΔS"],
      ["Freie Enthalpie und Gleichgewicht", "ΔG° = −R · T · ln K\nΔG = ΔG° + R · T · ln Q"],
    ],
  },
  {
    title: "Gleichgewicht",
    rows: [
      ["Massenwirkungsgesetz für a A + b B ⇌ c C + d D", "K_{c} = [[[C]^{c} · [D]^{d}|[A]^{a} · [B]^{b}]]"],
      ["Druck und Konzentration", "K_{p} = K_{c} · (R · T)^{Δν}", "Δν: Änderung der Teilchenzahl in der Gasphase"],
      ["Temperatur", "ln [[K_{2}|K_{1}]] = −[[Δ_{R}H°|R]] · ([[1|T_{2}]] − [[1|T_{1}]])"],
      ["Löslichkeitsprodukt für A_{m}B_{n}", "K_{L} = [A^{n+}]^{m} · [B^{m−}]^{n}"],
    ],
  },
  {
    title: "Säuren und Basen",
    rows: [
      ["pH-Wert", "pH = −lg [H_{3}O^{+}]   pH + pOH = 14"],
      ["Säurekonstante", "K_{S} = [[[H_{3}O^{+}] · [A^{−}]|[HA]]]   pK_{S} + pK_{B} = 14"],
      ["Schwache Säure, Näherung", "pH ≈ [[1|2]] · (pK_{S} − lg c_{0})"],
      ["Puffer", "pH = pK_{S} + lg [[[A^{−}]|[HA]]]"],
    ],
    note: "Konzentrationen in mol/L, Werte für 25 °C",
  },
  {
    title: "Geschwindigkeit",
    rows: [
      ["0. Ordnung", "[A] = [A]_{0} − k · t   t_{½} = [[[A]_{0}|2 · k]]"],
      ["1. Ordnung", "ln [A] = ln [A]_{0} − k · t   t_{½} = [[ln 2|k]]"],
      ["2. Ordnung", "[[1|[A]]] = [[1|[A]_{0}]] + k · t   t_{½} = [[1|k · [A]_{0}]]", "für v = k · [A]^{2}"],
      ["Arrhenius", "k = A · e^{−E_{A}/(R · T)}\nln [[k_{2}|k_{1}]] = −[[E_{A}|R]] · ([[1|T_{2}]] − [[1|T_{1}]])"],
    ],
  },
  {
    title: "Elektrochemie",
    rows: [
      ["Zellspannung", "ΔE = E(Kathode) − E(Anode)"],
      ["Nernst", "E = E° + [[R · T|z · F]] · ln [[[Ox]|[Red]]]"],
      ["Nernst bei 25 °C", "E = E° + [[0,059 V|z]] · lg [[[Ox]|[Red]]]"],
      ["Freie Enthalpie", "ΔG = −z · F · ΔE"],
      ["Elektrolyse", "I · t = n · z · F"],
    ],
  },
  {
    title: "Licht und Struktur",
    rows: [
      ["Photonenenergie", "E = h · ν = [[h · c|λ]]"],
      ["Wellenzahl", "ν̃ = [[1|λ]]"],
      ["Lambert-Beer", "A = lg [[I_{0}|I]] = ε · c · d"],
      ["Bragg", "n · λ = 2 · d · sin θ"],
      ["Doppelbindungsäquivalente", "DBE = [[2 · C + 2 + N − H − X|2]]", "Zahl der Atome, X: Halogene"],
      ["Dichte eines Kristalls", "ϱ = [[Z · M|N_{A} · V_{Zelle}]]", "Z: Formeleinheiten je Elementarzelle"],
      ["Magnetisches Moment", "μ = √(n · (n + 2)) μ_{B}", "n: ungepaarte Elektronen, nur Spin"],
      ["Ligandenfeld", "oktaedrisch: t_{2g} −0,4 Δ_{O}, e_{g} +0,6 Δ_{O}\ntetraedrisch: e −0,6 Δ_{T}, t_{2} +0,4 Δ_{T}\nΔ_{T} ≈ [[4|9]] Δ_{O}"],
    ],
  },
];
