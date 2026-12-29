import { OPERATOR } from "../../data/operator";
import { Email, Operator, Section } from "./parts";

export default function Imprint() {
  return (
    <>
      <h1 className="display [--display:clamp(2rem,6vw,3rem)]">Impressum</h1>
      <Section title="Anbieter">
        <p>Angaben nach § 5 DDG und § 18 Abs. 1 MStV:</p>
        <Operator />
      </Section>
      <Section title="Kontakt">
        <p>
          E-Mail: <Email />
          {OPERATOR.phone && <span className="block">Telefon: {OPERATOR.phone}</span>}
        </p>
      </Section>
    </>
  );
}
