import { Sphere } from "../builder/parts";
import { inkOn } from "../kit/Paint";
import { elementOf } from "../../utils/elements";
import { countAtomsByType } from "../../utils/formatUtils";

const PAD = 44;
const GAPS = { 1: [0], 2: [-9, 9], 3: [-13, 0, 13] };

/** Die eigene Struktur zum Ansehen, so angeordnet, wie sie im Baukasten liegt. */
export default function Drawing({ atoms, bonds }) {
  const [xs, ys] = [atoms.map(({ x }) => x), atoms.map(({ y }) => y)];
  const [left, top] = [Math.min(...xs) - PAD, Math.min(...ys) - PAD];
  const [width, height] = [Math.max(...xs) + PAD - left, Math.max(...ys) + PAD - top];
  const at = new Map(atoms.map((atom) => [atom.id, atom]));
  const parts = Object.entries(countAtomsByType(atoms)).map(([type, n]) => `${n} ${elementOf(type).name}`);
  return (
    <svg
      viewBox={`${left} ${top} ${width} ${height}`}
      role="img"
      aria-label={`Deine Struktur: ${parts.join(", ")}`}
      className="block max-w-full"
      style={{ width: width * 0.6, maxHeight: 260 }}
    >
      {bonds.flatMap(({ atom1, atom2, order = 1 }) => {
        const [p, q] = [at.get(atom1), at.get(atom2)];
        if (!p || !q) return [];
        const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const [nx, ny] = [-(q.y - p.y) / length, (q.x - p.x) / length];
        return (GAPS[order] ?? GAPS[1]).map((gap) => (
          <line key={`${atom1}-${atom2}-${gap}`} x1={p.x + nx * gap} y1={p.y + ny * gap} x2={q.x + nx * gap} y2={q.y + ny * gap} stroke="var(--stick)" strokeWidth={order === 1 ? 13 : 9} />
        ));
      })}
      {atoms.map((atom) => {
        const { radius, token, symbol } = elementOf(atom.type, atom);
        return (
          <g key={atom.id} transform={`translate(${atom.x} ${atom.y})`}>
            <Sphere r={radius} token={token} />
            <text y={radius * 0.33} textAnchor="middle" fontSize={radius * (symbol.length > 1 ? 0.8 : 0.94)} fontWeight="800" fill={inkOn(atom.type)}>{symbol}</text>
          </g>
        );
      })}
    </svg>
  );
}
