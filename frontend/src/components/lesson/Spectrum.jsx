import { useMemo } from "react";
import { spectrumTask } from "../../utils/tasks";

const W = 1000;
const H = 100;
const f1 = (value) => Math.round(value * 10) / 10;

/** NMR und Masse sind Linien, die aus der Grundlinie wachsen. */
const sticks = ({ peaks, type }) =>
  peaks
    .flatMap((peak) =>
      peak.lines.map((line, i) => {
        const x = f1(peak.at * W + (type === "hnmr" ? (i - (peak.lines.length - 1) / 2) * 9 : 0));
        return `M${x} ${H}V${f1(H - line * 88)}`;
      })
    )
    .join("");

/** IR misst Durchlässigkeit: Die Kurve läuft oben und fällt an jeder Bande ab. */
function bands({ peaks }) {
  const wide = (peak) => (/breit/i.test(peak.words.join(" ")) ? 42 : 13);
  let d = "";
  for (let x = 0; x <= W; x += 4) {
    const drop = peaks.reduce((sum, peak) => sum + peak.lines[0] * Math.exp(-(((x - peak.at * W) / wide(peak)) ** 2)), 0);
    d += `${x ? "L" : "M"}${x} ${f1(8 + Math.min(1, drop) * 84)}`;
  }
  return d;
}

/** Das Spektrum mit Achse, darunter jedes Signal in Worten. */
export default function Spectrum({ challenge }) {
  const spectrum = useMemo(() => spectrumTask(challenge), [challenge]);
  if (!spectrum) return null;
  return (
    <figure className="paper mt-6 rounded-panel px-5 py-5 sm:px-7 sm:py-6 [@media(max-height:500px)]:py-3">
      <figcaption className="name text-lead">{spectrum.name}</figcaption>
      <div aria-hidden="true">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-3 block h-36 w-full overflow-visible border-b-2 border-ink/30 sm:h-44 [@media(max-height:500px)]:h-20">
          <path d={spectrum.type === "ir" ? bands(spectrum) : sticks(spectrum)} fill="none" stroke="oklch(var(--ink))" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="figures relative mt-1 h-5 text-caption text-mute">
          {spectrum.ticks.map(({ label, at }) => (
            <span key={label} className="absolute" style={{ left: `${at * 100}%`, transform: `translateX(-${at * 100}%)` }}>
              {label}
            </span>
          ))}
        </div>
        <p className="text-caption text-mute">{spectrum.axis}</p>
      </div>
      <ul aria-label="Signale" className="figures mt-4 flex flex-wrap gap-2">
        {spectrum.peaks.map((peak, i) => (
          <li key={i} className="rounded-tag bg-ink/[.07] px-2.5 py-1 text-caption">{peak.words.join(" · ")}</li>
        ))}
      </ul>
    </figure>
  );
}
