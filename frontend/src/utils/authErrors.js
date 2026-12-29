// Appwrite antwortet auf Englisch. Die häufigen Fälle sagen wir auf Deutsch und mit Ausweg.
const KNOWN = {
  user_invalid_credentials: "E-Mail oder Passwort stimmt nicht.",
  user_already_exists: "Zu dieser E-Mail gibt es schon einen Account. Melde dich damit an.",
  user_email_already_exists: "Zu dieser E-Mail gibt es schon einen Account. Melde dich damit an.",
  user_blocked: "Dieser Account ist gesperrt.",
  general_rate_limit_exceeded: "Zu viele Versuche. Warte kurz und probiere es noch mal.",
};

export function explainAuthError(err, fallback) {
  if (KNOWN[err?.type]) return KNOWN[err.type];
  if (/failed to fetch|load failed|networkerror/i.test(err?.message ?? "")) return "Keine Verbindung zum Server. Prüfe dein Internet und versuche es noch mal.";
  return err?.message || fallback;
}
