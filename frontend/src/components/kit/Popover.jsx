import { useCallback, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_OUT } from "../../utils/motion";
import useDismiss from "./useDismiss";

const show = { opacity: 1, scale: 1, transition: { duration: 0.18, ease: EASE_OUT } };
const hide = { opacity: 0, scale: 0.97, transition: { duration: 0.13, ease: EASE_OUT } };

/**
 * Ein Blatt Papier, das aus seinem Knopf herauswächst.
 * trigger(props, open) zeichnet den Knopf, children(close) den Inhalt.
 * side="bottom" hängt rechtsbündig darunter, side="top" steht linksbündig darüber.
 * stay lässt das Blatt liegen, während man daneben weiterarbeitet (Esc schließt).
 */
export default function Popover({ trigger, children, side = "bottom", stay = false, className = "" }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const [button, setButton] = useState(null);
  const id = useId();

  const close = useCallback(
    ({ restoreFocus = false } = {}) => {
      setOpen(false);
      if (restoreFocus) button?.focus();
    },
    [button]
  );
  useDismiss(root, open, close, { outside: !stay });

  const onBlur = (event) => {
    if (!stay && event.relatedTarget && !root.current?.contains(event.relatedTarget)) close();
  };

  return (
    <div ref={root} className="relative" onBlur={onBlur}>
      {trigger(
        {
          ref: setButton,
          type: "button",
          "aria-expanded": open,
          "aria-controls": open ? id : undefined,
          onClick: () => setOpen((value) => !value),
        },
        open
      )}
      <AnimatePresence>
        {open && (
          <motion.div
            id={id}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={show}
            exit={hide}
            className={`paper absolute z-40 rounded-sheet ${
              side === "top" ? "bottom-full left-0 mb-2 origin-bottom-left" : "right-0 top-full mt-2 origin-top-right p-2"
            } ${className}`}
          >
            {children(close)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Zeile in einem Menü. */
export function MenuRow({ icon, children, className = "", ...props }) {
  return (
    <button
      type="button"
      className={`flex min-h-[44px] w-full items-center gap-3 rounded-inner px-3 py-2 text-left font-[600] active:bg-ink/15 hover:bg-ink/10 ${className}`}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}
