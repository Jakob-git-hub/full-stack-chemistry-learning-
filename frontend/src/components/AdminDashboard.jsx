import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchDrafts, fetchLessonById } from "../services/appwrite";
import {
  generateLesson,
  generateLessonViaSpider,
  publishLesson,
  deleteLesson,
} from "../services/lessonGenerator";
import { formatDate } from "../utils/formatUtils";

const getCategory = (lesson) => lesson.category || "Ohne Kategorie";
const getActivityLabel = (type) =>
  ({
    molecule_builder: "Molekül-Baukasten",
    tutorial: "Geführtes Tutorial",
    quiz: "Multiple-Choice-Quiz",
  })[type || "molecule_builder"] || "Lernaktivität";

// Demo-Drafts, die angezeigt werden, wenn Appwrite nicht konfiguriert ist.
// Damit bleibt das Admin-Dashboard auch ohne Backend nutzbar (Demo-Modus).
const DEMO_DRAFTS = [
  {
    id: "demo-1",
    title: "Methan aufbauen",
    category: "Alkane",
    topic: "Kohlenwasserstoffe",
    theory: "Einführung in Methan und seine Bindungen.",
    createdAt: "2026-03-10T12:00:00.000Z",
    challenge: { question: "Baue ein Methan-Molekül.", difficulty: "easy" },
  },
  {
    id: "demo-2",
    title: "Ester verstehen",
    category: "Ester",
    topic: "Funktionelle Gruppen",
    theory: "Eine Einführung in die Estergruppe.",
    createdAt: "2026-03-11T12:00:00.000Z",
    challenge: { question: "Erkenne die funktionelle Gruppe.", difficulty: "medium" },
  },
  {
    id: "demo-3",
    title: "SN2-Reaktion",
    category: "Nukleophile Substitution",
    topic: "Reaktionsmechanismen",
    theory: "Der SN2-Mechanismus im Überblick.",
    createdAt: "2026-03-12T12:00:00.000Z",
    challenge: { question: "Ordne die Reaktion ein.", difficulty: "hard" },
  },
];

