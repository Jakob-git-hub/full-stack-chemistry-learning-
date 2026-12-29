import { useSyncExternalStore } from "react";

// ---------------------------------------------------------------------------
// Eine Quelle für das Thema: Kopfzeile und Einstellungen lesen und schreiben
// hier. Das frühere Thema "warm" gibt es nicht mehr, es wird zu hell.
// ---------------------------------------------------------------------------
const KEY = "chemvibe_theme";
const listeners = new Set();

export function readTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved === "dark" ? "dark" : "light";
  } catch {
    // localStorage nicht verfügbar (z. B. privater Modus)
  }
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "dark"
    ? "dark"
    : "light";
}

export function applyTheme(theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  tintBrowser();
}

/** Die Leiste des Browsers nimmt die Farbe der Seite an: satt auf der Startseite, sonst hell. */
let onShow = false;
export function tintBrowser(show = onShow) {
  onShow = show;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = document.documentElement.dataset.theme === "dark" ? "#1e2723" : show ? "#bfdcce" : "#e9f4ee";
}

export function setTheme(theme) {
  const root = document.documentElement;
  // Alle Farben auf einmal wechseln, statt jede in ihrem Tempo nachlaufen zu lassen.
  root.classList.add("theme-changing");
  applyTheme(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Thema gilt dann nur für diese Sitzung
  }
  listeners.forEach((listener) => listener());
  requestAnimationFrame(() =>
    requestAnimationFrame(() => root.classList.remove("theme-changing"))
  );
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light");
  return [theme, setTheme];
}
