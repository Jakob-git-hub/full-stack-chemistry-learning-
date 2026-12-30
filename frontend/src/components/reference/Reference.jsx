import { useState } from "react";
import Dialog from "../kit/Dialog";
import Icon from "../kit/Icon";
import PeriodicTable from "./PeriodicTable";

/**
 * Nachschlagen, von überall aus: liegt über der Seite, ohne sie zu verlassen.
 * Bleibt eingehängt, damit beim nächsten Öffnen dasselbe Element gewählt ist.
 */
export default function Reference({ open, onClose }) {
  const [element, setElement] = useState(6); // Kohlenstoff: Um ihn geht es hier meistens.
  return (
    <Dialog open={open} onClose={onClose} labelledBy="reference-title" full className="max-w-[72rem] px-4 pb-8 pt-4 sm:p-8">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 id="reference-title" className="title">Periodensystem</h2>
        <button type="button" className="btn-quiet -mr-2.5" aria-label="Schließen" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <PeriodicTable selected={element} onSelect={setElement} />
    </Dialog>
  );
}
