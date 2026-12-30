import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_OUT } from "../../utils/motion";

const IN = { duration: 0.22, ease: EASE_OUT };
const OUT = { duration: 0.16, ease: EASE_OUT };
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex="0"]';

function Panel({ label, labelledBy, onClose, full, className, children }) {
  const panel = useRef(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement;
    const target = panel.current?.querySelector("[data-autofocus]") ?? panel.current;
    target?.focus({ preventScroll: true });
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";

    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close.current?.();
      }
      if (event.key !== "Tab") return;
      const items = [...panel.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return event.preventDefault();
      const [first, last] = [items[0], items[items.length - 1]];
      const outside = !panel.current.contains(document.activeElement);
      if (event.shiftKey ? document.activeElement === first || outside || document.activeElement === panel.current : document.activeElement === last || outside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = overflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <div className={`pointer-events-none fixed inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center overflow-y-auto overscroll-contain sm:p-8 ${full ? "grid-rows-[minmax(max-content,1fr)] sm:items-start" : "p-4"}`}>
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1, transition: IN }}
        exit={{ opacity: 0, scale: 0.97, transition: OUT }}
        className={`pointer-events-auto relative w-full bg-paper shadow-dialog outline-none focus-visible:outline-none ${full ? "max-sm:min-h-dvh sm:rounded-panel" : "rounded-panel"} ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Ein Blatt über der abgedunkelten Seite. Esc und ein Klick daneben schließen es. full füllt auf dem Telefon den
 * Bildschirm und hängt sonst oben, damit beim Wechseln des Inhalts nichts springt.
 */
export default function Dialog({ open, onClose, label, labelledBy, full = false, className = "max-w-md p-6 sm:p-8", children }) {
  return createPortal(
    <AnimatePresence>
      {open && [
        <motion.div
          key="scrim"
          className="scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: IN }}
          exit={{ opacity: 0, transition: OUT }}
          onClick={onClose}
        />,
        <Panel key="panel" label={label} labelledBy={labelledBy} onClose={onClose} full={full} className={className}>
          {children}
        </Panel>,
      ]}
    </AnimatePresence>,
    document.body
  );
}
