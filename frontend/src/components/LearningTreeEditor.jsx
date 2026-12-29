import { useCallback, useEffect, useMemo, useState } from "react";
import { deleteLesson, fetchLessonAdmin, fetchLessonsAdmin, reorderLessons, updateLesson } from "../services/lessonGenerator";
import { categoryLabel, difficultyLabel, plural, sortCategories } from "../utils/labels";
import ConfirmDelete from "./admin/ConfirmDelete";
import EditLesson from "./admin/EditLesson";
import { byOrder, moveLesson } from "./admin/order";
import { FormError } from "./kit/Fields";
import Icon from "./kit/Icon";

const STATUS = { draft: "Entwurf", published: "Veröffentlicht" };

/** Die Aufgabe kommt je nach Endpunkt als Text oder als Objekt. */
function readChallenge(raw) {
  if (typeof raw !== "string") return raw || {};
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

function RenameCategory({ name, onSave, onClose }) {
  const [value, setValue] = useState(name);
  return (
    <form
      className="flex grow flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim() && value.trim() !== name) onSave(value.trim());
        onClose();
      }}
    >
      <input autoFocus aria-label="Name der Kategorie" className="field max-w-xs" value={value} onChange={(event) => setValue(event.target.value)} onKeyDown={(event) => event.key === "Escape" && onClose()} />
      <button type="submit" className="btn btn-foam">Umbenennen</button>
      <button type="button" className="btn-quiet" onClick={onClose}>Abbrechen</button>
    </form>
  );
}

