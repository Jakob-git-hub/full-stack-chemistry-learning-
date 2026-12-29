import { useEffect } from "react";

/** Schließt eine Überlagerung mit Esc und, wenn gewünscht, mit einem Klick daneben. */
export default function useDismiss(ref, open, onClose, { outside = true } = {}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event) => {
      if (event.key === "Escape") onClose({ restoreFocus: true });
    };
    const onPointer = (event) => {
      if (!ref.current?.contains(event.target)) onClose({ restoreFocus: false });
    };
    document.addEventListener("keydown", onKey);
    if (outside) document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [ref, open, onClose, outside]);
}