export default function AdminDashboard({ onClose, onPublish }) {
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [publishing, setPublishing] = useState(null);
  const [openingLesson, setOpeningLesson] = useState(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [generationTopic, setGenerationTopic] = useState("");
  const [generationDifficulty, setGenerationDifficulty] = useState("medium");
  const [generationType, setGenerationType] = useState("molecule_builder");
  const [generationFormat, setGenerationFormat] = useState("single");
  const [generationFormats, setGenerationFormats] = useState([
    "molecule_builder",
  ]);
  const [generationMethod, setGenerationMethod] = useState("spider");
  const [generating, setGenerating] = useState(false);
  const [generationSuccess, setGenerationSuccess] = useState("");

  const loadDrafts = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchDrafts();
      setDrafts(data || []);
      setError(null);
    } catch (err) {
      console.error("Fehler beim Laden der Drafts:", err);
      // Demo-Modus-Fallback: Wenn Appwrite nicht konfiguriert ist, Demo-Daten anzeigen
      // statt eines Fehlerbanners, damit das Dashboard nutzbar bleibt.
      setDrafts(DEMO_DRAFTS);
      setError(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => loadDrafts(), 0);
    return () => clearTimeout(timer);
  }, [loadDrafts]);

  useEffect(() => {
    if (!selectedLesson) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSelectedLesson(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedLesson]);

  const categories = useMemo(
    () => [...new Set(drafts.map(getCategory))].sort((a, b) => a.localeCompare(b)),
    [drafts]
  );

  const visibleDrafts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return drafts
      .filter((lesson) => {
        const matchesCategory =
          categoryFilter === "all" || getCategory(lesson) === categoryFilter;
        const searchableText = [
          lesson.title,
          lesson.category,
          lesson.topic,
          lesson.theory,
          lesson.challenge?.question,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase();
        return matchesCategory && (!query || searchableText.includes(query));
      })
      .sort((a, b) => {
        if (sortOrder === "title") return (a.title ?? "").localeCompare(b.title ?? "");
        const dateDifference =
          new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
        return sortOrder === "oldest" ? dateDifference : -dateDifference;
      });
  }, [categoryFilter, drafts, search, sortOrder]);

  const newestDraft = useMemo(
    () =>
      drafts.reduce((latest, lesson) => {
        if (!latest) return lesson;
        return new Date(lesson.createdAt || 0) > new Date(latest.createdAt || 0)
          ? lesson
          : latest;
      }, null),
    [drafts]
  );

  const handleViewLesson = async (lesson) => {
    try {
      setOpeningLesson(lesson.id);
      setError(null);
      const fullLesson = await fetchLessonById(lesson.id);
      setSelectedLesson(fullLesson);
    } catch (err) {
      console.error("Fehler beim Laden der Lektion:", err);
      setError("Lektion konnte nicht geladen werden.");
    } finally {
      setOpeningLesson(null);
    }
  };

  const handlePublish = async (lessonId) => {
    setPublishing(lessonId);
    setError(null);
    try {
      await publishLesson(lessonId);

      setDrafts((previousDrafts) =>
        previousDrafts.filter((draft) => draft.id !== lessonId)
      );
      setSelectedLesson(null);
      onPublish?.();
    } catch (err) {
      console.error("Fehler beim Veröffentlichen:", err);
      setError("Veröffentlichung fehlgeschlagen.");
    } finally {
      setPublishing(null);
    }
  };

  const handleDelete = async (lessonId) => {
    if (!window.confirm("Diese Lektion wirklich löschen?")) return;

    setError(null);
    try {
      await deleteLesson(lessonId);
      setDrafts((previousDrafts) =>
        previousDrafts.filter((draft) => draft.id !== lessonId)
      );
      setSelectedLesson(null);
    } catch (err) {
      console.error("Fehler beim Löschen:", err);
      setError("Löschen fehlgeschlagen.");
    }
  };

  const handleGenerate = async (event) => {
    event.preventDefault();
    setError(null);
    setGenerationSuccess("");
    const topic = generationTopic.trim();
    if (!topic) {
      setError("Bitte gib ein Thema ein.");
      return;
    }

    setGenerating(true);
    try {
      const lesson =
        generationMethod === "spider"
          ? await generateLessonViaSpider({
              topic,
              difficulty: generationDifficulty,
              lessonType: generationType,
              lessonFormat: generationFormat,
              formats: generationFormats,
            })
          : await generateLesson({
              topic,
              difficulty: generationDifficulty,
              lessonType: generationType,
              lessonFormat: generationFormat,
              formats: generationFormats,
            });
      setGenerationTopic("");
      setGenerationSuccess(`„${lesson.title}“ wurde als Entwurf erstellt.`);
      await loadDrafts();
    } catch (err) {
      console.error("Fehler beim Generieren der Lektion:", err);
      setError(err.message || "Lektion konnte nicht generiert werden.");
    } finally {
      setGenerating(false);
    }
  };

  const renderDraftCard = (lesson, index) => {
    const challenge = lesson.challenge || {};

    return (
      <article
        key={lesson.id}
        className="group flex flex-col overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-[0_8px_30px_-20px_rgba(70,50,35,0.28)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_42px_-24px_rgba(70,50,35,0.38)]"
      >
        <div className="h-1.5 bg-gradient-to-r from-rose-300 via-amber-300 to-emerald-300" />
        <div className="flex flex-1 flex-col p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-amber-800 ring-1 ring-inset ring-amber-200">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Entwurf
              </span>
              <span className="max-w-[170px] truncate rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
                {getCategory(lesson)}
              </span>
            </div>
            <span className="pt-1 text-xs font-medium tabular-nums text-stone-400">
              {String(index + 1).padStart(2, "0")}
            </span>
          </div>

          <h3 className="text-xl font-bold leading-snug tracking-tight text-stone-900">
            {lesson.title || "Unbenannte Lektion"}
          </h3>
          <p className="mt-2 line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-stone-600">
            {lesson.theory?.trim() || "Für diesen Entwurf gibt es noch keine Theorie."}
          </p>

          {challenge.question && (
            <div className="mt-5 rounded-2xl bg-indigo-50/80 p-4 ring-1 ring-inset ring-indigo-100">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-500">
                Challenge
              </p>
              <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-5 text-indigo-950">
                {challenge.question}
              </p>
            </div>
          )}

          <div className="mt-auto pt-5">
            <div className="mb-4 flex items-center justify-between border-t border-stone-100 pt-4 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">◷</span>
                {formatDate(lesson.createdAt)}
              </span>
              {challenge.difficulty && (
                <span className="rounded-full bg-stone-100 px-2.5 py-1 font-semibold capitalize text-stone-600">
                  {challenge.difficulty}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleViewLesson(lesson)}
                disabled={openingLesson === lesson.id}
                className="flex-1 rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-semibold text-stone-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-wait disabled:opacity-60"
              >
                {openingLesson === lesson.id ? "Öffnet…" : "Vorschau"}
              </button>
              <button
                type="button"
                onClick={() => handlePublish(lesson.id)}
                disabled={publishing === lesson.id}
                className="flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-900/10 transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
              >
                {publishing === lesson.id ? "Wird live…" : "Veröffentlichen"}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(lesson.id)}
                aria-label={`Lektion ${lesson.title || ""} löschen`}
                title="Entwurf löschen"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-rose-100 text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  const renderDetailModal = () => {
    if (!selectedLesson) return null;

    const challenge = selectedLesson.challenge || {};

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 p-3 backdrop-blur-sm sm:p-6"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedLesson(null);
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="lesson-preview-title"
          className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2rem] bg-[#fffdf9] shadow-2xl"
        >
          <header className="flex items-start justify-between gap-4 border-b border-stone-200 px-6 py-5 sm:px-8">
            <div className="min-w-0">
              <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-amber-800 ring-1 ring-inset ring-amber-200">
                Entwurf · Vorschau
              </span>
              <h2
                id="lesson-preview-title"
                className="mt-3 text-2xl font-bold tracking-tight text-stone-900"
              >
                {selectedLesson.title}
              </h2>
              <p className="mt-1 text-sm text-stone-500">
                {getCategory(selectedLesson)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedLesson(null)}
              aria-label="Vorschau schließen"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-stone-100 text-xl text-stone-600 transition hover:bg-stone-200"
            >
              ×
            </button>
          </header>

          <div className="overflow-y-auto px-6 py-6 sm:px-8">
            <div className="rounded-2xl bg-amber-50/70 p-5 ring-1 ring-inset ring-amber-100 sm:p-6">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">
                Theorie
              </p>
              <p className="mt-3 whitespace-pre-wrap text-[15px] leading-7 text-stone-700">
                {selectedLesson.theory || "Keine Theorie hinterlegt."}
              </p>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">
                    Übung
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-stone-900">
                    {getActivityLabel(challenge.type)}
                  </h3>
                </div>
                {challenge.difficulty && (
                  <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold capitalize text-indigo-700">
                    {challenge.difficulty}
                  </span>
                )}
              </div>
              <p className="mt-4 rounded-2xl border border-stone-200 bg-white p-4 leading-6 text-stone-700">
                {challenge.question || "Keine Frage hinterlegt."}
              </p>

              {challenge.type === "tutorial" ? (
                <ol className="mt-4 space-y-3">
                  {(challenge.steps || []).map((step, index) => (
                    <li key={`${step.title}-${index}`} className="rounded-2xl bg-stone-100/80 p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                        Schritt {index + 1} · {step.title}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-stone-700">
                        {step.content}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : challenge.type === "quiz" ? (
                <div className="mt-4 space-y-3">
                  <ul className="space-y-2">
                    {(challenge.options || []).map((option) => (
                      <li
                        key={option.id}
                        className={`rounded-xl p-3 text-sm ${
                          option.id === challenge.correct_option_id
                            ? "bg-emerald-50 font-semibold text-emerald-800"
                            : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {option.text}
                      </li>
                    ))}
                  </ul>
                  {challenge.explanation && (
                    <p className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900">
                      {challenge.explanation}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-stone-100/80 p-4">
                      <dt className="text-xs font-semibold text-stone-500">Ziel-SMILES</dt>
                      <dd className="mt-1 break-all font-mono text-sm text-stone-800">
                        {challenge.target_smiles || "—"}
                      </dd>
                    </div>
                    <div className="rounded-2xl bg-stone-100/80 p-4">
                      <dt className="text-xs font-semibold text-stone-500">
                        Ziel-Bindungen
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-stone-800">
                        {challenge.target_bonds ?? "—"}
                      </dd>
                    </div>
                  </dl>
                  {[
                    ["Ziel-Atome", challenge.target_atoms, (atom) => `${atom.type} (${atom.x}, ${atom.y})`],
                    ["Palette", challenge.palette_atoms, (atom) => `${atom.symbol || atom.type} · ${atom.name || ""}`],
                    ["Vorgeplatzte Atome", challenge.preplaced_atoms, (atom) => `${atom.type} (${atom.x}, ${atom.y})`],
                  ].map(([label, atoms, describeAtom]) => (
                    <div key={label} className="mt-5">
                      <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-500">
                        {label}
                      </h4>
                      {atoms?.length ? (
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {atoms.map((atom, index) => (
                            <li
                              key={`${label}-${index}`}
                              className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-stone-700 ring-1 ring-inset ring-stone-200"
                            >
                              {describeAtom(atom)}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-stone-400">Keine Angaben</p>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          <footer className="flex flex-col-reverse gap-2 border-t border-stone-200 bg-white px-6 py-4 sm:flex-row sm:justify-end sm:px-8">
            <button
              type="button"
              onClick={() => setSelectedLesson(null)}
              className="rounded-xl border border-stone-200 px-5 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              Zurück zur Übersicht
            </button>
            <button
              type="button"
              onClick={() => handlePublish(selectedLesson.id)}
              disabled={publishing === selectedLesson.id}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {publishing === selectedLesson.id ? "Wird veröffentlicht…" : "Lektion veröffentlichen"}
            </button>
          </footer>
        </section>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f7f5f0] text-stone-900">
      <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-[#fffdf9]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              title="Zurück zur App"
              aria-label="Zurück zur App"
              className="grid h-10 w-10 place-items-center rounded-xl border border-stone-200 bg-white text-lg text-stone-600 transition hover:bg-stone-100"
            >
              ←
            </button>
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-rose-400 via-amber-400 to-emerald-400 text-lg font-black text-white shadow-sm">
              C
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-stone-900">
                ChemVibe
              </p>
              <p className="text-xs font-medium text-stone-500">Content studio</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Admin-Modus
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-3 py-2 text-sm font-semibold text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 sm:px-4"
            >
              Admin verlassen
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-8 sm:px-8 sm:pt-12">
        <section className="relative overflow-hidden rounded-[2rem] bg-[#252a46] px-6 py-8 text-white shadow-[0_24px_70px_-38px_rgba(37,42,70,0.65)] sm:px-10 sm:py-10">
          <div className="pointer-events-none absolute -right-10 -top-24 h-72 w-72 rounded-full bg-rose-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-36 right-1/3 h-64 w-64 rounded-full bg-amber-300/15 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="mb-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-amber-200">
                <span className="h-px w-6 bg-amber-200/70" />
                ChemVibe · Redaktion
              </p>
              <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
                Gute Lektionen
                <span className="block text-rose-200">beginnen hier.</span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-indigo-100/80 sm:text-base">
                Prüfe neue Chemie-Inhalte, wirf einen Blick auf die Challenges und
                bringe fertige Lektionen mit einem Klick in den Lernpfad.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <button
                type="button"
                onClick={loadDrafts}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/15 disabled:cursor-wait disabled:opacity-60"
              >
                <span aria-hidden="true" className={loading ? "animate-spin" : ""}>
                  ↻
                </span>
                Aktualisieren
              </button>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="generate-lesson-title"
          className="mt-7 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-[0_8px_30px_-24px_rgba(70,50,35,0.3)] sm:p-7"
        >
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">
              KI-Lektionsgenerator
            </p>
            <h2
              id="generate-lesson-title"
              className="mt-1 text-xl font-black tracking-tight text-stone-900"
            >
              Neue Lektion erstellen
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              Das Thema wird recherchiert und als Entwurf zur Prüfung gespeichert.
            </p>
          </div>
          <form onSubmit={handleGenerate} className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_180px_190px_auto] lg:items-end">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-stone-700">
                Chemie-Thema
              </span>
              <input
                type="text"
                value={generationTopic}
                onChange={(event) => setGenerationTopic(event.target.value)}
                placeholder="z. B. Nukleophile Substitution"
                required
                className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-stone-700">
                Schwierigkeitsgrad
              </span>
              <select
                value={generationDifficulty}
                onChange={(event) => setGenerationDifficulty(event.target.value)}
                className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
              >
                <option value="easy">Einfach</option>
                <option value="medium">Mittel</option>
                <option value="hard">Schwer</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-stone-700">
                Lektionsformat
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGenerationFormat("single")}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-all border ${
                  generationFormat === "single"
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white/70 text-gray-700 border-white/40 hover:bg-white/80"
                }`}
                >
                Einzelaktivität
                </button>
                <button
                  type="button"
                  onClick={() => setGenerationFormat("combined")}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-all border ${
                  generationFormat === "combined"
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white/70 text-gray-700 border-white/40 hover:bg-white/80"
                }`}
                >
                Kombiniert
                </button>
              </div>
            </label>
            {generationFormat === "combined" ? (
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-stone-700">
                Aktivitätstypen
                </span>
                <div className="grid gap-2 grid-cols-3">
                {["molecule_builder", "tutorial", "quiz"].map((type) => (
                  <label
                    key={type}
                    className="flex items-center gap-2 rounded-xl border p-2 text-sm cursor-pointer transition hover:bg-amber-50"
                  >
                    <input
                      type="checkbox"
                      checked={generationFormats.includes(type)}
                      onChange={(event) => {
                        if (event.target.checked) {
                          setGenerationFormats((prev) => [...prev, type]);
                        } else {
                          setGenerationFormats((prev) =>
                            prev.filter((t) => t !== type)
                          );
                        }
                      }}
                      className="rounded text-stone-700 focus:ring-indigo-300"
                    />
                    <span>{getActivityLabel(type)}</span>
                  </label>
                ))}
                </div>
              </label>
            ) : (
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-stone-700">
                Lektionstyp
                </span>
                <select
                value={generationType}
                onChange={(event) => setGenerationType(event.target.value)}
                className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                >
                <option value="molecule_builder">Molekül-Baukasten</option>
                <option value="tutorial">Geführtes Tutorial</option>
                <option value="quiz">Multiple-Choice-Quiz</option>
                </select>
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-stone-700">
                Generierungsmethode
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGenerationMethod("spider")}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-all border ${
                    generationMethod === "spider"
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white/70 text-stone-700 border-white/40 hover:bg-white/80"
                  }`}
                >
                  Spider (Scrapy)
                </button>
                <button
                  type="button"
                  onClick={() => setGenerationMethod("agent")}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-all border ${
                    generationMethod === "agent"
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white/70 text-stone-700 border-white/40 hover:bg-white/80"
                  }`}
                >
                  Agent (Zyte)
                </button>
              </div>
            </label>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm shadow-emerald-900/10 transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
            >
              {generating ? "Wird erstellt…" : "Lektion generieren"}
            </button>
          </form>
        </section>

        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
          >
            <div className="flex gap-3">
              <span aria-hidden="true" className="font-bold">!</span>
              <p>{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Fehlermeldung schließen"
              className="text-rose-600 hover:text-rose-900"
            >
              ×
            </button>
          </div>
        )}
        {generationSuccess && (
          <p
            role="status"
            className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm font-medium text-emerald-900"
          >
            {generationSuccess}
          </p>
        )}

        <section aria-label="Entwurfsübersicht" className="mt-7 grid gap-4 sm:grid-cols-3">
          {[
            {
              label: "Zu prüfen",
              value: loading ? "…" : drafts.length,
              detail: "Entwürfe warten auf Review",
              icon: "✳",
              color: "bg-amber-100 text-amber-800",
            },
            {
              label: "Themenbereiche",
              value: loading ? "…" : categories.length,
              detail: "Verschiedene Kategorien",
              icon: "◈",
              color: "bg-indigo-100 text-indigo-800",
            },
            {
              label: "Zuletzt eingegangen",
              value: loading ? "…" : formatDate(newestDraft?.createdAt),
              detail: newestDraft?.title || "Noch keine Entwürfe",
              icon: "↗",
              color: "bg-emerald-100 text-emerald-800",
            },
          ].map((stat) => (
            <article
              key={stat.label}
              className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-[0_8px_30px_-24px_rgba(70,50,35,0.3)] sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-stone-500">{stat.label}</p>
                  <p className="mt-2 text-3xl font-black tracking-tight text-stone-900">
                    {stat.value}
                  </p>
                </div>
                <span className={`grid h-11 w-11 place-items-center rounded-2xl text-lg ${stat.color}`}>
                  {stat.icon}
                </span>
              </div>
              <p className="mt-3 truncate text-xs text-stone-500">{stat.detail}</p>
            </article>
          ))}
        </section>

        <section className="mt-10">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-black tracking-tight text-stone-900">
                  Entwürfe
                </h2>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold tabular-nums text-stone-600 ring-1 ring-inset ring-stone-200">
                  {loading ? "…" : visibleDrafts.length}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-stone-500">
                Öffne eine Vorschau oder veröffentliche geprüfte Inhalte.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-[minmax(220px,1fr)_170px_160px] lg:w-[660px]">
              <label className="relative block">
                <span className="sr-only">Entwürfe durchsuchen</span>
                <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400">
                  ⌕
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Titel, Thema oder Text…"
                  className="h-11 w-full rounded-xl border border-stone-200 bg-white pl-10 pr-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                />
              </label>
              <label>
                <span className="sr-only">Nach Kategorie filtern</span>
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                >
                  <option value="all">Alle Kategorien</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">Entwürfe sortieren</span>
                <select
                  value={sortOrder}
                  onChange={(event) => setSortOrder(event.target.value)}
                  className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-700 outline-none focus:border-indigo-300 focus:ring-4 focus:ring-indigo-100"
                >
                  <option value="newest">Neueste zuerst</option>
                  <option value="oldest">Älteste zuerst</option>
                  <option value="title">Titel A–Z</option>
                </select>
              </label>
            </div>
          </div>

          {loading ? (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-[340px] animate-pulse rounded-3xl border border-stone-200 bg-white p-6"
                >
                  <div className="h-5 w-28 rounded-full bg-stone-200" />
                  <div className="mt-7 h-6 w-3/4 rounded bg-stone-200" />
                  <div className="mt-3 h-4 w-full rounded bg-stone-100" />
                  <div className="mt-2 h-4 w-5/6 rounded bg-stone-100" />
                  <div className="mt-8 h-20 rounded-2xl bg-indigo-50" />
                  <div className="mt-8 h-10 rounded-xl bg-stone-100" />
                </div>
              ))}
            </div>
          ) : drafts.length === 0 ? (
            <div className="rounded-[2rem] border border-dashed border-stone-300 bg-white/70 px-6 py-16 text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-emerald-50 text-3xl text-emerald-700">
                ✓
              </span>
              <h3 className="mt-5 text-xl font-bold text-stone-900">Alles aufgeräumt</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500">
                Es warten gerade keine Entwürfe auf Review. Neue generierte Inhalte
                erscheinen hier automatisch.
              </p>
              <p className="mt-5 inline-block rounded-lg bg-stone-100 px-3 py-2 font-mono text-xs text-stone-600">
                POST /generate-agent-lesson
              </p>
            </div>
          ) : visibleDrafts.length === 0 ? (
            <div className="rounded-3xl border border-stone-200 bg-white px-6 py-14 text-center">
              <span className="text-3xl" aria-hidden="true">⌕</span>
              <h3 className="mt-3 text-lg font-bold text-stone-900">Nichts gefunden</h3>
              <p className="mt-1 text-sm text-stone-500">
                Passe deine Suche oder den ausgewählten Themenbereich an.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("all");
                }}
                className="mt-4 text-sm font-bold text-indigo-700 hover:text-indigo-900"
              >
                Filter zurücksetzen
              </button>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {visibleDrafts.map(renderDraftCard)}
            </div>
          )}
        </section>
      </main>
      {renderDetailModal()}
    </div>
  );
}
