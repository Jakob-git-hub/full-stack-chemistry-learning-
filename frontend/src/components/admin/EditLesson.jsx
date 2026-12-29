import { useState } from "react";
import { CATEGORIES } from "../../utils/labels";
import Dialog from "../kit/Dialog";
import { Field, FormError } from "../kit/Fields";

function Form({ lesson, onSave, onClose }) {
  const [form, setForm] = useState(lesson);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = (name) => ({
    name,
    value: form[name] ?? "",
    onChange: (event) => setForm((last) => ({ ...last, [name]: event.target.value })),
  });
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { title, category, topic, theory, status, difficulty, place } = form;
    try {
      await onSave(lesson.id, {
        title, category, topic, theory, status,
        ...(place === "" ? {} : { order: Math.max(0, Number(place) - 1) }),
        ...(difficulty ? { difficulty } : {}),
      });
      onClose();
    } catch (err) {
      console.error("Speichern fehlgeschlagen:", err);
      setError("Speichern fehlgeschlagen. Deine Änderungen stehen noch hier.");
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit}>
      <h2 id="edit-title" className="title">Lektion bearbeiten</h2>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2">
        <Field label="Titel" type="text" required className="sm:col-span-2" {...field("title")} />
        <Field label="Kategorie" type="text" list="category-options" {...field("category")} />
        <datalist id="category-options">
          {CATEGORIES.map(({ key, label }) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </datalist>
        <Field label="Thema" type="text" {...field("topic")} />
        <Field label="Status" as="select" {...field("status")}>
          <option value="draft">Entwurf</option>
          <option value="published">Veröffentlicht</option>
        </Field>
        <Field label="Schwierigkeit" as="select" {...field("difficulty")}>
          <option value="">Keine Angabe</option>
          <option value="easy">Einfach</option>
          <option value="medium">Mittel</option>
          <option value="hard">Schwer</option>
        </Field>
        <Field label="Platz im Lernpfad" type="number" min="1" hint="Leer heißt: nach Datum." {...field("place")} />
        <Field label="Text" as="textarea" rows="7" className="sm:col-span-2" {...field("theory")} />
      </div>
      <div className="mt-6"><FormError>{error}</FormError></div>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className="btn-quiet" disabled={busy} onClick={onClose}>Abbrechen</button>
        <button type="submit" className="btn btn-core" disabled={busy}>{busy ? "Speichert …" : "Änderungen speichern"}</button>
      </div>
    </form>
  );
}

export default function EditLesson({ lesson, onSave, onClose }) {
  return (
    <Dialog open={Boolean(lesson)} onClose={onClose} labelledBy="edit-title" className="max-w-2xl p-6 sm:p-9">
      {lesson && <Form key={lesson.id} lesson={lesson} onSave={onSave} onClose={onClose} />}
    </Dialog>
  );
}
