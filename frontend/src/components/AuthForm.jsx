import { useState } from "react";
import { useAuth } from "../context/AuthContext";

// ---------------------------------------------------------------------------
// Auth Form Component (Login / Register)
// ---------------------------------------------------------------------------
export default function AuthForm({ mode = "login", onSuccess, onBack }) {
  const { login, register, error: authError } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    name: "",
    confirmPassword: "",
  });

  const isRegister = mode === "register";
  const isDemoMode = !import.meta.env.VITE_APPWRITE_PROJECT_ID;

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (isRegister) {
      if (formData.password !== formData.confirmPassword) {
        setFormError("Passwörter stimmen nicht überein");
        return;
      }
      if (formData.password.length < 8) {
        setFormError("Passwort muss mindestens 8 Zeichen haben");
        return;
      }
      if (!formData.name.trim()) {
        setFormError("Name ist erforderlich");
        return;
      }
    }

    setIsLoading(true);
    try {
      if (isRegister) {
        await register(formData.email, formData.password, formData.name);
      } else {
        await login(formData.email, formData.password);
      }
      if (onSuccess) onSuccess();
    } catch (err) {
      setFormError(err.message || "Fehler bei der Anmeldung");
    } finally {
      setIsLoading(false);
    }
  };

  const switchMode = () => {
    setFormError("");
    if (onSuccess) onSuccess("switch");
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Card */}
      <div className="chemvibe-page p-8">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-[var(--chemvibe-radius)] flex items-center justify-center text-white font-bold text-2xl mx-auto mb-4 bg-gradient-to-br from-[var(--chemvibe-rose)] to-[var(--chemvibe-amber)]">
            C
          </div>
          <h2 className="font-serif text-fluid-xl text-[var(--chemvibe-ink)]">
            {isRegister ? "Account erstellen" : "Willkommen zurück"}
          </h2>
          <p className="text-[var(--chemvibe-ink-secondary)] mt-2">
            {isRegister
              ? "Starte deine Reise in die Organische Chemie"
              : "Melde dich an, um deinen Fortschritt zu speichern"}
          </p>
        </div>

        {/* Error Messages */}
        {(authError || formError) && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-6 p-4 rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-rose-soft)] bg-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)] text-sm flex items-center gap-2"
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.188 3 1.732 3z" />
            </svg>
            <span>{formError || authError}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {isRegister && (
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-[var(--chemvibe-ink-secondary)] mb-1">
                Name
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                autoComplete="name"
                className="w-full px-4 py-3 rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-border)] focus:border-[var(--chemvibe-indigo)] focus:ring-2 focus:ring-[var(--chemvibe-indigo-soft)] focus:outline-none transition text-[var(--chemvibe-ink)] placeholder-[var(--chemvibe-muted)]"
                placeholder="Dein Name"
              />
            </div>
          )}

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-[var(--chemvibe-ink-secondary)] mb-1">
              E-Mail
            </label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
              autoComplete="email"
              className="w-full px-4 py-3 rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-border)] focus:border-[var(--chemvibe-indigo)] focus:ring-2 focus:ring-[var(--chemvibe-indigo-soft)] focus:outline-none transition text-[var(--chemvibe-ink)] placeholder-[var(--chemvibe-muted)]"
              placeholder="deine@email.de"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-[var(--chemvibe-ink-secondary)] mb-1">
              Passwort
            </label>
            <input
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
              minLength={isRegister ? 8 : undefined}
              autoComplete={isRegister ? "new-password" : "current-password"}
              className="w-full px-4 py-3 rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-border)] focus:border-[var(--chemvibe-indigo)] focus:ring-2 focus:ring-[var(--chemvibe-indigo-soft)] focus:outline-none transition text-[var(--chemvibe-ink)] placeholder-[var(--chemvibe-muted)]"
              placeholder="••••••••"
            />
          </div>

          {isRegister && (
            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-[var(--chemvibe-ink-secondary)] mb-1">
                Passwort bestätigen
              </label>
              <input
                type="password"
                id="confirmPassword"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
                autoComplete="new-password"
                className="w-full px-4 py-3 rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-border)] focus:border-[var(--chemvibe-indigo)] focus:ring-2 focus:ring-[var(--chemvibe-indigo-soft)] focus:outline-none transition text-[var(--chemvibe-ink)] placeholder-[var(--chemvibe-muted)]"
                placeholder="••••••••"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 rounded-[var(--chemvibe-radius)] font-bold text-lg bg-[var(--chemvibe-indigo)] text-white hover:bg-[var(--chemvibe-indigo)]/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors btn-press"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                {isRegister ? "Erstelle Account..." : "Melde an..."}
              </span>
            ) : (
              isRegister ? "Account erstellen" : "Anmelden"
            )}
          </button>
        </form>

        {/* Switch Mode */}
        <div className="mt-6 text-center text-[var(--chemvibe-ink-secondary)]">
          {isRegister ? (
            <>
              Schon einen Account?{" "}
              <button
                type="button"
                onClick={switchMode}
                className="text-[var(--chemvibe-indigo)] font-semibold hover:opacity-80 transition-opacity"
              >
                Anmelden
              </button>
            </>
          ) : (
            <>
              Noch keinen Account?{" "}
              <button
                type="button"
                onClick={switchMode}
                className="text-[var(--chemvibe-indigo)] font-semibold hover:opacity-80 transition-opacity"
              >
                Registrieren
              </button>
            </>
          )}
        </div>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mt-4 w-full py-2 text-sm font-semibold text-[var(--chemvibe-ink-secondary)] hover:text-[var(--chemvibe-ink)] transition-colors"
          >
            Zurück
          </button>
        )}

        {/* Demo Hint */}
        {isDemoMode && (
          <div className="mt-6 p-3 rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-amber-soft)] bg-[var(--chemvibe-amber-soft)] text-[var(--chemvibe-amber)] text-xs text-center flex items-center justify-center gap-2">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 012-2h2a2 2 0 012 2v6m0 0H5a2 2 0 01-2-2V6a2 2 0 012-2h2a2 2 0 012 2v2m2-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2z" />
            </svg>
            Demo-Modus: Die App funktioniert auch ohne Login mit lokalen Daten.
          </div>
        )}
      </div>
    </div>
  );
}