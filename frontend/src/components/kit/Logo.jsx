// Das Zeichen ist ein Wassermolekül, so gedreht, dass sich sein Winkel von
// 104,5° nach oben öffnet: ein V. Umriss aus derselben Funktion wie alle
// Aussparungen (outlineOf in utils/moleculeModel.js).
const MARK =
  "M6.4 6.28Q5.7 6.24 5.14 6.37Q4.58 6.48 3.74 6.97Q2.9 7.44 2.41 8Q1.91 8.57 1.55 9.51Q1.2 10.44 1.16 11.19Q1.14 11.95 1.28 12.51Q1.41 13.07 1.86 13.85Q2.33 14.62 2.89 15.14Q3.45 15.64 4.23 16.05Q5.02 16.45 5.92 16.85Q6.83 17.25 7.39 17.7Q7.96 18.16 8.29 18.99Q8.64 19.83 8.86 20.45Q9.08 21.08 9.65 22.05Q10.21 23.02 10.77 23.58Q11.33 24.15 11.9 24.52Q12.46 24.88 13.25 25.17Q14.02 25.46 14.94 25.57Q15.84 25.68 16.61 25.57Q17.38 25.46 18.3 25.09Q19.22 24.73 19.78 24.32Q20.34 23.92 20.9 23.28Q21.47 22.64 21.92 21.8Q22.38 20.95 22.57 20.39Q22.76 19.83 23.23 18.84Q23.72 17.84 24.28 17.47Q24.84 17.11 25.62 16.79Q26.38 16.45 27.31 15.95Q28.22 15.44 28.79 14.86Q29.35 14.28 29.67 13.68Q29.99 13.07 30.14 11.95Q30.27 10.82 29.89 9.69Q29.5 8.57 29 8Q28.5 7.44 27.8 7.02Q27.1 6.59 26.53 6.43Q25.97 6.28 25.15 6.29Q24.33 6.32 23.46 6.63Q22.59 6.94 22.03 7.38Q21.47 7.82 20.9 8.48Q20.34 9.13 19.78 9.86Q19.22 10.57 18.65 10.94Q18.09 11.32 16.96 11.39Q15.84 11.48 14.71 11.43Q13.59 11.39 13.02 11.11Q12.45 10.82 11.9 10.16Q11.33 9.49 10.77 8.79Q10.21 8.09 9.65 7.6Q9.08 7.12 8.09 6.72Q7.12 6.32 6.4 6.28Z";

export function Mark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="block shrink-0 overflow-visible">
      <clipPath id="mark-clip">
        <path d={MARK} />
      </clipPath>
      <path d={MARK} fill="oklch(var(--foam-lip))" transform="translate(.4 1.1)" />
      <path d={MARK} fill="oklch(var(--core-wall))" />
      <g clipPath="url(#mark-clip)">
        <path d={MARK} fill="oklch(var(--core))" transform="translate(1.1 2.2)" />
      </g>
    </svg>
  );
}

export default function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <Mark />
      <span className="text-lead font-[850] max-[280px]:sr-only max-[359px]:text-[0.9375rem] tracking-[-0.01em] [font-stretch:118%]">ChemVibe</span>
    </span>
  );
}
