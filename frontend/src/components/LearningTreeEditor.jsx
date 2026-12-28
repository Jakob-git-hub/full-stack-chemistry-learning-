import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchLessonsAdmin,
  fetchLessonAdmin,
  deleteLesson,
  updateLesson,
  reorderLessons,
} from "../services/lessonGenerator";
import { CATEGORY_ORDER, categoryLabel, difficultyLabel } from "../utils/labels.js";

const statusLabel = (status) =>
  ({
    draft: "Entwurf",
    published: "Veröffentlicht",
  }[status] || status);

/** Gleiche Reihenfolge wie im Lernpfad: gesetzte `order` zuerst, danach nach Erstelldatum. */
const compareLessons = (a, b) => {
  const orderA = a.order ?? Number.MAX_SAFE_INTEGER;
  const orderB = b.order ?? Number.MAX_SAFE_INTEGER;
  return orderA - orderB || String(a.created_at || "").localeCompare(String(b.created_at || ""));
};

const chipClass = (kind) => {
  if (kind === "published")
    return "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--chemvibe-border)] bg-[var(--chemvibe-emerald-soft)] text-[var(--chemvibe-emerald)] text-xs font-medium ring-1 ring-inset ring-[var(--chemvibe-border)]";
  if (kind === "draft")
    return "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--chemvibe-border)] bg-[var(--chemvibe-amber-soft)] text-[var(--chemvibe-amber)] text-xs font-medium ring-1 ring-inset ring-[var(--chemvibe-border)]";
  return "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-[var(--chemvibe-ink-secondary)] text-xs font-medium ring-1 ring-inset ring-[var(--chemvibe-border)]";
};