/** Alle Lektionen im Lernpfad: ordnen, bearbeiten, veröffentlichen, löschen. */
export default function LearningTreeEditor({ onLessonsChanged }) {
  const [lessons, setLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(() => new Set());
  const [editing, setEditing] = useState(null);
  const [doomed, setDoomed] = useState(null);
  const [renaming, setRenaming] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setLessons((await fetchLessonsAdmin()) || []);
    } catch (err) {
      console.error("Lernpfad laden fehlgeschlagen:", err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const groups = useMemo(() => {
    const map = new Map();
    lessons.forEach((lesson) => map.set(lesson.category, [...(map.get(lesson.category) ?? []), lesson]));
    return sortCategories([...map.keys()]).map((key) => ({ key, lessons: map.get(key).sort(byOrder) }));
  }, [lessons]);

  /** Sperrt die Zeilen, führt aus und meldet, was schiefging. */
  const during = async (ids, message, work) => {
    setBusy((last) => new Set([...last, ...ids]));
    setError("");
    try {
      await work();
      onLessonsChanged?.();
    } catch (err) {
      console.error(message, err);
      setError(message);
    } finally {
      setBusy((last) => new Set([...last].filter((id) => !ids.includes(id))));
    }
  };
  const patch = (id, changes) => setLessons((last) => last.map((lesson) => (lesson.id === id ? { ...lesson, ...changes } : lesson)));

  const save = async (id, changes) => {
    await updateLesson(id, changes);
    patch(id, changes);
    onLessonsChanged?.();
  };
  const toggle = (lesson) => {
    const status = lesson.status === "draft" ? "published" : "draft";
    return during([lesson.id], "Der Status konnte nicht geändert werden.", async () => {
      await updateLesson(lesson.id, { status });
      patch(lesson.id, { status });
    });
  };
  const rename = (group, category) =>
    during(group.lessons.map(({ id }) => id), "Die Kategorie konnte nicht umbenannt werden.", () =>
      Promise.all(
        group.lessons.map(async ({ id }) => {
          await updateLesson(id, { category });
          patch(id, { category });
        })
      )
    );
  const move = (group, id, delta) => {
    const updates = moveLesson(group.lessons, id, delta);
    if (!updates.length) return undefined;
    return during(updates.map((update) => update.id), "Reihenfolge konnte nicht gespeichert werden.", async () => {
      await reorderLessons(updates);
      updates.forEach((update) => patch(update.id, { order: update.order }));
    });
  };
  const remove = () => {
    const { id } = doomed;
    setDoomed(null);
    return during([id], "Löschen fehlgeschlagen.", async () => {
      await deleteLesson(id);
      setLessons((last) => last.filter((lesson) => lesson.id !== id));
    });
  };
  const edit = async (id) => {
    setError("");
    try {
      const doc = await fetchLessonAdmin(id);
      setEditing({
        id: doc.$id || id,
        title: doc.title ?? "",
        category: doc.category ?? "",
        topic: doc.topic ?? "",
        theory: doc.theory ?? "",
        status: doc.status ?? "draft",
        difficulty: readChallenge(doc.challenge).difficulty ?? "",
        place: typeof doc.order === "number" ? doc.order + 1 : "",
      });
    } catch (err) {
      console.error("Lektion laden fehlgeschlagen:", err);
      setError("Lektion konnte nicht geladen werden.");
    }
  };

  if (loading) return <p className="late text-mute">Lernpfad wird geladen …</p>;
  if (failed) {
    return (
      <div role="alert">
        <h2 className="title">Der Lernpfad konnte nicht geladen werden</h2>
        <p className="mt-1 text-mute">Das Backend antwortet nicht oder dein Zugang ist abgelaufen.</p>
        <button type="button" className="btn btn-foam mt-5" onClick={load}>Erneut laden</button>
      </div>
    );
  }
  if (!lessons.length) {
    return (
      <div>
        <h2 className="title">Noch keine Lektionen im Lernpfad</h2>
        <p className="mt-1 text-mute">Veröffentliche einen Entwurf, dann erscheint er hier.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-12">
      {error && <FormError>{error}</FormError>}
      {groups.map((group) => (
        <section key={group.key} aria-label={categoryLabel(group.key)}>
          <div className="mb-3 flex min-h-[48px] flex-wrap items-center gap-x-3">
            {renaming === group.key ? (
              <RenameCategory name={group.key ?? ""} onSave={(name) => rename(group, name)} onClose={() => setRenaming(null)} />
            ) : (
              <>
                <h2 className="title">{categoryLabel(group.key)}</h2>
                <button type="button" className="btn-quiet text-mute" aria-label={`Kategorie ${categoryLabel(group.key)} umbenennen`} title="Umbenennen" onClick={() => setRenaming(group.key)}>
                  <Icon name="edit" />
                </button>
                <p className="figures ml-auto text-mute">{plural(group.lessons.length, "Lektion", "Lektionen")}</p>
              </>
            )}
          </div>
          <ol>
            {group.lessons.map((lesson, i) => {
              const waiting = busy.has(lesson.id);
              const name = lesson.title || "Unbenannte Lektion";
              return (
                <li key={lesson.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink/10 py-3" aria-busy={waiting}>
                  <div className="-ml-3 flex">
                    <button type="button" className="btn-quiet" aria-label={`${name} nach oben`} title="Nach oben" disabled={i === 0 || waiting} onClick={() => move(group, lesson.id, -1)}>
                      <Icon name="chevron" className="rotate-180" />
                    </button>
                    <button type="button" className="btn-quiet" aria-label={`${name} nach unten`} title="Nach unten" disabled={i === group.lessons.length - 1 || waiting} onClick={() => move(group, lesson.id, 1)}>
                      <Icon name="chevron" />
                    </button>
                  </div>
                  <div className="min-w-[12rem] flex-1">
                    <h3 className="font-[650] [overflow-wrap:anywhere]">{name}</h3>
                    <p className="text-caption text-mute">
                      {[STATUS[lesson.status] ?? lesson.status, lesson.difficulty && difficultyLabel(lesson.difficulty)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex">
                    <button type="button" className="btn-quiet" disabled={waiting} onClick={() => edit(lesson.id)}>Bearbeiten</button>
                    <button type="button" className="btn-quiet" disabled={waiting} onClick={() => toggle(lesson)}>
                      {lesson.status === "published" ? "Zurückziehen" : "Veröffentlichen"}
                    </button>
                    <button type="button" className="btn-quiet text-mute" aria-label={`${name} löschen`} title="Löschen" disabled={waiting} onClick={() => setDoomed(lesson)}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <EditLesson lesson={editing} onSave={save} onClose={() => setEditing(null)} />
      <ConfirmDelete lesson={doomed} onCancel={() => setDoomed(null)} onConfirm={remove} />
    </div>
  );
}
