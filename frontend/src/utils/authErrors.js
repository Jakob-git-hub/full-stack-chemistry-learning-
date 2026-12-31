import { isConnectionError } from "./network";

// Appwrite antwortet auf Englisch. Die häufigen Fälle sagen wir auf Deutsch und mit Ausweg.
const KNOWN = {
  user_invalid_credentials: "E-Mail oder Passwort stimmt nicht.",
  user_already_exists: "Zu dieser E-Mail gibt es schon einen Account. Melde dich damit an.",
  user_email_already_exists: "Zu dieser E-Mail gibt es schon einen Account. Melde dich damit an.",
  user_blocked: "Dieser Account ist gesperrt.",
  user_password_reset_required: "Du brauchst ein neues Passwort. Setze es über „Passwort vergessen?“ zurück.",
  password_pwned: "Dieses Passwort ist aus einem Datenleck bekannt. Nimm ein anderes.",
  password_recently_used: "Dieses Passwort hattest du schon. Nimm ein anderes.",
  password_personal_data: "Das Passwort darf weder deinen Namen noch deine E-Mail enthalten.",
  general_argument_invalid: "Prüfe deine E-Mail-Adresse und dein Passwort.",
  general_rate_limit_exceeded: "Zu viele Versuche. Warte kurz und probiere es noch mal.",
};

export function explainAuthError(err, fallback) {
  if (KNOWN[err?.type]) return KNOWN[err.type];
  if (isConnectionError(err)) return "Keine Verbindung zum Server. Prüfe dein Internet und versuche es noch mal.";
  // Was Appwrite sonst meldet, ist englisch und technisch.
  if (err?.type || err?.code >= 500) return fallback;
  return err?.message || fallback;
}
