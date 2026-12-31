import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { verifyAdminAccess } from "../services/lessonGenerator";
import { explainAuthError } from "../utils/authErrors";
import { Field, FormError } from "./kit/Fields";
import Icon from "./kit/Icon";

export default function AdminLogin({ onSuccess, onBack }) {
  const { login, logout } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = (name) => ({
    name,
    value: form[name],
    required: true,
    onChange: (event) => {
      setForm((last) => ({ ...last, [name]: event.target.value }));
      setError("");
    },
  });

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(form.email, form.password);
      const authorized = await verifyAdminAccess();
      if (!authorized) {
        // Nicht-Admins dürfen keine angemeldete Session hinterlassen.
        await logout().catch(() => {});
        throw new Error("Dieses Appwrite-Konto hat keinen Admin-Zugang.");
      }
      onSuccess();
    } catch (err) {
      setError(explainAuthError(err, "Anmeldung fehlgeschlagen oder kein Admin-Zugang vorhanden."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-16 sm:px-8">
      <div className="flex h-[var(--bar)] items-center">
        <button type="button" className="btn-quiet -ml-3" onClick={onBack}>
          <Icon name="arrow-left" />
          Zurück zur App
        </button>
      </div>
      <h1 className="display mt-4 [--display:clamp(2rem,6vw,2.5rem)]">Admin-Login</h1>
      <p className="mt-2 text-lead text-mute">Mit einem Account, der für die Redaktion freigeschaltet ist.</p>
      <form onSubmit={submit} className="mt-8 grid gap-5">
        <Field label="E-Mail" type="email" autoComplete="email" {...field("email")} />
        <Field label="Passwort" type="password" autoComplete="current-password" {...field("password")} />
        <FormError>{error}</FormError>
        <button type="submit" disabled={busy} className="btn btn-lg btn-core mt-1 w-full">
          {busy ? "Melde an …" : "Admin-Anmeldung"}
        </button>
      </form>
    </main>
  );
}
