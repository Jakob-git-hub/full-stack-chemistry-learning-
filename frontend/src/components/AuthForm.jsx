import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { client } from "../services/appwrite";
import { explainAuthError } from "../utils/authErrors";
import { Field, FormError } from "./kit/Fields";

const EMPTY = { email: "", password: "", name: "", confirmPassword: "" };

/** Anmelden und Registrieren. Den Wechsel dazwischen übernimmt die App über onSuccess("switch"). */
export default function AuthForm({ mode = "login", onSuccess, onAdmin, onForgot }) {
  const { login, register } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY);
  const joining = mode === "register";
  const demo = !client?.config?.project;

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
    if (joining) {
      if (form.password !== form.confirmPassword) return setError("Passwörter stimmen nicht überein");
      if (form.password.length < 8) return setError("Passwort muss mindestens 8 Zeichen haben");
      if (!form.name.trim()) return setError("Name ist erforderlich");
    }
    setError("");
    setBusy(true);
    try {
      if (joining) await register(form.email, form.password, form.name);
      else await login(form.email, form.password);
      onSuccess?.();
    } catch (err) {
      setError(explainAuthError(err, "Das hat nicht geklappt. Versuche es noch mal."));
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-16 pt-6 sm:px-8 md:pt-12">
      <h1 className="display [--display:clamp(2rem,6vw,2.5rem)]">{joining ? "Account erstellen" : "Willkommen zurück"}</h1>
      <p className="mt-2 text-lead text-mute">{joining ? "Dann bleibt dein Fortschritt gespeichert." : "Melde dich an und lern weiter."}</p>

      <form onSubmit={submit} className="mt-8 grid gap-5">
        {joining && <Field label="Name" type="text" autoComplete="name" {...field("name")} />}
        <Field label="E-Mail" type="email" autoComplete="email" {...field("email")} />
        <Field label="Passwort" type="password" autoComplete={joining ? "new-password" : "current-password"} {...field("password")} />
        {joining && <Field label="Passwort bestätigen" type="password" autoComplete="new-password" {...field("confirmPassword")} />}
        <FormError>{error}</FormError>
        <button type="submit" disabled={busy} className="btn btn-lg btn-core mt-1 w-full">
          {joining ? (busy ? "Erstelle Account …" : "Account erstellen") : busy ? "Melde an …" : "Anmelden"}
        </button>
        {joining && (
          <p className="text-caption text-mute">
            Was wir speichern und warum, steht in der{" "}
            <a href="/datenschutz" target="_blank" rel="noopener" className="link">Datenschutzerklärung</a>.
          </p>
        )}
      </form>

      {!joining && onForgot && (
        <button type="button" className="link mt-4 min-h-[44px] text-ink" onClick={() => onForgot(form.email)}>
          Passwort vergessen?
        </button>
      )}
      <p className={joining || !onForgot ? "mt-6 text-mute" : "text-mute"}>
        {joining ? "Schon einen Account?" : "Noch keinen Account?"}{" "}
        <button
          type="button"
          className="link min-h-[44px] text-ink"
          onClick={() => {
            setError("");
            onSuccess?.("switch");
          }}
        >
          {joining ? "Anmelden" : "Registrieren"}
        </button>
      </p>
      {!joining && onAdmin && (
        <button type="button" className="link min-h-[44px] text-mute" onClick={onAdmin}>
          Zum Admin-Bereich
        </button>
      )}
      {demo && (
        <p className="mt-4 text-caption text-mute">
          Diese Demo läuft ohne Server. Anmelden geht hier nicht, dein Fortschritt bleibt in diesem Browser.
        </p>
      )}
    </div>
  );
}
