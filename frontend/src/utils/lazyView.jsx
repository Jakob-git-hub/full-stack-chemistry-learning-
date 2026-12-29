import { lazy, useState } from "react";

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
  const Lazy = lazy(preload);

  function View(props) {
    const [Component] = useState(() => Loaded ?? Lazy);
    return <Component {...props} />;
  }
  View.preload = preload;
  View.isReady = () => Loaded !== null;
  return View;
}
