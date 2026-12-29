import { useState } from "react";
import { generateLesson, generateLessonViaSpider } from "../../services/lessonGenerator";
import { Field, FormError, Segments } from "../kit/Fields";

export const ACTIVITIES = {
  molecule_builder: "Molekül-Baukasten",
  tutorial: "Geführtes Tutorial",
  quiz: "Multiple-Choice-Quiz",
  drag_drop_groups: "Stoffe zuordnen",
  reaction_arrow: "Reaktionsgleichung ordnen",
  spectroscopy_match: "Spektrum deuten",
  retrosynthesis: "Retrosynthese planen",
};
export const activityLabel = (type) => ACTIVITIES[type || "molecule_builder"] ?? "Lernaktivität";

/** Thema rein, Entwurf raus. Dauert ein bis zwei Minuten. */
export default function GenerateForm({ onCreated }) {
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("medium");
  const [lessonFormat, setLessonFormat] = useState("single");
  const [lessonType, setLessonType] = useState("molecule_builder");
  const [formats, setFormats] = useState(["molecule_builder"]);
  const [method, setMethod] = useState("spider");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setCreated("");
    if (!topic.trim()) return setError("Bitte gib ein Thema ein.");
    if (lessonFormat === "combined" && !formats.length) return setError("Wähle mindestens eine Aktivität.");
    setBusy(true);
    try {
      const generate = method === "spider" ? generateLessonViaSpider : generateLesson;
      const lesson = await generate({ topic: topic.trim(), difficulty, lessonType, lessonFormat, formats });
      setTopic("");
      setCreated(`„${lesson.title}“ wurde als Entwurf erstellt.`);
      await onCreated();
    } catch (err) {
      console.error("Fehler beim Generieren der Lektion:", err);
      setError(
        /load failed|failed to fetch/i.test(err.message ?? "")
          ? "Backend nicht erreichbar. Prüfe, ob der Heroku-Dienst läuft, und versuche es noch mal."
          : err.message || "Lektion konnte nicht generiert werden."
      );
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <section aria-labelledby="generate-title">
      <h2 id="generate-title" className="title">Neue Lektion</h2>
      <p className="mt-1 text-mute">Das Thema wird recherchiert und landet als Entwurf in der Liste.</p>
      <form onSubmit={submit} className="mt-6 grid gap-5">
        <Field label="Thema" type="text" required value={topic} placeholder="z. B. Nukleophile Substitution" onChange={(event) => setTopic(event.target.value)} />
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
        <Segments label="Recherche mit" options={[["spider", "Spider (Scrapy)"], ["agent", "Agent (Zyte)"]]} value={method} onChange={setMethod} />
        <FormError>{error}</FormError>
        {created && <p role="status" className="font-[600] text-ok">{created}</p>}
        <button type="submit" className="btn btn-lg btn-core w-full" disabled={busy}>
          {busy ? "Wird erstellt …" : "Lektion generieren"}
        </button>
        {busy && <p className="late text-caption text-mute">Das dauert ein bis zwei Minuten.</p>}
      </form>
    </section>
  );
}
