/** Rechtliches am Seitenende. Echte Links: Die Seiten haben eigene Adressen und gehen ohne Anmeldung. */
export default function Footer() {
  return (
    <footer className="mx-auto max-w-page px-5 pb-6 pt-10 sm:px-8">
      <nav aria-label="Rechtliches" className="flex flex-wrap gap-x-6 text-caption text-mute">
        <a href="/impressum" className="link inline-flex min-h-[44px] items-center">Impressum</a>
        <a href="/datenschutz" className="link inline-flex min-h-[44px] items-center">Datenschutz</a>
      </nav>
    </footer>
  );
}
