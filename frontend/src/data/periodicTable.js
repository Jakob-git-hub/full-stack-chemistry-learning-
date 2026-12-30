// ---------------------------------------------------------------------------
// Periodensystem: alle 118 Elemente, nach Ordnungszahl geordnet.
//
//   Atommasse   gekürzte Standard-Atomgewichte der IUPAC (ciaaw.org, Stand 2024).
//               In Klammern: Massenzahl des langlebigsten Isotops. Ab Element 103
//               gibt es keinen gefestigten Wert, dort bleibt das Feld leer.
//   EN          Elektronegativität nach Pauling (Werte nach Allred). Leer heißt:
//               kein gemessener Wert, nur Schätzungen.
//   Konfiguration  ab Element 104 berechnet, nicht gemessen.
//   Oxidationsstufen  nur die häufigen.
// ---------------------------------------------------------------------------

export const CLASSES = {
  nonmetal: "Nichtmetall",
  noble: "Edelgas",
  halogen: "Halogen",
  metalloid: "Halbmetall",
  alkali: "Alkalimetall",
  alkaline: "Erdalkalimetall",
  metal: "Metall",
  transition: "Nebengruppenmetall",
  lanthanoid: "Lanthanoid",
  actinoid: "Actinoid",
  unknown: "Noch nicht gesichert",
};

