import { UnitBall } from "./Paint";

/** Schalter: eine Kugel in ihrer Rille. Rechts und bis auf den Kern heißt „an“. */
export default function Switch({ checked, onChange, labelledBy }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      className="switch"
      onClick={() => onChange(!checked)}
    >
      <svg viewBox="-1.04 -1.04 2.08 2.08" className="switch-ball" aria-hidden="true">
        <UnitBall token="h" />
      </svg>
    </button>
  );
}
