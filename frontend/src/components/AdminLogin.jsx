import { useState } from "react";

// ---------------------------------------------------------------------------
// Admin-Login über Backend-API-Key.
// Die Anmeldedaten (ADMIN_API_KEY) werden vom Nutzer eingegeben und gegen
// das Backend (GET /admin/verify) verifiziert. Es werden keine
// Anmeldedaten im Quellcode hinterlegt. Ist kein Backend konfiguriert,
// bleibt der Admin-Zugriff gesperrt (fail closed).
// ---------------------------------------------------------------------------
const BACKEND_API_URL = import.meta.env.VITE_BACKEND_API_URL;

export default function AdminLogin({ onSuccess, onBack }) {
  const [apiKey, setApiKey] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!BACKEND_API_URL) {
      setError(
        "Admin-Zugriff nicht verfügbar: VITE_BACKEND_API_URL ist nicht konfiguriert."
      );
      return;
    }
    if (!apiKey.trim()) {
      setError("Bitte einen Admin-API-Key eingeben.");
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`${BACKEND_API_URL}/admin/verify`, {
        method: "GET",
        headers: {
          "x-admin-api-key": apiKey.trim(),
        },
      });
      if (response.ok) {
        onSuccess();
      } else if (response.status === 401) {
        setError("Ungültiger Admin-API-Key.");
        setIsLoading(false);
      } else {
        setError(`Admin-Anmeldung fehlgeschlagen (${response.status}).`);
        setIsLoading(false);
      }
    } catch (err) {
      setError("Backend nicht erreichbar. Bitte später erneut versuchen.");
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl shadow-xl border border-gray-100 p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-500 flex items-center justify-center text-white font-bold text-2xl mx-auto mb-4 shadow-lg">
            🔐
          </div>
          <h1 className="text-2xl font-bold text-gray-800">Admin-Login</h1>
          <p className="text-gray-500 mt-2">Zugang zum Admin-Dashboard</p>
        </div>

        {!BACKEND_API_URL && (
          <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
            ⚠️ Admin-Zugriff ist deaktiviert, weil kein Backend-URL
            (VITE_BACKEND_API_URL) konfiguriert ist.
          </div>
        )}

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="adminApiKey" className="block text-sm font-medium text-gray-700 mb-1">
              Admin-API-Key
            </label>
            <input
              type="password"
              id="adminApiKey"
              name="apiKey"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none transition"
              placeholder="••••••••"
              disabled={isLoading || !BACKEND_API_URL}
            />
            <p className="text-xs text-gray-500 mt-1">
              Der Key wird gegen das Backend verifiziert; er wird nicht im
              Quellcode gespeichert.
            </p>
          </div>

          <button
            type="submit"
            disabled={isLoading || !BACKEND_API_URL || !apiKey.trim()}
            className="w-full py-3.5 rounded-xl font-bold text-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-lg"
          >
            {isLoading ? "Prüfe Key…" : "Admin-Zugang freischalten"}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={onBack}
            className="text-gray-500 hover:text-gray-700 text-sm font-medium flex items-center gap-1"
          >
            ← Zurück zur App
          </button>
        </div>
      </div>
    </div>
  );
}