export default function LearningTreeEditor({ onLessonsChanged }) {
  const [lessons, setLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(new Set());
  const [deleting, setDeleting] = useState(new Set());
  const [categoryEdit, setCategoryEdit] = useState(null);
  const categoryEditRef = useRef(null);
  const cancelCategoryEditRef = useRef(false);

  const loadLessons = useCallback(async () => {
    setError(null);
    setLoadFailed(false);
    setLoading(true);
    try {
      const data = await fetchLessonsAdmin();
      setLessons(data);
    } catch (err) {
      console.error("Lernbaum laden fehlgeschlagen:", err);
      setError("Lernbaum konnte nicht geladen werden.");
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => loadLessons(), 0);
    return () => clearTimeout(timer);
  }, [loadLessons]);

  const lessonsByCategory = useMemo(() => {
    const map = {};
    for (const lesson of lessons) {
      (map[lesson.category] = map[lesson.category] || []).push(lesson);
    }
    return map;
  }, [lessons]);

  const categories = useMemo(() => {
    const present = Object.keys(lessonsByCategory);
    const ordered = CATEGORY_ORDER.filter((c) => present.includes(c));
    const extra = present.filter((c) => !CATEGORY_ORDER.includes(c)).sort();
    return [...ordered, ...extra];
  }, [lessonsByCategory]);

  const isSaving = (id) => saving.has(id);
  const isDeleting = (id) => deleting.has(id);

  const handleUpdateLesson = async (lessonId, patch) => {
    setSaving((prev) => new Set([...prev, lessonId]));
    setError(null);
    try {
      await updateLesson(lessonId, patch);
      setLessons((current) =>
        current.map((l) =>
          l.id === lessonId ? { ...l, ...patch } : l
        )
      );
      if (onLessonsChanged) onLessonsChanged();
    } catch (err) {
      console.error("Aktualisieren fehlgeschlagen:", err);
      setError("Aktualisieren fehlgeschlagen.");
    } finally {
      setSaving((prev) => {
        const next = new Set(prev);
        next.delete(lessonId);
        return next;
      });
    }
  };

  const handleSaveCategoryEdit = async (categoryKey, lessonsInCat) => {
    const patch = { category: categoryKey };
    const updates = lessonsInCat.map((l) => ({ id: l.id, category: categoryKey }));
    await Promise.all(
      updates.map(({ id }) => handleUpdateLesson(id, patch))
    );
  };

  const handleTogglePublish = async (lesson) => {
    const target = lesson.status === "draft" ? "published" : "draft";
    await handleUpdateLesson(lesson.id, { status: target });
  };

  const handleDeleteLesson = async (lessonId) => {
    if (!window.confirm("Diese Lektion wirklich aus dem Lernbaum löschen?")) return;
    setDeleting((prev) => new Set([...prev, lessonId]));
    setError(null);
    try {
      await deleteLesson(lessonId);
      setLessons((current) => current.filter((l) => l.id !== lessonId));
      if (onLessonsChanged) onLessonsChanged();
    } catch (err) {
      console.error("Löschen fehlgeschlagen:", err);
      setError("Löschen fehlgeschlagen.");
    } finally {
      setDeleting((prev) => {
        const next = new Set(prev);
        next.delete(lessonId);
        return next;
      });
    }
  };

  const handleMove = async (categoryLessons, lessonId, delta) => {
    const idx = categoryLessons.findIndex((l) => l.id === lessonId);
    if (idx === -1) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= categoryLessons.length) return;
    const reordered = [...categoryLessons];
    [reordered[idx], reordered[targetIdx]] = [reordered[targetIdx], reordered[idx]];
    // Vorhandene Plätze weiterverwenden; fehlende oder doppelte neu durchzählen.
    const orders = categoryLessons.map((l) => l.order);
    const usable =
      orders.every((order) => typeof order === "number") &&
      new Set(orders).size === orders.length;
    const updates = reordered
      .map((l, i) => ({ id: l.id, order: usable ? orders[i] : i, previous: l.order }))
      .filter(({ order, previous }) => order !== previous)
      .map(({ id, order }) => ({ id, order }));
    const newOrders = new Map(updates.map(({ id, order }) => [id, order]));
    setSaving((prev) => new Set([...prev, ...newOrders.keys()]));
    setError(null);
    try {
      await reorderLessons(updates);
      setLessons((current) =>
        current.map((l) => (newOrders.has(l.id) ? { ...l, order: newOrders.get(l.id) } : l))
      );
      if (onLessonsChanged) onLessonsChanged();
    } catch (err) {
      console.error("Verschieben fehlgeschlagen:", err);
      setError("Reihenfolge konnte nicht gespeichert werden.");
    } finally {
      setSaving((prev) => new Set([...prev].filter((id) => !newOrders.has(id))));
    }
  };

  const openEdit = async (lessonId) => {
    setError(null);
    try {
      const doc = await fetchLessonAdmin(lessonId);
      const rawChallenge = doc.challenge;
      const challengeObj =
        typeof rawChallenge === "string"
          ? (() => {
              try {
                return JSON.parse(rawChallenge || "{}");
              } catch {
                return {};
              }
            })()
          : rawChallenge || {};
      setEditing({
        id: doc.$id || lessonId,
        title: doc.title ?? "",
        category: doc.category ?? "",
        topic: doc.topic ?? "",
        theory: doc.theory ?? "",
        status: doc.status ?? "draft",
        difficulty: challengeObj.difficulty ?? "",
        order: typeof doc.order === "number" ? doc.order : null,
      });
    } catch (err) {
      console.error("Lektion laden fehlgeschlagen:", err);
      setError("Lektion konnte nicht geladen werden.");
    }
  };

  const closeEdit = () => setEditing(null);

  const handleSaveEdit = async (e) => {
    if (e && typeof e.preventDefault === "function") e.preventDefault();
    if (!editing) return;
    setSaving((prev) => new Set([...prev, editing.id]));
    setError(null);
    try {
      const patch = {
        title: editing.title,
        category: editing.category,
        topic: editing.topic,
        theory: editing.theory,
        status: editing.status,
        ...(editing.order !== null && editing.order !== undefined
          ? { order: Math.max(0, editing.order) }
          : {}),
      };
      if (editing.difficulty) {
        patch.difficulty = editing.difficulty;
      }
      await updateLesson(editing.id, patch);
      setLessons((current) =>
        current.map((l) =>
          l.id === editing.id
            ? { ...l, ...patch, category: patch.category }
            : l
        )
      );
      if (onLessonsChanged) onLessonsChanged();
      closeEdit();
    } catch (err) {
      console.error("Speichern fehlgeschlagen:", err);
      setError("Speichern fehlgeschlagen.");
    } finally {
      setSaving((prev) => {
        const next = new Set(prev);
        next.delete(editing.id);
        return next;
      });
    }
  };

  const updateField = (key, value) => {
    setEditing((prev) => (prev ? { ...prev, [key]: value } : null));
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-[var(--chemvibe-muted)] text-sm">
        Lernbaum wird geladen…
      </div>
    );
  }

  const visibleCategories = categories.filter((c) => lessonsByCategory[c]?.length);

  const errorBanner = (
    <div
      role="alert"
      className="p-4 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-rose-soft)] bg-[var(--chemvibe-rose-soft)]/50 text-[var(--chemvibe-rose)] text-sm"
    >
      {error}
      {loadFailed && (
        <button
          type="button"
          onClick={loadLessons}
          className="ml-2 text-xs underline hover:text-[var(--chemvibe-rose)]"
        >
          Erneut versuchen
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {error && !editing && errorBanner}

      {visibleCategories.length === 0 && !error && (
        <div className="flex h-64 items-center justify-center rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] border-dashed bg-[var(--chemvibe-muted-soft)]/30 text-[var(--chemvibe-muted)] text-sm">
          Noch keine Lektionen im Lernbaum.
        </div>
      )}

      {visibleCategories.map((categoryKey) => {
        const catLessons = [...lessonsByCategory[categoryKey]].sort(compareLessons);
        const isEditingCategory = categoryEdit === categoryKey;
        return (
          <section
            key={categoryKey}
            className="rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] shadow-[var(--chemvibe-shadow)] overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--chemvibe-border)] bg-[var(--chemvibe-bg-secondary)]/30">
              {isEditingCategory ? (
                <div className="flex items-center gap-2 flex-1">
                  <input
                    ref={categoryEditRef}
                    autoFocus
                    defaultValue={categoryKey}
                    className="flex-1 bg-transparent border-b border-[var(--chemvibe-amber)] text-sm font-semibold text-[var(--chemvibe-ink)] focus:outline-none focus:border-[var(--chemvibe-amber)]"
                    onBlur={(e) => {
                      if (cancelCategoryEditRef.current) return;
                      const next = e.target.value.trim();
                      setCategoryEdit(null);
                      if (!next || next === categoryKey) return;
                      handleSaveCategoryEdit(next, catLessons);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.target.blur();
                      } else if (e.key === "Escape") {
                        cancelCategoryEditRef.current = true;
                        setCategoryEdit(null);
                      }
                    }}
                  />
                  <span className="text-[var(--chemvibe-muted)] text-xs">
                    (Enter speichern, Esc abbruch)
                  </span>
                </div>
              ) : (
                <div
                  className="flex items-center gap-2 flex-1 cursor-pointer"
                  onClick={() => {
                    cancelCategoryEditRef.current = false;
                    setCategoryEdit(categoryKey);
                  }}
                >
                  <span className="font-semibold text-[var(--chemvibe-ink)]">{categoryLabel(categoryKey)}</span>
                  <span className="text-xs font-medium text-[var(--chemvibe-muted)]">{catLessons.length}</span>
                  <span className="ml-auto text-[var(--chemvibe-muted)] text-sm">↻</span>
                </div>
              )}
            </div>
            <div className="divide-y divide-[var(--chemvibe-border)]">
              {catLessons.map((lesson, idx) => {
                const isEditing = editing?.id === lesson.id;
                return (
                  <div
                    key={lesson.id}
                    className="flex items-start gap-3 px-4 py-3 hover:bg-[var(--chemvibe-card-hover)] transition group"
                  >
                    <div className="flex items-center gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => handleMove(catLessons, lesson.id, -1)}
                        disabled={idx === 0 || isEditing || isSaving(lesson.id)}
                        title="Nach oben"
                        className="rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-1.5 py-1 text-xs font-medium text-[var(--chemvibe-ink-secondary)] transition hover:bg-[var(--chemvibe-bg-secondary)] disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(catLessons, lesson.id, 1)}
                        disabled={idx === catLessons.length - 1 || isEditing || isSaving(lesson.id)}
                        title="Nach unten"
                        className="rounded-[var(--chemvibe-radius-sm)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-1.5 py-1 text-xs font-medium text-[var(--chemvibe-ink-secondary)] transition hover:bg-[var(--chemvibe-bg-secondary)] disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        ↓
                      </button>
                    </div>
                    <div className="flex flex-col flex-1 gap-1">
                      <div className="flex items-center gap-2">
                        <span className="flex-1 truncate font-medium text-[var(--chemvibe-ink)] group-hover:underline">
                          {lesson.title || "(ohne Titel)"}
                        </span>
                        <span className={chipClass(lesson.status)}>
                          {statusLabel(lesson.status)}
                        </span>
                        <span className="text-[var(--chemvibe-muted)] text-xs">
                          {lesson.difficulty ? difficultyLabel(lesson.difficulty) : "—"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[var(--chemvibe-muted)] text-xs">
                        <span>{categoryLabel(lesson.category)}</span>
                        <span>· Platz {idx + 1}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(lesson.id)}
                          disabled={isSaving(lesson.id)}
                          className="text-[var(--chemvibe-indigo)] text-xs font-medium underline hover:text-[var(--chemvibe-indigo)]/80 disabled:opacity-50"
                        >
                          Bearbeiten
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(lesson)}
                          disabled={isSaving(lesson.id)}
                          className="text-xs font-medium rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-2 py-1 text-[var(--chemvibe-ink-secondary)] transition hover:bg-[var(--chemvibe-bg-secondary)] disabled:opacity-50"
                        >
                          {lesson.status === "published" ? "Unveröffentlichen" : "Veröffentlichen"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLesson(lesson.id)}
                          disabled={isDeleting(lesson.id)}
                          className="text-xs font-medium rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-2 py-1 text-[var(--chemvibe-rose)] transition hover:bg-[var(--chemvibe-rose-soft)] disabled:opacity-50"
                        >
                          Löschen
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
            onClick={closeEdit}
          />
          <div className="relative z-50 w-full max-w-2xl rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] shadow-[var(--chemvibe-shadow-hover)] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[var(--chemvibe-ink)]">Lektion bearbeiten</h2>
              <button type="button" onClick={closeEdit} className="rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-bg-secondary)] text-[var(--chemvibe-ink-secondary)] text-sm p-1.5 hover:bg-[var(--chemvibe-muted)]">&times;</button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--chemvibe-muted)] mb-1">Titel</label>
                <input
                  type="text"
                  value={editing.title}
                  onChange={(e) => updateField("title", e.target.value)}
                  className="w-full border border-[var(--chemvibe-border)] rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-card)] px-3 py-2 text-sm text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-1 focus:ring-[var(--chemvibe-indigo)]"
                  required
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[var(--chemvibe-muted)] mb-1">Kategorie</label>
                  <datalist id="category-options">
                    {CATEGORY_ORDER.map((c) => (
                      <option key={c} value={c} label={categoryLabel(c)} />
                    ))}
                  </datalist>
                  <input
                    type="text"
                    list="category-options"
                    value={editing.category}
                    onChange={(e) => updateField("category", e.target.value)}
                    className="w-full border border-[var(--chemvibe-border)] rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-card)] px-3 py-2 text-sm text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-1 focus:ring-[var(--chemvibe-indigo)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--chemvibe-muted)] mb-1">Thema</label>
                  <input
                    type="text"
                    value={editing.topic}
                    onChange={(e) => updateField("topic", e.target.value)}
                    className="w-full border border-[var(--chemvibe-border)] rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-card)] px-3 py-2 text-sm text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-1 focus:ring-[var(--chemvibe-indigo)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--chemvibe-muted)] mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => updateField("status", e.target.value)}
                  className="w-full border border-[var(--chemvibe-border)] rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-card)] px-3 py-2 text-sm text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-1 focus:ring-[var(--chemvibe-indigo)]"
                >
                  <option value="draft">Entwurf</option>
                  <option value="published">Veröffentlicht</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--chemvibe-muted)] mb-1">Schwierigkeit</label>
                <select
                  value={editing.difficulty}
                  onChange={(e) => updateField("difficulty", e.target.value)}
                  className="w-full border border-[var(--chemvibe-border)] rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-card)] px-3 py-2 text-sm text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-1 focus:ring-[var(--chemvibe-indigo)]"
                >
                  <option value="">—</option>
                  <option value="easy">Einfach</option>
                  <option value="medium">Mittel</option>
                  <option value="hard">Schwer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--chemvibe-muted)] mb-1">Reihenfolge (Platz)</label>
                <input
                  type="number"
                  min="0"
                  value={editing.order === null || editing.order === undefined ? "" : editing.order}
                  onChange={(e) => updateField("order", e.target.value === "" ? null : Number(e.target.value))}
                  className="w-full border border-[var(--chemvibe-border)] rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-card)] px-3 py-2 text-sm text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-1 focus:ring-[var(--chemvibe-indigo)]"
                />
                <p className="mt-1 text-[var(--chemvibe-muted)] text-xs">Leer = automatisch nach Erstelldatum.</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--chemvibe-muted)] mb-1">Theorie / Inhalt</label>
                <textarea
                  value={editing.theory}
                  onChange={(e) => updateField("theory", e.target.value)}
                  rows="6"
                  className="w-full border border-[var(--chemvibe-border)] rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-card)] px-3 py-2 text-sm text-[var(--chemvibe-ink)] focus:border-[var(--chemvibe-indigo)] focus:ring-1 focus:ring-[var(--chemvibe-indigo)]"
                />
              </div>
              {error && (
                <div role="alert" className="text-[var(--chemvibe-rose)] text-sm">
                  {error}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeEdit}
                  disabled={isSaving(editing.id)}
                  className="px-4 py-2 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-sm font-medium text-[var(--chemvibe-ink-secondary)] transition hover:bg-[var(--chemvibe-bg-secondary)] disabled:opacity-50"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={isSaving(editing.id)}
                  className="px-4 py-2 rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-indigo)] text-sm font-medium text-white transition hover:bg-[var(--chemvibe-indigo)]/90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Speichern
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
