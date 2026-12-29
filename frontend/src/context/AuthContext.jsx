import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { Account, ID } from "appwrite";
import { client, tracking } from "../services/appwrite";
import { RECOVERY_PATH } from "../utils/recoveryLink";

// ---------------------------------------------------------------------------
// Auth Context
// ---------------------------------------------------------------------------
const AuthContext = createContext(null);

// Appwrite lehnt das Erstellen einer zweiten Session ab, solange eine aktiv ist.
const isSessionActiveError = (err) => {
  const message = (err?.message || "").toLowerCase();
  return (
    err?.type === "user_session_already_exists" ||
    (message.includes("session") &&
      (message.includes("active") ||
        message.includes("already") ||
        message.includes("prohibited")))
  );
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Prüfe ob Appwrite konfiguriert ist (Project ID gesetzt)
  const isAppwriteConfigured = client.config.project && client.config.project !== "";

  const account = useMemo(
    () => (isAppwriteConfigured ? new Account(client) : null),
    [isAppwriteConfigured]
  );

  // -------------------------------------------------------------------------
  // Aktuellen User prüfen (Session)
  // -------------------------------------------------------------------------
  const checkSession = useCallback(async () => {
    if (!isAppwriteConfigured || !account) {
      // Demo-Modus: Kein Appwrite konfiguriert
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const currentUser = await account.get();
      setUser(currentUser);
    } catch (err) {
      // Keine Session - User ist nicht eingeloggt
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [account, isAppwriteConfigured]);

  useEffect(() => {
    const timer = setTimeout(() => checkSession(), 0);
    return () => clearTimeout(timer);
  }, [checkSession]);

  // -------------------------------------------------------------------------
  // Registrierung
  // -------------------------------------------------------------------------
  const register = async (email, password, name) => {
    setError(null);
    if (!isAppwriteConfigured || !account) {
      const err = new Error(
        "Appwrite ist nicht konfiguriert. Registrierung ist im Demo-Modus nicht verfügbar."
      );
      setError(err.message);
      throw err;
    }
    try {
      const newUser = await account.create(ID.unique(), email, password, name);
      // Automatisch einloggen nach Registrierung
      await login(email, password);

      // Das Profil legt das Backend an, sobald der UserProfileContext es lädt.
      tracking?.track("signup_completed", { props: { method: "email" } });

      return newUser;
    } catch (err) {
      setError(err.message || "Registrierung fehlgeschlagen");
      throw err;
    }
  };

  // -------------------------------------------------------------------------
  // Login
  // -------------------------------------------------------------------------
  const login = async (email, password) => {
    setError(null);
    if (!isAppwriteConfigured || !account) {
      const err = new Error(
        "Appwrite ist nicht konfiguriert. Login ist im Demo-Modus nicht verfügbar."
      );
      setError(err.message);
      throw err;
    }
    try {
      try {
        await account.createEmailPasswordSession({ email, password });
      } catch (createErr) {
        // Ist bereits eine Session aktiv (z. B. normaler User, der sich als Admin einloggt),
        // bestehende Session beenden und den Login einmalig wiederholen.
        if (!isSessionActiveError(createErr)) throw createErr;
        try {
          await account.deleteSession("current");
        } catch (deleteErr) {
          console.warn("Vorhandene Session konnte nicht beendet werden:", deleteErr);
        }
        await account.createEmailPasswordSession({ email, password });
      }
      const currentUser = await account.get();
      setUser(currentUser);
      return currentUser;
    } catch (err) {
      setError(err.message || "Login fehlgeschlagen");
      throw err;
    }
  };

  // -------------------------------------------------------------------------
  // Logout
  // -------------------------------------------------------------------------
  const logout = async () => {
    try {
      await account.deleteSession("current");
      setUser(null);
    } catch (err) {
      console.error("Logout error:", err);
      setUser(null);
    }
  };

  // -------------------------------------------------------------------------
  // Passwort zurücksetzen (E-Mail senden)
  // -------------------------------------------------------------------------
  const requestPasswordReset = async (email) => {
    setError(null);
    try {
      if (!account) throw new Error("Im Demo-Modus gibt es keine Accounts.");
      await account.createRecovery({ email, url: `${window.location.origin}${RECOVERY_PATH}` });
    } catch (err) {
      // Nicht verraten, ob es zu einer E-Mail einen Account gibt.
      if (err?.type === "user_not_found") return;
      setError(err.message || "Fehler beim Senden der Reset-E-Mail");
      throw err;
    }
  };

  // -------------------------------------------------------------------------
  // Passwort zurücksetzen (mit Token)
  // -------------------------------------------------------------------------
  const resetPassword = async (userId, secret, password) => {
    setError(null);
    try {
      if (!account) throw new Error("Im Demo-Modus gibt es keine Accounts.");
      await account.updateRecovery({ userId, secret, password });
    } catch (err) {
      setError(err.message || "Passwort-Reset fehlgeschlagen");
      throw err;
    }
  };

  // -------------------------------------------------------------------------
  // E-Mail verifizieren
  // -------------------------------------------------------------------------
  const sendVerificationEmail = async () => {
    if (!user) return;
    try {
      await account.createVerification(`${window.location.origin}/verify-email`);
    } catch (err) {
      setError(err.message || "Verifizierungs-E-Mail konnte nicht gesendet werden");
      throw err;
    }
  };

  const value = {
    user,
    loading,
    error,
    register,
    login,
    logout,
    requestPasswordReset,
    resetPassword,
    sendVerificationEmail,
    checkSession,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth muss innerhalb eines AuthProvider verwendet werden");
  }
  return context;
}