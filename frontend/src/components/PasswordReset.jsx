import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { client } from "../services/appwrite";
import { explainAuthError } from "../utils/authErrors";
import { Field, FormError } from "./kit/Fields";

const FAILED = "Das hat nicht geklappt. Versuche es noch mal.";

function Page({ title, lead, children }) {
  return (
    <div className="mx-auto w-full max-w-md px-5 pb-16 pt-6 sm:px-8 md:pt-12">
      <h1 className="display [--display:clamp(2rem,6vw,2.5rem)]">{title}</h1>
      <p role="status" className="mt-2 text-lead text-mute">{lead}</p>
      {children}
    </div>
  );
}

/** Schritt 1: Link per E-Mail anfordern. */
function RequestLink({ email: initialEmail = "", onLogin }) {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [state, setState] = useState("ready"); // ready | busy | sent
  const [error, setError] = useState("");
  const demo = !client?.config?.project;

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setState("busy");
    try {
      await requestPasswordReset(email);
      setState("sent");
    } catch (err) {
      setError(explainAuthError(err, FAILED));
      setState("ready");
    }
  };

  if (state === "sent") {
    return (
      <Page title="Schau in dein Postfach" lead={`Wenn es zu ${email} einen Account gibt, ist ein Link unterwegs. Er gilt eine Stunde.`}>
        <p className="mt-4 text-mute">Nichts da? Sieh im Spam-Ordner nach oder prüfe die Adresse.</p>
        <button type="button" className="btn btn-lg btn-core mt-8 w-full" onClick={onLogin}>Zur Anmeldung</button>
        <button type="button" className="link mt-4 min-h-[44px] text-ink" onClick={() => setState("ready")}>Andere Adresse versuchen</button>
      </Page>
    );
  }

  return (
    <Page title="Passwort vergessen?" lead="Wir schicken dir einen Link, mit dem du ein neues setzt.">
      <form onSubmit={submit} className="mt-8 grid gap-5">
        <Field
          label="E-Mail"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError("");
          }}
        />
        <FormError>{error}</FormError>
        <button type="submit" disabled={state === "busy" || demo} className="btn btn-lg btn-core mt-1 w-full">
          {state === "busy" ? "Sende Link …" : "Link schicken"}
        </button>
      </form>
      <button type="button" className="link mt-4 min-h-[44px] text-ink" onClick={onLogin}>Zurück zur Anmeldung</button>
      {demo && <p className="mt-4 text-caption text-mute">Diese Demo läuft ohne Server. Hier gibt es keine Accounts.</p>}
    </Page>
  );
}

/** Schritt 2: Der Link aus der E-Mail führt hierher. */
function NewPassword({ link, onLogin, onRequest }) {
  const { resetPassword } = useAuth();
  const [form, setForm] = useState({ password: "", again: "" });
  const [state, setState] = useState(link.userId && link.secret ? "ready" : "expired"); // ready | busy | done | expired
  const [error, setError] = useState("");

  const field = (name) => ({
    name,
    type: "password",
    autoComplete: "new-password",
    required: true,
    value: form[name],
    onChange: (event) => {
      setForm((last) => ({ ...last, [name]: event.target.value }));
      setError("");
    },
  });

  const submit = async (event) => {
    event.preventDefault();
    if (form.password !== form.again) return setError("Passwörter stimmen nicht überein");
    if (form.password.length < 8) return setError("Passwort muss mindestens 8 Zeichen haben");
    setError("");
    setState("busy");
    try {
      await resetPassword(link.userId, link.secret, form.password);
      setState("done");
    } catch (err) {
      if (["user_invalid_token", "user_not_found"].includes(err?.type)) return setState("expired");
      setError(explainAuthError(err, FAILED));
      setState("ready");
    }
    return undefined;
  };

  if (state === "done") {
    return (
      <Page title="Passwort geändert" lead="Melde dich jetzt mit dem neuen Passwort an.">
        <button type="button" className="btn btn-lg btn-core mt-8 w-full" onClick={onLogin}>Zur Anmeldung</button>
      </Page>
    );
  }
  if (state === "expired") {
    return (
      <Page title="Der Link gilt nicht mehr" lead="Er ist abgelaufen, unvollständig oder wurde schon benutzt.">
        <button type="button" className="btn btn-lg btn-core mt-8 w-full" onClick={onRequest}>Neuen Link anfordern</button>
      </Page>
    );
  }
  return (
    <Page title="Neues Passwort" lead="Mindestens 8 Zeichen.">
      <form onSubmit={submit} className="mt-8 grid gap-5">
        <Field label="Neues Passwort" {...field("password")} />
        <Field label="Passwort bestätigen" {...field("again")} />
        <FormError>{error}</FormError>
        <button type="submit" disabled={state === "busy"} className="btn btn-lg btn-core mt-1 w-full">
          {state === "busy" ? "Speichere …" : "Passwort speichern"}
        </button>
      </form>
    </Page>
  );
}

/** Mit link (aus der E-Mail) das neue Passwort, ohne das Formular für den Link. */
export default function PasswordReset({ link, ...props }) {
  return link ? <NewPassword link={link} {...props} /> : <RequestLink {...props} />;
}
