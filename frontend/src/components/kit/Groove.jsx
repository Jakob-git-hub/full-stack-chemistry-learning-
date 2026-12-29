/** Fortschritt als Rille. value: 0 bis 1. Begonnenes zeigt nie eine leere Rille. */
export default function Groove({ value, label, className = "", minimum = 0 }) {
  const shown = Math.min(1, Math.max(minimum, value || 0));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown * 100)}
      className={`groove ${className}`}
    >
      {/* Ganz leer verschwindet auch die Kante der Füllung. */}
      <div className="groove-fill" style={{ "--value": shown === 0 ? -0.1 : shown }} />
    </div>
  );
}
