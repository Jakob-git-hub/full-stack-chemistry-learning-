import { OPERATOR } from "../../data/operator";

/** Fehlt eine Angabe, bleibt die Lücke sichtbar, statt still zu verschwinden. */
export function Gap({ children }) {
  return <mark className="rounded-tag bg-core px-1.5 font-[650] text-core-ink">[Fehlt noch: {children}]</mark>;
}

export function Section({ title, children }) {
  return (
    <section className="mt-10 grid gap-3">
      <h2 className="title">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }) {
  return <ul className="grid list-disc gap-2 pl-5">{children}</ul>;
}

export function Email() {
  if (!OPERATOR.email) return <Gap>E-Mail-Adresse</Gap>;
  return <a className="link" href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>;
}

/** Name und Anschrift, untereinander. */
export function Operator() {
  return (
    <address className="not-italic">
      {OPERATOR.name ?? <Gap>vollständiger Name</Gap>}
      {OPERATOR.address ? (
        OPERATOR.address.map((line) => <span key={line} className="block">{line}</span>)
      ) : (
        <span className="mt-1 block"><Gap>Anschrift</Gap></span>
      )}
    </address>
  );
}
