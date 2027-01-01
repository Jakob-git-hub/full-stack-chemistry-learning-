import { useState } from "react";
import { SUBSTANCE_CLASSES } from "../../data/substanceClasses";
import { boardFromSketch } from "../../utils/sketch";
import CutOut from "../kit/CutOut";
import Dialog from "../kit/Dialog";
import Icon from "../kit/Icon";

/**
 * Stoffklassen zum Nachschlagen. Die Auswahl hält der Aufrufer. Liegt schon
 * eine Zeichnung auf der Fläche, fragt der Dialog, bevor das Beispiel sie ersetzt.
 */
export default function SubstanceClasses({ selected, hasDrawing, onSelect, onOpen }) {
  const [asking, setAsking] = useState(false);
  const substance = SUBSTANCE_CLASSES.find((item) => item.id === selected) ?? null;
  const openInBuilder = () => onOpen(boardFromSketch(substance.example.sketch));

  return (
    <div>
      {!substance && <p className="mb-5 max-w-prose text-lead text-mute">Wähle eine Stoffklasse. Dann siehst du, woran du sie erkennst, wie man sie benennt und wie sie reagiert.</p>}
      <div role="group" aria-label="Stoffklasse wählen" className="flex flex-wrap gap-1">
        {SUBSTANCE_CLASSES.map((item) => (
          <button key={item.id} type="button" className="chip" aria-pressed={item.id === selected} onClick={() => onSelect(item.id)}>
            {item.name}
          </button>
        ))}
      </div>
      <p className="sr-only" role="status">
        {substance && <span key={substance.id}>{substance.name} gewählt.</span>}
      </p>
      {substance && (
        <section key={substance.id} aria-labelledby="substance-title" className="mt-8">
          <h2 id="substance-title" className="title">
            {substance.name}
          </h2>
          <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] md:gap-x-10">
            <dl className="grid gap-5">
              <div>
                <dt className="text-caption text-mute">Funktionelle Gruppe</dt>
                <dd className="font-[650]">{substance.pattern}</dd>
                <dd className="text-mute">{substance.group}</dd>
              </div>
              <div>
                <dt className="text-caption text-mute">Benennung</dt>
                <dd>{substance.naming}</dd>
              </div>
              <div>
                <dt className="text-caption text-mute">Eigenschaften</dt>
                <dd>{substance.traits}</dd>
              </div>
              <div>
                <dt className="text-caption text-mute">Typische Reaktionen</dt>
                <dd>
                  <ul className="list-disc pl-5 grid gap-1.5">
                    {substance.reactions.map((reaction) => (
                      <li key={reaction}>{reaction}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
            <figure>
              <CutOut challenge={{ target_smiles: substance.example.smiles }} state="done" width={300} height={190} maxScale={0.62} depth={6} className="w-full" />
              <figcaption className="text-caption text-mute">Beispiel: {substance.example.name}</figcaption>
            </figure>
          </div>
          <button
            type="button"
            className="btn btn-core mt-8"
            onClick={() => (hasDrawing ? setAsking(true) : openInBuilder())}
          >
            Im Baukasten öffnen
            <Icon name="arrow-right" />
          </button>
        </section>
      )}
      <Dialog open={asking} onClose={() => setAsking(false)} labelledBy="replace-title">
        <h2 id="replace-title" className="title">
          Zeichnung ersetzen?
        </h2>
        <p className="mt-2 text-lead text-mute">Die Zeichnung ist dann weg. Das lässt sich nicht zurückholen.</p>
        <div className="mt-8 grid gap-2 sm:grid-cols-2">
          <button type="button" className="btn-quiet sm:order-first" data-autofocus onClick={() => setAsking(false)}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setAsking(false);
              openInBuilder();
            }}
          >
            Zeichnung ersetzen
          </button>
        </div>
      </Dialog>
    </div>
  );
}
