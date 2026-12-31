// ---------------------------------------------------------------------------
// Ein Symbolsatz für die ganze App: 24er-Raster, 2-px-Strich, runde Enden.
// Symbole sind immer Beiwerk (aria-hidden); den Namen trägt der Knopf.
// ---------------------------------------------------------------------------
const PATHS = {
  "arrow-right": <path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5" />,
  "arrow-left": <path d="M19.5 12h-15M11 5.5L4.5 12l6.5 6.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M4.5 12.5l5 5L19.5 7" />,
  minus: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  menu: <path d="M4 8h16M4 16h16" />,
  chevron: <path d="M6.5 9.5l5.5 5.5 5.5-5.5" />,
  // Bunsenbrenner-Flamme: äußerer Mantel, innerer Kegel
  flame: (
    <>
      <path d="M12 2.5c.6 3.8 6 6.3 6 11.7a6 6 0 0 1-12 0c0-2.7 1.3-4.3 2.6-5.9 1.4-1.7 2.9-3.3 3.4-5.8Z" />
      <path d="M12 13c.2 1.3 1.8 2 1.8 3.8a1.8 1.8 0 0 1-3.6 0c0-1.8 1.6-2.5 1.8-3.8Z" />
    </>
  ),
  heart: (
    <path d="M12 20.2C6.2 16 3.2 12.8 3.2 9.2a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3c0 3.6-3 6.8-8.8 11Z" />
  ),
  bolt: <path d="M13.2 2.8L5 13.5h6l-.8 7.7L19 10.5h-6.2l.4-7.7Z" />,
  // Zwei Atome, ein Stab
  bond: (
    <>
      <circle cx="6" cy="18" r="3.2" />
      <circle cx="18" cy="6" r="3.2" />
      <path d="M8.4 15.6l7.2-7.2" />
    </>
  ),
  bulb: (
    <>
      <path d="M8.8 16.2c-.3-1.5-3-3-3-6.7a6.2 6.2 0 0 1 12.4 0c0 3.7-2.7 5.2-3 6.7Z" />
      <path d="M9.5 20.5h5" />
    </>
  ),
  pause: <path d="M8.5 5.5v13M15.5 5.5v13" />,
  undo: <path d="M8.5 4.5L4 9l4.5 4.5M4 9h10.5a5.3 5.3 0 0 1 0 10.6H9" />,
  repeat: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4" />
      <path d="M19.8 3.2v4.3h-4.3" />
    </>
  ),
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10.3 11v5M13.7 11v5" />,
  // Aufgeschlagenes Buch: nachschlagen
  book: <path d="M12 6.8C9.8 5.2 7 4.7 3.5 5v13.5c3.5-.3 6.3.2 8.5 1.8 2.2-1.6 5-2.1 8.5-1.8V5c-3.5-.3-6.3.2-8.5 1.8ZM12 6.8v13.5" />,
  // Erlenmeyerkolben: Olympiade
  flask: <path d="M9 3.5h6M10.3 3.5v6L5 18.6a1.3 1.3 0 0 0 1.1 1.9h11.8a1.3 1.3 0 0 0 1.1-1.9L13.7 9.5v-6M7.6 14.8h8.8" />,
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="M15.5 15.5l4.5 4.5" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </>
  ),
  moon: <path d="M20 14.2A8.3 8.3 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2Z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6" />
    </>
  ),
  logout: <path d="M10 4H5v16h5M15 7.5l4.5 4.5L15 16.5M19.5 12H10" />,
  settings: (
    <>
      <path d="M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20" />
      <circle cx="15" cy="7.5" r="2.5" />
      <circle cx="9" cy="16.5" r="2.5" />
    </>
  ),
  history: (
    <>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4" />
      <path d="M4.2 3.2v4.3h4.3M12 8v4.3l3 1.7" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9" r="5.5" />
      <path d="M8.7 13.5L7.5 21l4.5-2.5 4.5 2.5-1.2-7.5" />
    </>
  ),
  share: <path d="M12 15V3.5M7.5 7.5L12 3l4.5 4.5M5 12.5V20h14v-7.5" />,
  download: <path d="M12 3.5v11M7.5 10.5L12 15l4.5-4.5M5 16.5V20h14v-3.5" />,
  rotate: (
    <>
      <ellipse cx="12" cy="12" rx="9" ry="4" />
      <path d="M12 3v3.5M12 17.5V21" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="8.8" />
      <path d="M12 7.5v5.2M12 16.3v.1" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12C5 7.8 8.2 5.7 12 5.7S19 7.8 21.5 12C19 16.2 15.8 18.3 12 18.3S5 16.2 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  "eye-off": <path d="M4 4l16 16M9.6 5.95A10.6 10.6 0 0 1 12 5.7c3.8 0 7 2.1 9.5 6.3a16.5 16.5 0 0 1-2.6 3.3M6.3 7.6A14.6 14.6 0 0 0 2.5 12C5 16.2 8.2 18.3 12 18.3c1.5 0 2.9-.3 4.2-1M10 10a2.8 2.8 0 0 0 4 4" />,
  edit: <path d="M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5l-4.5 1ZM13.5 7l3.5 3.5" />,
  sound: <path d="M4 9.5v5h3.5L12.5 19V5L7.5 9.5H4ZM16 9a4.3 4.3 0 0 1 0 6M18.5 6a8.5 8.5 0 0 1 0 12" />,
};

export default function Icon({ name, size = 20, filled = false, className = "", strokeWidth = 2 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}

export const ICON_NAMES = Object.keys(PATHS);
