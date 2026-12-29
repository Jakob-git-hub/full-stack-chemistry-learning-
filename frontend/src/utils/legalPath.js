const PATHS = { "/impressum": "impressum", "/datenschutz": "datenschutz" };

/** Welche Rechtsseite zur Adresse gehört, sonst null. */
export default function legalPath(pathname) {
  return PATHS[pathname.toLowerCase().replace(/\/+$/, "")] ?? null;
}
