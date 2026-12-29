import { flushSync } from "react-dom";

// Dieselben Werte wie die Tokens in index.css, für alles, was CSS nicht kann.
export const EASE_OUT = [0.32, 0.72, 0, 1];
export const EASE_IN_OUT = [0.77, 0, 0.175, 1];

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Wechselt die Ansicht so, dass Elemente mit demselben view-transition-name
 * an ihren neuen Platz wandern. Ohne Unterstützung wechselt sie einfach.
 * kind steht während des Wechsels als data-transition am html-Element.
 */
export function viewTransition(update, kind = "") {
  if (typeof document === "undefined" || !document.startViewTransition || document.hidden) {
    update();
    return Promise.resolve();
  }
  const { dataset } = document.documentElement;
  dataset.transition = kind;
  const transition = document.startViewTransition(() => flushSync(update));
  // Ein übersprungener Übergang (zweiter Klick mittendrin) ist kein Fehler.
  transition.ready.catch(() => {});
  return transition.finished.catch(() => {}).then(() => {
    if (dataset.transition === kind) delete dataset.transition;
  });
}

/** Das Molekül in diesem Element wandert beim nächsten Wechsel der Ansicht mit. */
export function sendMolecule(node) {
  const from = node?.querySelector?.(".cutout, .stage-canvas");
  if (!from) return;
  document.querySelectorAll(".cutout, .stage-canvas").forEach((node) => (node.style.viewTransitionName = ""));
  from.style.viewTransitionName = "molecule";
}
