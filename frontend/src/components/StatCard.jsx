// ---------------------------------------------------------------------------
// Kleine Statistik-Karte (shared across Profile, Badges, LessonHistory)
// ---------------------------------------------------------------------------

// SVG-Icons (stroke-basiert, currentColor, themenunabhängig)
const BookIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

const ZapIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="13 2 3 14 12 14 11 22" />
  </svg>
);

const FireIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M7 20l5-15 5 15" />
    <path d="M12 17a4 4 0 0 0-4-4 4 4 0 0 1-4-4" />
  </svg>
);

const HeartIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M4 9c0-1.1.45-2.3 1.24-3.16C6.69 4.81 8 5.49 8 9c0 2.8 2.65 5 5 5s5-2.2 5-5c0-3.51 1.31-4.19 3.76-3.16C19.55 6.7 20 7.9 20 9c0 2.8 2.65 5 5 5" />
  </svg>
);

const TargetIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="9" />
  </svg>
);

const TimerIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="7" />
    <polyline points="12 9 12 12 13.5 13.5" />
    <line x1="12" y1="7" x2="12" y2="7.01" />
  </svg>
);

// Emoji → SVG Icon Mapping. Auch Icon-Namen (z. B. "flame") werden aufgelöst;
// unbekannte Werte werden als-is gerendert.
const ICON_MAP = {
  "📖": BookIcon,
  book: BookIcon,
  "⚡": ZapIcon,
  zap: ZapIcon,
  "🔥": FireIcon,
  flame: FireIcon,
  "❤️": HeartIcon,
  heart: HeartIcon,
  "🎯": TargetIcon,
  target: TargetIcon,
  "⏱️": TimerIcon,
  timer: TimerIcon,
};

export default function StatCard({ label, value, icon }) {
  const Icon = ICON_MAP[icon];

  return (
    <div className="chemvibe-slide p-4 text-center">
      <div className="w-10 h-10 rounded-lg flex items-center justify-center mx-auto mb-3 bg-[var(--chemvibe-indigo-soft)] text-[var(--chemvibe-indigo)]">
        {Icon ? <Icon className="w-6 h-6" /> : icon}
      </div>
      <p className="text-2xl font-bold text-[var(--chemvibe-ink)]">{value}</p>
      <p className="text-xs text-[var(--chemvibe-muted)] uppercase tracking-wider mt-1">
        {label}
      </p>
    </div>
  );
}
