import { AnimatePresence, motion } from "framer-motion";

const SPRING = { type: "spring", duration: 0.25, bounce: 0 };

/** Tauscht ein Symbol an Ort und Stelle: beide gleichzeitig, durch leichte Unschärfe. */
export default function Swap({ id, children }) {
  return (
    <span className="grid place-items-center" aria-hidden="true">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={id}
          className="col-start-1 row-start-1"
          initial={{ opacity: 0, scale: 0.3, filter: "blur(2px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, scale: 0.3, filter: "blur(2px)" }}
          transition={SPRING}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
