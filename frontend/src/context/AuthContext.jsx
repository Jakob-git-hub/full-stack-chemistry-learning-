import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { Account, ID, Permission, Query, Role } from "appwrite";
import { client, databases, APPWRITE_CONFIG, tracking } from "../services/appwrite";
import { createProfileDocument } from "../services/profileData";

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

      // Erstelle Benutzerprofil in der user_profiles Collection. Vorher
      // prüfen, ob bereits ein Profil existiert (loadProfile während des
      // Logins kann bereits eines anlegen), um Duplikate zu vermeiden
      // (Issue #127).
      const existing = await databases.listDocuments(
        APPWRITE_CONFIG.DATABASE_ID,
        APPWRITE_CONFIG.PROFILES_COLLECTION_ID,
        [Query.equal("user_id", newUser.$id)]
      );
      if (existing.documents.length === 0) {
        try {
          await databases.createDocument(
            APPWRITE_CONFIG.DATABASE_ID,
            APPWRITE_CONFIG.PROFILES_COLLECTION_ID,
            ID.unique(),
            createProfileDocument(newUser.$id),
            [
              Permission.read(Role.user(newUser.$id)),
              Permission.update(Role.user(newUser.$id)),
              Permission.delete(Role.user(newUser.$id)),
            ]
          );
        } catch (profileErr) {
          console.warn("Konnte Benutzerprofil nicht erstellen:", profileErr);
        }
      }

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
      await account.createRecovery(email, `${window.location.origin}/reset-password`);
    } catch (err) {
      setError(err.message || "Fehler beim Senden der Reset-E-Mail");
      throw err;
    }
  };

  // -------------------------------------------------------------------------
  // Passwort zurücksetzen (mit Token)
  // -------------------------------------------------------------------------
  const resetPassword = async (userId, secret, password, passwordAgain) => {
    setError(null);
    try {
      await account.updateRecovery(userId, secret, password, passwordAgain);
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