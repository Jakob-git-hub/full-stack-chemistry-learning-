import { lazy, useState } from "react";

// lazy() merkt sich einen Fehler für immer. Vor einem neuen Versuch muss es deshalb neu anfangen.
const failures = new Set();
export function forgetFailures() {
  failures.forEach((reset) => reset());
  failures.clear();
}

/**
 * lazy() mit Vorladen. Ist der Code schon da, rendert die Ansicht sofort und
 * ohne Ladezustand; sonst würde der Übergang den Ladebildschirm mitfilmen.
 */
export default function lazyView(load) {
  let Loaded = null;
  const preload = () =>
    load().then((module) => {
      Loaded = module.default;
      return module;
    });
  const create = () =>
    lazy(() =>
      preload().catch((err) => {
        failures.add(() => {
          Lazy = create();
        });
        throw err;
      })
    );
  let Lazy = create();

  function View(props) {
    const [Component] = useState(() => Loaded ?? Lazy);
    return <Component {...props} />;
  }
  View.preload = preload;
  View.isReady = () => Loaded !== null;
  return View;
}
