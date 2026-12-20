import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { verifyAdminAccess } from "../services/lessonGenerator";

export default function AdminLogin({ onSuccess, onBack }) {
  const { login, logout } = useAuth();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);
    try {
      await login(formData.email, formData.password);
      const authorized = await verifyAdminAccess();
      if (!authorized) {
        // Nicht-Admins dürfen keine angemeldete Session hinterlassen.
        await logout();
        throw new Error("Dieses Appwrite-Konto hat keinen Admin-Zugang.");
      }
      onSuccess();
    } catch (err) {
      setError(
        err.message || "Anmeldung fehlgeschlagen oder kein Admin-Zugang vorhanden."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)] flex items-center justify-center p-6">
      <div className="chemvibe-slide rounded-[var(--chemvibe-radius-lg)] shadow-[var(--chemvibe-shadow)] border border-[var(--chemvibe-border)] p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-[var(--chemvibe-radius-lg)] bg-gradient-to-br from-[var(--chemvibe-rose)] via-[var(--chemvibe-indigo)] to-[var(--chemvibe-emerald)] flex items-center justify-center text-white font-bold text-2xl mx-auto mb-4 shadow-[var(--chemvibe-shadow)]" aria-hidden="true">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-[var(--chemvibe-ink)] chemvibe-serif">Admin-Login</h1>
          <p className="text-[var(--chemvibe-muted)] mt-2">
            Melde dich mit deinem freigeschalteten Appwrite-Admin-Konto an.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-6 p-4 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-rose-soft)] bg-[var(--chemvibe-rose-soft)] text-[var(--chemvibe-rose)] text-sm flex items-center gap-2"
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.188 3 1.732 3z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="adminEmail" className="block text-sm font-medium text-[var(--chemvibe-ink-secondary)] mb-1">
              E-Mail
            </label>
            <input
              type="email"
              id="adminEmail"
              name="email"
              value={formData.email}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, email: e.target.value }))
              }
              required
              autoComplete="email"
              className="w-full px-4 py-3 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-4 focus:ring-[var(--chemvibe-indigo-soft)] focus:outline-none transition"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label htmlFor="adminPassword" className="block text-sm font-medium text-[var(--chemvibe-ink-secondary)] mb-1">
              Passwort
            </label>
            <input
              type="password"
              id="adminPassword"
              name="password"
              value={formData.password}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, password: e.target.value }))
              }
              required
              autoComplete="current-password"
              className="w-full px-4 py-3 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-4 focus:ring-[var(--chemvibe-indigo-soft)] focus:outline-none transition"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 rounded-[var(--chemvibe-radius)] font-bold text-lg bg-[var(--chemvibe-indigo)] text-white hover:bg-[var(--chemvibe-indigo)]/90 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-sm shadow-[var(--chemvibe-shadow)]"
          >
            {isLoading ? "Anmelden..." : "Admin-Anmeldung"}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={onBack}
            className="text-[var(--chemvibe-muted)] hover:text-[var(--chemvibe-ink)] text-sm font-medium flex items-center gap-1"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Zurück zur App
          </button>
        </div>
      </div>
    </div>
  );
}
