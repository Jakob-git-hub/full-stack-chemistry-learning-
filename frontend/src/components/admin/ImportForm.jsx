import { useState } from "react";
import { fetchImportPrompt, importLesson } from "../../services/lessonGenerator";
import { levelDifficulty } from "../../utils/curriculum";
import { Field, FormError, Segments } from "../kit/Fields";
import { ACTIVITIES } from "./GenerateForm";

const friendlyError = (err, fallback) =>
  /load failed|failed to fetch/i.test(err?.message ?? "")
    ? "Backend nicht erreichbar. Prüfe, ob der Heroku-Dienst läuft, und versuche es noch mal."
    : err?.message || fallback;

/**
 * Prompt kopieren, im LLM ausführen, JSON einfügen, als Entwurf speichern.
 * `preset` ist ein Thema aus dem Olympiade-Lehrplan; es füllt das Formular vor.
 */
export default function ImportForm({ preset = null, onCreated }) {
  const demo = !import.meta.env.VITE_APPWRITE_PROJECT_ID;
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("medium");
  const [lessonFormat, setLessonFormat] = useState("single");
  const [lessonType, setLessonType] = useState("molecule_builder");
  const [formats, setFormats] = useState(["molecule_builder"]);
  const [sourceText, setSourceText] = useState("");
  const [prompt, setPrompt] = useState("");
  const [copyNote, setCopyNote] = useState("");
  const [clipboardFailed, setClipboardFailed] = useState(false);
  const [promptBusy, setPromptBusy] = useState(false);
  const [promptError, setPromptError] = useState("");
  const [json, setJson] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");
  const [active, setActive] = useState(null);

  // Neues Preset setzt das Formular zurück (Muster „State bei Prop-Wechsel“, ohne Effekt).
  const [seenPreset, setSeenPreset] = useState(null);
  if (preset !== seenPreset) {
    setSeenPreset(preset);
    if (preset) {
      setActive(preset);
      setTopic(preset.title);
      setDifficulty(levelDifficulty(preset.level));
      if (preset.types.length === 1) {
        setLessonFormat("single");
        setLessonType(preset.types[0]);
      } else {
        setLessonFormat("combined");
        setFormats(preset.types);
      }
      setPrompt("");
      setCopyNote("");
      setClipboardFailed(false);
      setPromptError("");
      setError("");
      setCreated("");
    }
  }

  const copyPrompt = async () => {
    setPromptError("");
    setCopyNote("");
    setClipboardFailed(false);
    if (!topic.trim()) return setPromptError("Bitte gib ein Thema ein.");
    if (lessonFormat === "combined" && !formats.length) return setPromptError("Wähle mindestens eine Aktivität.");
    setPromptBusy(true);
    try {
      const text = await fetchImportPrompt({
        topic: topic.trim(),
        difficulty,
        lessonType,
        lessonFormat,
        formats,
        sourceText,
        learningGoals: active?.goals,
      });
      setPrompt(text);
      try {
        await navigator.clipboard.writeText(text);
        setCopyNote("Prompt kopiert. Füge ihn in dein LLM ein.");
      } catch {
        setClipboardFailed(true);
        setCopyNote("Kopieren hat nicht geklappt – markiere den Prompt und kopiere ihn selbst.");
      }
    } catch (err) {
      console.error("Fehler beim Erstellen des Prompts:", err);
      setPromptError(friendlyError(err, "Prompt konnte nicht erstellt werden."));
    } finally {
      setPromptBusy(false);
    }
    return undefined;
  };

  const save = async (event) => {
    event.preventDefault();
    setError("");
    setCreated("");
    if (!json.trim()) return setError("Bitte füge zuerst das JSON ein.");
    setSaveBusy(true);
    try {
      const lesson = await importLesson({ jsonText: json, topic: active ? active.id : topic });
      setJson("");
      setCreated(`„${lesson.title}“ wurde als Entwurf gespeichert.`);
      await onCreated();
    } catch (err) {
      console.error("Fehler beim Import der Lektion:", err);
      setError(friendlyError(err, "Lektion konnte nicht gespeichert werden."));
    } finally {
      setSaveBusy(false);
    }
    return undefined;
  };

  return (
    <section aria-labelledby="import-title">
      <h2 id="import-title" className="title">Neue Lektion</h2>
      <p className="mt-1 text-mute">Prompt kopieren, im LLM deiner Wahl ausführen und das JSON hier einfügen. Die Lektion landet als Entwurf in der Liste.</p>
      {demo && (
        <p className="mt-3 text-caption text-mute">Im Demo-Modus nicht verfügbar: Ohne Appwrite kann keine Lektion gespeichert werden.</p>
      )}

      <div className="mt-6 grid gap-5">
        <div>
          <Field
            label="Thema"
            type="text"
            required
            value={topic}
            placeholder="z. B. Nukleophile Substitution"
            onChange={(event) => {
              setTopic(event.target.value);
              setActive(null);
            }}
          />
          {active && (
            <div className="mt-4">
              <p className="label">Lernziele</p>
              <ul className="list-disc pl-5 text-mute">
                {active.goals.map((goal) => (
                  <li key={goal}>{goal}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <Field label="Schwierigkeitsgrad" as="select" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="easy">Einfach</option>
          <option value="medium">Mittel</option>
          <option value="hard">Schwer</option>
        </Field>
        <Segments label="Aufbau" options={[["single", "Eine Aufgabe"], ["combined", "Kombiniert"]]} value={lessonFormat} onChange={setLessonFormat} />
        {lessonFormat === "single" ? (
          <Field label="Lektionstyp" as="select" value={lessonType} onChange={(event) => setLessonType(event.target.value)}>
            {Object.entries(ACTIVITIES).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </Field>
        ) : (
          <fieldset>
            <legend className="label">Aktivitäten</legend>
            {Object.entries(ACTIVITIES).map(([key, label]) => (
              <label key={key} className="flex min-h-[44px] cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[oklch(var(--ink))]"
                  checked={formats.includes(key)}
                  onChange={(event) => setFormats((last) => (event.target.checked ? [...last, key] : last.filter((item) => item !== key)))}
                />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <Field label="Quelltext (optional)" as="textarea" rows={4} hint="Ohne Quelltext nutzt das LLM sein eigenes Fachwissen." value={sourceText} onChange={(event) => setSourceText(event.target.value)} />
        <FormError>{promptError}</FormError>
        {copyNote && <p role="status" className="font-[600] text-ok">{copyNote}</p>}
        {clipboardFailed && (
          <Field label="Prompt" as="textarea" readOnly rows={8} value={prompt} />
        )}
        <button type="button" className="btn btn-foam w-full" disabled={demo || promptBusy} onClick={copyPrompt}>
          {promptBusy ? "Prompt wird erstellt …" : "Prompt kopieren"}
        </button>
      </div>

      <form onSubmit={save} className="mt-8 grid gap-5">
        <Field label="JSON einfügen" as="textarea" rows={8} placeholder='{"title": …}' value={json} onChange={(event) => setJson(event.target.value)} />
        <FormError>{error && <span className="whitespace-pre-line">{error}</span>}</FormError>
        {created && <p role="status" className="font-[600] text-ok">{created}</p>}
        <button type="submit" className="btn btn-lg btn-core w-full" disabled={demo || saveBusy}>
          {saveBusy ? "Wird gespeichert …" : "Als Entwurf speichern"}
        </button>
      </form>
    </section>
  );
}
