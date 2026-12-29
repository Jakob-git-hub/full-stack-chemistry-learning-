// Angaben zum Betreiber für Impressum und Datenschutzerklärung.
// Das Repository ist öffentlich: Name und Anschrift stehen deshalb nie im Code,
// sondern in den Umgebungsvariablen der Appwrite-Site. Fehlt eine, zeigt die
// Seite an der Stelle eine markierte Lücke.
const read = (value) => (value ?? "").trim() || null;

export const OPERATOR = {
  name: read(import.meta.env.VITE_LEGAL_NAME),
  // Zeilen mit | getrennt: "Musterweg 1|12345 Musterstadt"
  address: read(import.meta.env.VITE_LEGAL_ADDRESS)?.split("|").map((line) => line.trim()) ?? null,
  email: read(import.meta.env.VITE_LEGAL_EMAIL),
  phone: read(import.meta.env.VITE_LEGAL_PHONE), // freiwillig
  authority: read(import.meta.env.VITE_LEGAL_AUTHORITY), // zuständige Datenschutz-Aufsichtsbehörde
};