// Symbol | Name | Atommasse | Klasse | EN | Konfiguration | Oxidationsstufen
const ROWS = `
H|Wasserstoff|1.008|nonmetal|2.20|1s1|-1 1
He|Helium|4.0026|noble||1s2|
Li|Lithium|6.94|alkali|0.98|[He] 2s1|1
Be|Beryllium|9.0122|alkaline|1.57|[He] 2s2|2
B|Bor|10.81|metalloid|2.04|[He] 2s2 2p1|3
C|Kohlenstoff|12.011|nonmetal|2.55|[He] 2s2 2p2|-4 2 4
N|Stickstoff|14.007|nonmetal|3.04|[He] 2s2 2p3|-3 3 5
O|Sauerstoff|15.999|nonmetal|3.44|[He] 2s2 2p4|-2
F|Fluor|18.998|halogen|3.98|[He] 2s2 2p5|-1
Ne|Neon|20.180|noble||[He] 2s2 2p6|
Na|Natrium|22.990|alkali|0.93|[Ne] 3s1|1
Mg|Magnesium|24.305|alkaline|1.31|[Ne] 3s2|2
Al|Aluminium|26.982|metal|1.61|[Ne] 3s2 3p1|3
Si|Silicium|28.085|metalloid|1.90|[Ne] 3s2 3p2|-4 4
P|Phosphor|30.974|nonmetal|2.19|[Ne] 3s2 3p3|-3 3 5
S|Schwefel|32.06|nonmetal|2.58|[Ne] 3s2 3p4|-2 2 4 6
Cl|Chlor|35.45|halogen|3.16|[Ne] 3s2 3p5|-1 1 3 5 7
Ar|Argon|39.95|noble||[Ne] 3s2 3p6|
K|Kalium|39.098|alkali|0.82|[Ar] 4s1|1
Ca|Calcium|40.078|alkaline|1.00|[Ar] 4s2|2
Sc|Scandium|44.956|transition|1.36|[Ar] 3d1 4s2|3
Ti|Titan|47.867|transition|1.54|[Ar] 3d2 4s2|4
V|Vanadium|50.942|transition|1.63|[Ar] 3d3 4s2|5
Cr|Chrom|51.996|transition|1.66|[Ar] 3d5 4s1|3 6
Mn|Mangan|54.938|transition|1.55|[Ar] 3d5 4s2|2 4 7
Fe|Eisen|55.845|transition|1.83|[Ar] 3d6 4s2|2 3
Co|Cobalt|58.933|transition|1.88|[Ar] 3d7 4s2|2 3
Ni|Nickel|58.693|transition|1.91|[Ar] 3d8 4s2|2
Cu|Kupfer|63.546|transition|1.90|[Ar] 3d10 4s1|1 2
Zn|Zink|65.38|transition|1.65|[Ar] 3d10 4s2|2
Ga|Gallium|69.723|metal|1.81|[Ar] 3d10 4s2 4p1|3
Ge|Germanium|72.630|metalloid|2.01|[Ar] 3d10 4s2 4p2|2 4
As|Arsen|74.922|metalloid|2.18|[Ar] 3d10 4s2 4p3|-3 3 5
Se|Selen|78.971|nonmetal|2.55|[Ar] 3d10 4s2 4p4|-2 2 4 6
Br|Brom|79.904|halogen|2.96|[Ar] 3d10 4s2 4p5|-1 1 3 5
Kr|Krypton|83.798|noble|3.00|[Ar] 3d10 4s2 4p6|
Rb|Rubidium|85.468|alkali|0.82|[Kr] 5s1|1
Sr|Strontium|87.62|alkaline|0.95|[Kr] 5s2|2
Y|Yttrium|88.906|transition|1.22|[Kr] 4d1 5s2|3
Zr|Zirconium|91.222|transition|1.33|[Kr] 4d2 5s2|4
Nb|Niob|92.906|transition|1.60|[Kr] 4d4 5s1|5
Mo|Molybdän|95.95|transition|2.16|[Kr] 4d5 5s1|4 6
Tc|Technetium|[97]|transition|1.90|[Kr] 4d5 5s2|4 7
Ru|Ruthenium|101.07|transition|2.20|[Kr] 4d7 5s1|3 4
Rh|Rhodium|102.91|transition|2.28|[Kr] 4d8 5s1|3
Pd|Palladium|106.42|transition|2.20|[Kr] 4d10|2 4
Ag|Silber|107.87|transition|1.93|[Kr] 4d10 5s1|1
Cd|Cadmium|112.41|transition|1.69|[Kr] 4d10 5s2|2
In|Indium|114.82|metal|1.78|[Kr] 4d10 5s2 5p1|3
Sn|Zinn|118.71|metal|1.96|[Kr] 4d10 5s2 5p2|2 4
Sb|Antimon|121.76|metalloid|2.05|[Kr] 4d10 5s2 5p3|-3 3 5
Te|Tellur|127.60|metalloid|2.10|[Kr] 4d10 5s2 5p4|-2 2 4 6
I|Iod|126.90|halogen|2.66|[Kr] 4d10 5s2 5p5|-1 1 3 5 7
Xe|Xenon|131.29|noble|2.60|[Kr] 4d10 5s2 5p6|2 4 6
Cs|Caesium|132.91|alkali|0.79|[Xe] 6s1|1
Ba|Barium|137.33|alkaline|0.89|[Xe] 6s2|2
La|Lanthan|138.91|lanthanoid|1.10|[Xe] 5d1 6s2|3
Ce|Cer|140.12|lanthanoid|1.12|[Xe] 4f1 5d1 6s2|3 4
Pr|Praseodym|140.91|lanthanoid|1.13|[Xe] 4f3 6s2|3
Nd|Neodym|144.24|lanthanoid|1.14|[Xe] 4f4 6s2|3
Pm|Promethium|[145]|lanthanoid||[Xe] 4f5 6s2|3
Sm|Samarium|150.36|lanthanoid|1.17|[Xe] 4f6 6s2|3
Eu|Europium|151.96|lanthanoid||[Xe] 4f7 6s2|2 3
Gd|Gadolinium|157.25|lanthanoid|1.20|[Xe] 4f7 5d1 6s2|3
Tb|Terbium|158.93|lanthanoid||[Xe] 4f9 6s2|3
Dy|Dysprosium|162.50|lanthanoid|1.22|[Xe] 4f10 6s2|3
Ho|Holmium|164.93|lanthanoid|1.23|[Xe] 4f11 6s2|3
Er|Erbium|167.26|lanthanoid|1.24|[Xe] 4f12 6s2|3
Tm|Thulium|168.93|lanthanoid|1.25|[Xe] 4f13 6s2|3
Yb|Ytterbium|173.05|lanthanoid||[Xe] 4f14 6s2|3
Lu|Lutetium|174.97|lanthanoid|1.27|[Xe] 4f14 5d1 6s2|3
Hf|Hafnium|178.49|transition|1.30|[Xe] 4f14 5d2 6s2|4
Ta|Tantal|180.95|transition|1.50|[Xe] 4f14 5d3 6s2|5
W|Wolfram|183.84|transition|2.36|[Xe] 4f14 5d4 6s2|4 6
Re|Rhenium|186.21|transition|1.90|[Xe] 4f14 5d5 6s2|4 7
Os|Osmium|190.23|transition|2.20|[Xe] 4f14 5d6 6s2|4 8
Ir|Iridium|192.22|transition|2.20|[Xe] 4f14 5d7 6s2|3 4
Pt|Platin|195.08|transition|2.28|[Xe] 4f14 5d9 6s1|2 4
Au|Gold|196.97|transition|2.54|[Xe] 4f14 5d10 6s1|1 3
Hg|Quecksilber|200.59|transition|2.00|[Xe] 4f14 5d10 6s2|1 2
Tl|Thallium|204.38|metal|1.62|[Xe] 4f14 5d10 6s2 6p1|1 3
Pb|Blei|207.2|metal|2.33|[Xe] 4f14 5d10 6s2 6p2|2 4
Bi|Bismut|208.98|metal|2.02|[Xe] 4f14 5d10 6s2 6p3|3
Po|Polonium|[209]|metal|2.00|[Xe] 4f14 5d10 6s2 6p4|-2 2 4
At|Astat|[210]|halogen|2.20|[Xe] 4f14 5d10 6s2 6p5|-1 1
Rn|Radon|[222]|noble||[Xe] 4f14 5d10 6s2 6p6|
Fr|Francium|[223]|alkali|0.70|[Rn] 7s1|1
Ra|Radium|[226]|alkaline|0.90|[Rn] 7s2|2
Ac|Actinium|[227]|actinoid|1.10|[Rn] 6d1 7s2|3
Th|Thorium|232.04|actinoid|1.30|[Rn] 6d2 7s2|4
Pa|Protactinium|231.04|actinoid|1.50|[Rn] 5f2 6d1 7s2|5
U|Uran|238.03|actinoid|1.38|[Rn] 5f3 6d1 7s2|6
Np|Neptunium|[237]|actinoid|1.36|[Rn] 5f4 6d1 7s2|5
Pu|Plutonium|[244]|actinoid|1.28|[Rn] 5f6 7s2|4
Am|Americium|[243]|actinoid||[Rn] 5f7 7s2|3
Cm|Curium|[247]|actinoid||[Rn] 5f7 6d1 7s2|3
Bk|Berkelium|[247]|actinoid||[Rn] 5f9 7s2|3
Cf|Californium|[251]|actinoid||[Rn] 5f10 7s2|3
Es|Einsteinium|[252]|actinoid||[Rn] 5f11 7s2|3
Fm|Fermium|[257]|actinoid||[Rn] 5f12 7s2|3
Md|Mendelevium|[258]|actinoid||[Rn] 5f13 7s2|3
No|Nobelium|[259]|actinoid||[Rn] 5f14 7s2|2 3
Lr|Lawrencium||actinoid||[Rn] 5f14 7s2 7p1|3
Rf|Rutherfordium||transition||[Rn] 5f14 6d2 7s2|
Db|Dubnium||transition||[Rn] 5f14 6d3 7s2|
Sg|Seaborgium||transition||[Rn] 5f14 6d4 7s2|
Bh|Bohrium||transition||[Rn] 5f14 6d5 7s2|
Hs|Hassium||transition||[Rn] 5f14 6d6 7s2|
Mt|Meitnerium||unknown||[Rn] 5f14 6d7 7s2|
Ds|Darmstadtium||unknown||[Rn] 5f14 6d8 7s2|
Rg|Roentgenium||unknown||[Rn] 5f14 6d9 7s2|
Cn|Copernicium||unknown||[Rn] 5f14 6d10 7s2|
Nh|Nihonium||unknown||[Rn] 5f14 6d10 7s2 7p1|
Fl|Flerovium||unknown||[Rn] 5f14 6d10 7s2 7p2|
Mc|Moscovium||unknown||[Rn] 5f14 6d10 7s2 7p3|
Lv|Livermorium||unknown||[Rn] 5f14 6d10 7s2 7p4|
Ts|Tenness||unknown||[Rn] 5f14 6d10 7s2 7p5|
Og|Oganesson||unknown||[Rn] 5f14 6d10 7s2 7p6|
`;

const NOBLE = [2, 10, 18, 36, 54, 86, 118];

/** Periode und Gruppe folgen aus der Ordnungszahl; Lanthanoide und Actinoide haben keine Gruppe. */
export function placeOf(number) {
  const period = NOBLE.findIndex((last) => number <= last) + 1;
  const last = NOBLE[period - 1];
  if (number === 1) return { period, group: 1 };
  const fromStart = number - (NOBLE[period - 2] ?? 0);
  if (fromStart <= 2 && period > 1) return { period, group: fromStart };
  const group = 18 - (last - number);
  // Ab der sechsten Periode schieben sich 15 Elemente vor die vierte Gruppe.
  return { period, group: period > 5 && group < 4 ? null : group };
}

export const PERIODIC_TABLE = ROWS.trim()
  .split("\n")
  .map((line, i) => {
    const [symbol, name, mass, kind, en, configuration, states] = line.split("|");
    const number = i + 1;
    return {
      number,
      symbol,
      name,
      kind,
      ...placeOf(number),
      mass: mass || null,
      en: en ? Number(en) : null,
      configuration,
      predicted: number >= 104,
      states: states ? states.split(" ").map(Number) : [],
    };
  });
