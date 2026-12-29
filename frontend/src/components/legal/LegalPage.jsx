import { useEffect } from "react";
import Logo from "../kit/Logo";
import Footer from "./Footer";
import Imprint from "./Imprint";
import Privacy from "./Privacy";

const PAGES = {
  impressum: { title: "Impressum", Page: Imprint },
  datenschutz: { title: "Datenschutz", Page: Privacy },
};

/** Eigenständig, ohne Anmeldung und Profil: So sind die Seiten auch erreichbar, wenn der Server nicht antwortet. */
export default function LegalPage({ page }) {
  const { title, Page } = PAGES[page];
  useEffect(() => {
    document.title = `${title} – ChemVibe`;
  }, [title]);
  return (
    <>
      <header className="mx-auto flex h-[var(--bar)] max-w-page items-center px-5 sm:px-8">
        <a href="/" aria-label="ChemVibe, zur Startseite" className="-ml-1 flex min-h-[44px] items-center rounded-control px-1">
          <Logo />
        </a>
      </header>
      <main className="mx-auto max-w-page px-5 pt-6 sm:px-8 md:pt-10">
        <div className="max-w-[68ch]">
          <Page />
        </div>
      </main>
      <Footer />
    </>
  );
}
