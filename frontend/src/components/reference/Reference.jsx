import { useState } from "react";
import Dialog from "../kit/Dialog";
import Icon from "../kit/Icon";
import Tabs from "../kit/Tabs";
import FreeBuilder from "./FreeBuilder";
import PeriodicTable from "./PeriodicTable";

const TABS = [
  { id: "elements", label: "Periodensystem" },
  { id: "builder", label: "Molekülbaukasten" },
];

/**
 * Nachschlagen, von überall aus: liegt über der Seite, ohne sie zu verlassen.
 * Bleibt eingehängt, damit beim nächsten Öffnen alles liegt, wo es lag. Im
 * Browser gespeichert wird nichts.
 */
export default function Reference({ open, sound = false, onClose }) {
  const [tab, setTab] = useState("elements");
  const [element, setElement] = useState(6); // Kohlenstoff: Um ihn geht es hier meistens.
  const [draft, setDraft] = useState(null);
  return (
    <Dialog open={open} onClose={onClose} labelledBy="reference-title" full className="max-w-[72rem] px-4 pb-8 pt-4 sm:p-8">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="reference-title" className="title">Nachschlagen</h2>
        <button type="button" className="btn-quiet -mr-2.5" aria-label="Schließen" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Nachschlagen" panelId="reference-panel" />
      <div role="tabpanel" id="reference-panel" aria-labelledby={`reference-panel-${tab}`} className="mt-5">
        {tab === "elements" && <PeriodicTable selected={element} onSelect={setElement} />}
        {tab === "builder" && <FreeBuilder draft={draft} sound={sound} onDraft={(next) => setDraft(next.atoms.length ? next : null)} />}
      </div>
    </Dialog>
  );
}
