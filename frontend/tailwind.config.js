/** @type {import('tailwindcss').Config} */

// Farben stehen als OKLCH-Kanäle in src/index.css (hell und dunkel). Hier
// bekommen sie nur ihre Namen, damit Deckkraft wie `bg-ink/10` funktioniert.
const token = (name) => `oklch(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    // Bewusst ersetzt statt erweitert: Es gibt nur diese Farben, Größen und Radien.
    colors: {
      transparent: "transparent",
      current: "currentColor",
      foam: { DEFAULT: token("foam"), lip: token("foam-lip"), in: token("foam-in"), wall: token("foam-wall") },
      core: { DEFAULT: token("core"), wall: token("core-wall"), ink: token("core-ink") },
      ink: token("ink"),
      mute: token("mute"),
      paper: token("paper"),
      edge: token("edge"),
      ok: token("ok"),
      bad: token("bad"),
    },
    fontFamily: {
      sans: ['"ChemVibe Sans"', '"ChemVibe Fallback"', "system-ui", "sans-serif"],
    },
    fontSize: {
      caption: ["0.875rem", "1.25rem"],
      body: ["1rem", "1.5rem"],
      lead: ["1.125rem", "1.75rem"],
      title: ["1.5rem", "1.75rem"],
      display: ["var(--display, 3rem)", "1.1"],
    },
    borderRadius: {
      none: "0",
      tag: "6px",
      inner: "8px",
      control: "12px",
      sheet: "16px",
      panel: "24px",
      full: "9999px",
    },
    boxShadow: {
      none: "none",
      sheet: "var(--shadow-sheet)",
      dialog: "var(--shadow-dialog)",
    },
    transitionTimingFunction: {
      DEFAULT: "ease",
      out: "var(--ease-out)",
      "in-out": "var(--ease-in-out)",
      linear: "linear",
    },
    extend: {
      maxWidth: { page: "82rem", prose: "62ch" },
      screens: { xs: "480px" },
    },
  },
  future: { hoverOnlyWhenSupported: true },
  plugins: [],
};
