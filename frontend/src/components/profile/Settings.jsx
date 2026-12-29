import { useEffect, useRef, useState } from "react";
import { isDemoMode } from "../../services/appwrite";
import { deleteAccount } from "../../services/profileApi";
import { count, plural } from "../../utils/labels";
import { useTheme } from "../../utils/theme";
import Dialog from "../kit/Dialog";
import { Field, FormError } from "../kit/Fields";
import Hole from "../kit/Hole";
import Icon from "../kit/Icon";
import Switch from "../kit/Switch";

function Group({ title, children }) {
  return (
    <section className="settings-group">
      <h2 className="name text-lead leading-6">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

const THEMES = [
  { id: "light", label: "Hell" },
  { id: "dark", label: "Dunkel" },
];

/** Zwei Löcher, eine Kugel: Sie liegt im gewählten Design. */
function ThemeChoice() {
  const [theme, setTheme] = useTheme();
  const nodes = useRef({});
  const onKeyDown = (event) => {
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    const other = theme === "dark" ? "light" : "dark";
    setTheme(other);
    nodes.current[other]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Design" className="grid max-w-sm grid-cols-2 gap-3" onKeyDown={onKeyDown}>
      {THEMES.map(({ id, label }) => (
        <button
          key={id}
          ref={(node) => {
            nodes.current[id] = node;
          }}
          type="button"
          role="radio"
          aria-checked={theme === id}
          tabIndex={theme === id ? 0 : -1}
          className="choice"
          onClick={() => setTheme(id)}
        >
          <Hole ball={theme === id && "c"} className="h-7 w-7" />
          {label}
        </button>
      ))}
    </div>
  );
}

/** Speichert das Profil als JSON-Datei. */
function download(profile) {
  const day = new Date().toISOString();
  const data = { app: "ChemVibe", exportedAt: day, profile };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `chemvibe-profil-${day.slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Endgültig, deshalb mit Rückfrage. Der sichere Knopf hat den Fokus. */
function ResetDialog({ open, onClose, profile, resetProgress, onDone }) {
  const [state, setState] = useState("ready"); // ready | busy | failed
  const lessons = profile.completedLessons?.length ?? 0;
  const reset = async () => {
    setState("busy");
    try {
      await resetProgress();
      setState("ready");
      onDone();
    } catch {
      setState("failed");
    }
  };
  return (
    <Dialog open={open} onClose={onClose} labelledBy="reset-title">
      <h2 id="reset-title" className="title">Fortschritt löschen?</h2>
      <p className="mt-2">
        {count(profile.xp)} XP, {plural(lessons, "Lektion", "Lektionen")} und alle Erfolge sind dann weg. Das lässt sich nicht rückgängig machen.
      </p>
      {state === "failed" && (
        <p role="alert" className="mt-4 font-[650] text-bad">Das hat nicht geklappt. Prüfe deine Verbindung und versuche es noch einmal.</p>
      )}
      <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" data-autofocus className="btn-quiet px-5" onClick={onClose}>Abbrechen</button>
        <button type="button" className="btn btn-danger" disabled={state === "busy"} onClick={reset}>Fortschritt löschen</button>
      </div>
    </Dialog>
  );
}

/** Endgültig: Das Passwort bestätigt es. Danach führt jeder Weg aus dem Dialog zur Startseite. */
function DeleteAccountDialog({ open, onClose, user, onDeleted }) {
  const [state, setState] = useState("ready"); // ready | busy | done
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const close = () => {
    if (state === "busy") return;
    if (state === "done") return onDeleted();
    setPassword("");
    setError("");
    onClose();
  };
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setState("busy");
    try {
      await deleteAccount(user.$id, password);
      setState("done");
    } catch (err) {
      setError(
        err?.status === 403
          ? "Das Passwort stimmt nicht."
          : err?.status === 429
            ? "Zu viele Versuche. Warte kurz und probiere es noch mal."
            : "Das hat nicht geklappt. Prüfe deine Verbindung und versuche es noch einmal."
      );
      setState("ready");
    }
  };
  return (
    <Dialog open={open} onClose={close} labelledBy="delete-account-title">
      {state === "done" ? (
        <div role="status">
          <h2 id="delete-account-title" className="title">Dein Account ist gelöscht</h2>
          <p className="mt-2">Dein Fortschritt und deine Daten sind weg. Danke, dass du dabei warst.</p>
          <div className="mt-8 flex justify-end">
            <button type="button" className="btn btn-core" onClick={close}>Zur Startseite</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <h2 id="delete-account-title" className="title">Account löschen?</h2>
          <p className="mt-2">
            Dein Account {user.email}, dein Fortschritt und deine Einstellungen werden sofort gelöscht. Das lässt sich nicht rückgängig machen.
          </p>
          <Field
            className="mt-6"
            label="Passwort zur Bestätigung"
            type="password"
            autoComplete="current-password"
            data-autofocus
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError("");
            }}
          />
          {error && <div className="mt-4"><FormError>{error}</FormError></div>}
          <div className="mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-quiet px-5" disabled={state === "busy"} onClick={close}>Abbrechen</button>
            <button type="submit" className="btn btn-danger" disabled={state === "busy"}>
              {state === "busy" ? "Lösche …" : "Account löschen"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

export default function Settings({ profile, user, updateSettings, resetProgress, onLogin, onLogout, onAccountDeleted }) {
  // Schalter reagieren sofort; gespeichert wird im Hintergrund, bei Fehlern springt der Schalter zurück.
  const [changed, setChanged] = useState({});
  const [failed, setFailed] = useState(false);
  const settings = { sound: true, demoMode: true, ...profile.settings, ...changed };
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [notice, setNotice] = useState(null); // exported | reset

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  const change = async (key, value) => {
    setChanged((now) => ({ ...now, [key]: value }));
    setFailed(false);
    try {
      await updateSettings({ [key]: value });
    } catch {
      setChanged((now) => Object.fromEntries(Object.entries(now).filter(([name]) => name !== key)));
      setFailed(true);
    }
  };

  return (
    <>
      <h1 className="display [--display:clamp(2.25rem,4vw,3rem)]">Einstellungen</h1>
      {failed && (
        <p role="alert" className="mt-4 font-[650] text-bad">Die Einstellung konnte nicht gespeichert werden.</p>
      )}
      <div className="mt-10 grid gap-12">
        <Group title="Design">
          <ThemeChoice />
        </Group>

        <Group title="Ton">
          <div className="flex max-w-sm items-center justify-between gap-6">
            <p id="sound-label">Klickgeräusch beim Einrasten</p>
            <Switch checked={Boolean(settings.sound)} onChange={(on) => change("sound", on)} labelledBy="sound-label" />
          </div>
        </Group>

        <Group title="Account">
          {user ? (
            <>
              <div className="flex max-w-sm flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="min-w-0">
                  <p className="truncate font-[650]">{user.name}</p>
                  <p className="truncate text-caption text-mute">{user.email}</p>
                </div>
                <button type="button" className="btn btn-foam" onClick={onLogout}>Abmelden</button>
              </div>
              <button type="button" className="btn-quiet -ml-3 mt-10 text-bad" onClick={() => setLeaving(true)}>
                <Icon name="trash" />
                Account löschen
              </button>
            </>
          ) : (
            <>
              <p className="max-w-prose">Dein Fortschritt liegt nur in diesem Browser.</p>
              {onLogin && <button type="button" className="btn btn-foam mt-4" onClick={onLogin}>Anmelden</button>}
            </>
          )}
        </Group>

        <Group title="Daten">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" className="btn btn-foam" onClick={() => { download({ ...profile, settings }); setNotice("exported"); }}>
              <Icon name={notice === "exported" ? "check" : "download"} />
              Profil exportieren
            </button>
            <p role="status" className="text-caption text-mute">
              {notice === "exported" && "Als JSON-Datei gespeichert."}
              {notice === "reset" && "Dein Fortschritt ist gelöscht."}
            </p>
          </div>
          <button type="button" className="btn-quiet -ml-3 mt-10 text-bad" onClick={() => setAsking(true)}>
            <Icon name="trash" />
            Fortschritt löschen
          </button>
        </Group>

        <Group title="Für Entwickler">
          <details className="disclosure">
            <summary className="btn-quiet -ml-3 w-fit">
              <Icon name="chevron" />
              Appwrite-Verbindung
            </summary>
            <div className="pt-3">
              <p className="max-w-prose">
                Demo-Modus ist {isDemoMode() ? "aktiv" : "inaktiv"}. Im Demo-Modus wird der Fortschritt nur in diesem Browser gespeichert. Ob die App
                im Demo- oder Appwrite-Modus läuft, legt die Installation fest (VITE_APPWRITE_PROJECT_ID); hier lässt es sich nicht umschalten.
              </p>
            </div>
          </details>
        </Group>
      </div>

      {user && <DeleteAccountDialog open={leaving} onClose={() => setLeaving(false)} user={user} onDeleted={onAccountDeleted} />}
      <ResetDialog
        open={asking}
        onClose={() => setAsking(false)}
        profile={profile}
        resetProgress={resetProgress}
        onDone={() => {
          setAsking(false);
          setNotice("reset");
        }}
      />
    </>
  );
}
