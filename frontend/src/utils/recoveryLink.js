// ---------------------------------------------------------------------------
// Der Link aus der „Passwort zurücksetzen“-E-Mail: /reset-password?userId=…&secret=…
// Das Geheimnis verschwindet sofort aus der Adresse, noch bevor die Statistik
// startet. Sonst stünde es im Verlauf und in den gemessenen Seitenaufrufen.
// ---------------------------------------------------------------------------
export const RECOVERY_PATH = "/reset-password";

function takeRecoveryLink() {
  const { pathname, search } = window.location;
  if (pathname.replace(/\/$/, "") !== RECOVERY_PATH) return null;
  const params = new URLSearchParams(search);
  window.history.replaceState(null, "", "/");
  return { userId: params.get("userId"), secret: params.get("secret") };
}

/** { userId, secret } nach einem Klick in der E-Mail, sonst null. */
export const recoveryLink = takeRecoveryLink();
