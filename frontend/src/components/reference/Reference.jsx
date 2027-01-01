import Icon from "../kit/Icon";
import Tabs from "../kit/Tabs";
import FreeBuilder from "./FreeBuilder";
import PeriodicTable from "./PeriodicTable";
import SubstanceClasses from "./SubstanceClasses";

const TABS = [
  { id: "elements", label: "Periodensystem" },
  { id: "substances", label: "Stoffklassen" },
  { id: "builder", label: "Molekülbaukasten" },
];

/**
 * Nachschlagen: eine Seite wie Lernpfad und Profil. Reiter, Element und
 * Zeichnung (state) hält der Aufrufer, damit beim nächsten Besuch alles liegt,
 * wo es lag. Wartet eine Lektion, führt onBackToLesson zu ihr zurück.
 */
export default function Reference({ state, sound = false, onChange, onBackToLesson }) {
  const { tab, element, draft, substance } = state;
  return (
    <div className="reference mx-auto max-w-page px-5 pb-20 pt-2 sm:px-8">
      <h1 className="sr-only">Nachschlagen</h1>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        {onBackToLesson && (
          <button type="button" className="btn btn-foam self-start md:order-last md:ml-auto md:self-auto" onClick={onBackToLesson}>
            <Icon name="arrow-left" />
            Zurück zur Lektion
          </button>
        )}
        {/* Auf dem Handy schiebt sich die Reihe seitlich, wenn drei Reiter nicht nebeneinander passen. Der Innenabstand lässt Platz für den Fokusring. */}
        <div className="max-sm:-mx-5 max-sm:-my-1.5 max-sm:overflow-x-auto max-sm:px-5 max-sm:py-1.5">
          <Tabs tabs={TABS} value={tab} onChange={(next) => onChange({ tab: next })} label="Nachschlagen" panelId="reference-panel" />
        </div>
      </div>
      <div role="tabpanel" id="reference-panel" aria-labelledby={`reference-panel-${tab}`} className="mt-6">
        {tab === "elements" && <PeriodicTable selected={element} onSelect={(next) => onChange({ element: next })} />}
        {tab === "substances" && (
          <SubstanceClasses
            selected={substance}
            hasDrawing={Boolean(draft)}
            onSelect={(next) => onChange({ substance: next })}
            onOpen={(next) => {
              onChange({ tab: "builder", draft: next });
              // Der Knopf verschwindet mit dem Reiter, der Fokus soll nicht mit ihm verloren gehen.
              document.getElementById("reference-panel-builder")?.focus();
            }}
          />
        )}
        {tab === "builder" && <FreeBuilder draft={draft} sound={sound} onDraft={(next) => onChange({ draft: next.atoms.length ? next : null })} />}
      </div>
    </div>
  );
}
