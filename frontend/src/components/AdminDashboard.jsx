import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchDrafts, DEMO_DRAFTS, fetchLessonById } from "../services/appwrite";
import {
  generateLesson,
  generateLessonViaSpider,
  publishLesson,
  deleteLesson,
} from "../services/lessonGenerator";
import LearningTreeEditor from "./LearningTreeEditor";
import { formatDate } from "../utils/formatUtils";

const getCategory = (lesson) => lesson.category || "Ohne Kategorie";
const getActivityLabel = (type) =>
  ({
    molecule_builder: "Molekül-Baukasten",
    tutorial: "Geführtes Tutorial",
    quiz: "Multiple-Choice-Quiz",
  })[type || "molecule_builder"] || "Lernaktivität";

// ---------------------------------------------------------------------------
// SVG-Icons für UI-Aktionen (stroke-basiert, currentColor)
// ---------------------------------------------------------------------------
const ArrowLeftIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

const RefreshIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M1 4v6a5 5 0 0 0 5 5h6" />
    <polyline points="13 5 18 5 13 10" />
  </svg>
);

const SearchIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const PlusIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const DiamondIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="16 2 22 12 16 22 10 12" />
  </svg>
);

const MoleculeIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="4" strokeWidth="0" />
    <circle cx="5" cy="5" r="2" strokeWidth="0" />
    <circle cx="19" cy="19" r="2" strokeWidth="0" />
    <line x1="5" y1="5" x2="12" y2="12" />
    <line x1="12" y1="12" x2="19" y2="19" />
  </svg>
);

const ArrowUpRightIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <line x1="17" y1="7" x2="7" y2="17" />
    <polyline points="17 7 7 7 7 17" />
  </svg>
);

const ReviewIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M9 12l2 2 4-4" />
    <circle cx="5" cy="5" r="2" />
  </svg>
);

const CategoryIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="4" />
    <path d="M5 20V10L12 3l7 7v10" />
  </svg>
);

const InboxIcon = ({ className = "" }) => (
  <svg
    className={`w-5 h-5 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="22 12 16 12 14 15 17 21" />
    <path d="M3 3l7 7" />
  </svg>
);

const CheckIcon = ({ className = "" }) => (
  <svg
    className={`w-4 h-4 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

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
  const [view, setView] = useState("drafts");

  const loadDrafts = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchDrafts();
      setDrafts(data || []);
      setError(null);
    } catch (err) {
      console.error("Fehler beim Laden der Drafts:", err);
      // Demo-Modus-Fallback: wenn Appwrite nicht konfiguriert oder nicht
      // erreichbar ist, werden Demo-Entwürfe angezeigt, damit das Dashboard
      // nicht leer bleibt (siehe copilot-instructions Demo-Modus-Regel).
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
      setError(
        err.message === "Load failed"
          ? "Backend nicht erreichbar. Bitte prüfe, ob der Heroku-Dienst läuft, und versuche es erneut."
          : err.message || "Lektion konnte nicht generiert werden."
      );
    } finally {
      setGenerating(false);
    }
  };

  const renderDraftCard = (lesson, index) => {
    const challenge = lesson.challenge || {};

    return (
      <article
        key={lesson.id}
        className="group flex flex-col overflow-hidden rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] shadow-[var(--chemvibe-shadow)] transition duration-200 hover:-translate-y-1 hover:shadow-[var(--chemvibe-shadow-hover)]"
      >
        <div className="h-1.5 bg-gradient-to-r from-[var(--chemvibe-rose-soft)] via-[var(--chemvibe-amber-soft)] to-[var(--chemvibe-emerald-soft)]" />
        <div className="flex flex-1 flex-col p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--chemvibe-amber-soft)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--chemvibe-amber)] ring-1 ring-inset ring-[var(--chemvibe-amber-soft)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--chemvibe-amber)]" />
                Entwurf
              </span>
              <span className="max-w-[170px] truncate rounded-full bg-[var(--chemvibe-muted-soft)] px-2.5 py-1 text-xs font-medium text-[var(--chemvibe-muted)]">
                {getCategory(lesson)}
              </span>
            </div>
            <span className="pt-1 text-xs font-medium tabular-nums text-[var(--chemvibe-muted-soft)]">
              {String(index + 1).padStart(2, "0")}
            </span>
          </div>

          <h3 className="text-xl font-bold leading-snug tracking-tight text-[var(--chemvibe-ink)] chemvibe-serif">
            {lesson.title || "Unbenannte Lektion"}
          </h3>
          <p className="mt-2 line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-[var(--chemvibe-muted)]">
            {lesson.theory?.trim() || "Für diesen Entwurf gibt es noch keine Theorie."}
          </p>

          {challenge.question && (
            <div className="mt-5 rounded-2xl bg-[var(--chemvibe-indigo-soft)]/80 p-4 ring-1 ring-inset ring-[var(--chemvibe-indigo-soft)]">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--chemvibe-indigo)]">
                Challenge
              </p>
              <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-5 text-[var(--chemvibe-indigo)]">
                {challenge.question}
              </p>
            </div>
          )}

          <div className="mt-auto pt-5">
            <div className="mb-4 flex items-center justify-between border-t border-[var(--chemvibe-border)] pt-4 text-xs text-[var(--chemvibe-muted-soft)]">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">◷</span>
                {formatDate(lesson.createdAt)}
              </span>
              {challenge.difficulty && (
                <span className="rounded-full bg-[var(--chemvibe-muted-soft)] px-2.5 py-1 font-semibold capitalize text-[var(--chemvibe-muted)]">
                  {challenge.difficulty}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleViewLesson(lesson)}
                disabled={openingLesson === lesson.id}
                className="flex-1 rounded-xl border border-[var(--chemvibe-border)] px-3 py-2.5 text-sm font-semibold text-[var(--chemvibe-ink-secondary)] transition hover:border-[var(--chemvibe-indigo)] hover:bg-[var(--chemvibe-indigo-soft)] hover:text-[var(--chemvibe-indigo)] disabled:cursor-wait disabled:opacity-60"
              >
                {openingLesson === lesson.id ? "Öffnet…" : "Vorschau"}
              </button>
              <button
                type="button"
                onClick={() => handlePublish(lesson.id)}
                disabled={publishing === lesson.id}
                className="flex-1 rounded-xl bg-[var(--chemvibe-emerald)] px-3 py-2.5 text-sm font-bold text-white shadow-sm shadow-[var(--chemvibe-shadow)] transition hover:bg-[var(--chemvibe-emerald)]/90 disabled:cursor-wait disabled:opacity-60"
              >
                {publishing === lesson.id ? "Wird live…" : "Veröffentlichen"}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(lesson.id)}
                aria-label={`Lektion ${lesson.title || ""} löschen`}
                title="Entwurf löschen"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--chemvibe-border)] text-[var(--chemvibe-ink-secondary)] transition hover:border-[var(--chemvibe-indigo)] hover:bg-[var(--chemvibe-indigo-soft)]"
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
        className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--chemvibe-card)]/90 p-3 backdrop-blur-sm sm:p-6"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedLesson(null);
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="lesson-preview-title"
          className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[2rem] bg-[var(--chemvibe-card)] shadow-[var(--chemvibe-shadow)]"
        >
          <header className="flex items-start justify-between gap-4 border-b border-[var(--chemvibe-border)] px-6 py-5 sm:px-8">
            <div className="min-w-0">
              <span className="inline-flex rounded-full bg-[var(--chemvibe-amber-soft)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--chemvibe-amber)] ring-1 ring-inset ring-[var(--chemvibe-amber-soft)]">
                Entwurf · Vorschau
              </span>
              <h2
                id="lesson-preview-title"
                className="mt-3 text-2xl font-bold tracking-tight text-[var(--chemvibe-ink)] chemvibe-serif"
              >
                {selectedLesson.title}
              </h2>
              <p className="mt-1 text-sm text-[var(--chemvibe-muted)]">
                {getCategory(selectedLesson)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedLesson(null)}
              aria-label="Vorschau schließen"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--chemvibe-muted-soft)] text-xl text-[var(--chemvibe-muted)] transition hover:bg-[var(--chemvibe-muted-soft)]/80"
            >
              ×
            </button>
          </header>

          <div className="overflow-y-auto px-6 py-6 sm:px-8">
            <div className="rounded-2xl bg-[var(--chemvibe-amber-soft)]/70 p-5 ring-1 ring-inset ring-[var(--chemvibe-amber-soft)] sm:p-6">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--chemvibe-amber)]">
                Theorie
              </p>
              <p className="mt-3 whitespace-pre-wrap text-[15px] leading-7 text-[var(--chemvibe-ink)]">
                {selectedLesson.theory || "Keine Theorie hinterlegt."}
              </p>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--chemvibe-indigo)]">
                    Übung
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-[var(--chemvibe-ink)] chemvibe-serif">
                    {getActivityLabel(challenge.type)}
                  </h3>
                </div>
                {challenge.difficulty && (
                  <span className="rounded-full bg-[var(--chemvibe-indigo-soft)] px-3 py-1.5 text-xs font-semibold capitalize text-[var(--chemvibe-indigo)]">
                    {challenge.difficulty}
                  </span>
                )}
              </div>
              <p className="mt-4 rounded-2xl border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] p-4 leading-6 text-[var(--chemvibe-ink-secondary)]">
                {challenge.question || "Keine Frage hinterlegt."}
              </p>

              {challenge.type === "tutorial" ? (
                <ol className="mt-4 space-y-3">
                  {(challenge.steps || []).map((step, index) => (
                    <li key={`${step.title}-${index}`} className="rounded-2xl bg-[var(--chemvibe-muted-soft)]/80 p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--chemvibe-muted)]">
                        Schritt {index + 1} · {step.title}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--chemvibe-ink-secondary)]">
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
                            ? "bg-[var(--chemvibe-emerald-soft)] font-semibold text-[var(--chemvibe-emerald)]"
                            : "bg-[var(--chemvibe-muted-soft)] text-[var(--chemvibe-muted)]"
                        }`}
                      >
                        {option.text}
                      </li>
                    ))}
                  </ul>
                  {challenge.explanation && (
                    <p className="rounded-xl bg-[var(--chemvibe-indigo-soft)] p-3 text-sm text-[var(--chemvibe-indigo)]">
                      {challenge.explanation}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-[var(--chemvibe-muted-soft)]/80 p-4">
                      <dt className="text-xs font-semibold text-[var(--chemvibe-muted-soft)]">Ziel-SMILES</dt>
                      <dd className="mt-1 break-all font-mono text-sm text-[var(--chemvibe-ink-secondary)]">
                        {challenge.target_smiles || "—"}
                      </dd>
                    </div>
                    <div className="rounded-2xl bg-[var(--chemvibe-muted-soft)]/80 p-4">
                      <dt className="text-xs font-semibold text-[var(--chemvibe-muted-soft)]">
                        Ziel-Bindungen
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-[var(--chemvibe-ink-secondary)]">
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
                      <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--chemvibe-muted)]">
                        {label}
                      </h4>
                      {atoms?.length ? (
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {atoms.map((atom, index) => (
                            <li
                              key={`${label}-${index}`}
                              className="rounded-full bg-[var(--chemvibe-card)] px-3 py-1.5 text-xs font-medium text-[var(--chemvibe-ink-secondary)] ring-1 ring-inset ring-[var(--chemvibe-border)]"
                            >
                              {describeAtom(atom)}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-[var(--chemvibe-muted-soft)]">Keine Angaben</p>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          <footer className="flex flex-col-reverse gap-2 border-t border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-6 py-4 sm:flex-row sm:justify-end sm:px-8">
            <button
              type="button"
              onClick={() => setSelectedLesson(null)}
              className="rounded-xl border border-[var(--chemvibe-border)] px-5 py-2.5 text-sm font-semibold text-[var(--chemvibe-ink-secondary)] transition hover:bg-[var(--chemvibe-muted-soft)]"
            >
              Zurück zur Übersicht
            </button>
            <button
              type="button"
              onClick={() => handlePublish(selectedLesson.id)}
              disabled={publishing === selectedLesson.id}
              className="rounded-xl bg-[var(--chemvibe-emerald)] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--chemvibe-emerald)]/90 disabled:opacity-60"
            >
              {publishing === selectedLesson.id ? "Wird veröffentlicht…" : "Lektion veröffentlichen"}
            </button>
          </footer>
        </section>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
      <header className="sticky top-0 z-40 border-b border-[var(--chemvibe-border)] bg-[var(--chemvibe-glass)] backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              title="Zurück zur App"
              aria-label="Zurück zur App"
              className="grid h-10 w-10 place-items-center rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] text-lg text-[var(--chemvibe-ink-secondary)] transition hover:bg-[var(--chemvibe-card-hover)]"
            >
              <ArrowLeftIcon />
            </button>
            <div className="grid h-10 w-10 place-items-center rounded-[var(--chemvibe-radius-lg)] bg-gradient-to-br from-[var(--chemvibe-rose)] via-[var(--chemvibe-amber)] to-[var(--chemvibe-emerald)] text-lg font-black text-white shadow-sm">
              <MoleculeIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-[var(--chemvibe-ink)] chemvibe-serif">
                ChemVibe
              </p>
              <p className="text-xs font-medium text-[var(--chemvibe-muted)]">Content studio</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-2 rounded-full bg-[var(--chemvibe-emerald-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--chemvibe-emerald)] ring-1 ring-inset ring-[var(--chemvibe-border)] sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--chemvibe-emerald)]" />
              Admin-Modus
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-3 py-2 text-sm font-semibold text-[var(--chemvibe-ink-secondary)] transition hover:bg-[var(--chemvibe-muted-soft)] hover:text-[var(--chemvibe-ink)] sm:px-4"
            >
              Admin verlassen
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-8 sm:px-8 sm:pt-12">
        <section className="relative overflow-hidden rounded-[2rem] bg-[var(--chemvibe-indigo)] px-6 py-8 text-white shadow-[0_24px_70px_-38px_rgba(37,42,70,0.65)] sm:px-10 sm:py-10">
          <div className="pointer-events-none absolute -right-10 -top-24 h-72 w-72 rounded-full bg-[var(--chemvibe-rose)]/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-36 right-1/3 h-64 w-64 rounded-full bg-[var(--chemvibe-amber)]/15 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="mb-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--chemvibe-amber)]">
                <span className="h-px w-6 bg-[var(--chemvibe-amber)]/70" />
                ChemVibe · Redaktion
              </p>
              <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
                Gute Lektionen
                <span className="block text-[var(--chemvibe-rose)]/20">beginnen hier.</span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-[var(--chemvibe-muted-soft)] sm:text-base">
                Prüfe neue Chemie-Inhalte, wirf einen Blick auf die Challenges und
                bringe fertige Lektionen mit einem Klick in den Lernpfad.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <button
                type="button"
                onClick={loadDrafts}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-glass)] px-4 py-3 text-sm font-bold text-[var(--chemvibe-ink)] transition hover:bg-[var(--chemvibe-glass-strong)] disabled:cursor-wait disabled:opacity-60"
              >
                <RefreshIcon className={loading ? "animate-spin" : ""} />
                Aktualisieren
              </button>
            </div>
          </div>
        </section>

        <div className="mt-7 flex gap-2 border-b border-[var(--chemvibe-border)] pb-2">
          <button
            type="button"
            onClick={() => setView("drafts")}
            className={`border-b-2 px-3 py-2 text-sm font-medium transition ${
              view === "drafts"
                ? "border-[var(--chemvibe-indigo)] text-[var(--chemvibe-indigo)]"
                : "border-transparent text-[var(--chemvibe-ink-secondary)] hover:text-[var(--chemvibe-ink)] hover:bg-[var(--chemvibe-muted-soft)] rounded-[var(--chemvibe-radius-sm)]"
            }`}
          >
            Entwürfe
          </button>
          <button
            type="button"
            onClick={() => setView("tree")}
            className={`border-b-2 px-3 py-2 text-sm font-medium transition ${
              view === "tree"
                ? "border-[var(--chemvibe-indigo)] text-[var(--chemvibe-indigo)]"
                : "border-transparent text-[var(--chemvibe-ink-secondary)] hover:text-[var(--chemvibe-ink)] hover:bg-[var(--chemvibe-muted-soft)] rounded-[var(--chemvibe-radius-sm)]"
            }`}
          >
            Lernbaum bearbeiten
          </button>
        </div>

        {view === "drafts" && (
          <>
            <section
              aria-labelledby="generate-lesson-title"
          className="mt-7 rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] p-5 shadow-sm sm:p-7"
        >
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--chemvibe-emerald)]">
              KI-Lektionsgenerator
            </p>
            <h2
              id="generate-lesson-title"
              className="mt-1 text-xl font-black tracking-tight text-[var(--chemvibe-ink)]"
            >
              Neue Lektion erstellen
            </h2>
            <p className="mt-1 text-sm text-[var(--chemvibe-muted)]">
              Das Thema wird recherchiert und als Entwurf zur Prüfung gespeichert.
            </p>
          </div>
          <form onSubmit={handleGenerate} className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_180px_190px_auto] lg:items-end">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[var(--chemvibe-ink-secondary)]">
                Chemie-Thema
              </span>
              <input
                type="text"
                value={generationTopic}
                onChange={(event) => setGenerationTopic(event.target.value)}
                placeholder="z. B. Nukleophile Substitution"
                required
                className="h-11 w-full rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-3 text-sm text-[var(--chemvibe-ink)] outline-none transition placeholder:text-[var(--chemvibe-muted)] focus:border-[var(--chemvibe-indigo)] focus:ring-4 focus:ring-[var(--chemvibe-indigo-soft)]"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[var(--chemvibe-ink-secondary)]">
                Schwierigkeitsgrad
              </span>
              <select
                value={generationDifficulty}
                onChange={(event) => setGenerationDifficulty(event.target.value)}
                className="h-11 w-full rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-3 text-sm font-medium text-[var(--chemvibe-ink)] outline-none focus:border-[var(--chemvibe-indigo)] focus:ring-4 focus:ring-[var(--chemvibe-indigo-soft)]"
              >
                <option value="easy">Einfach</option>
                <option value="medium">Mittel</option>
                <option value="hard">Schwer</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[var(--chemvibe-ink-secondary)]">
                Lektionsformat
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGenerationFormat("single")}
                className={`flex-1 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold transition-all border ${
                  generationFormat === "single"
                    ? "bg-[var(--chemvibe-indigo)] text-white border-[var(--chemvibe-indigo)]"
                    : "bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)]"
                }`}
                >
                Einzelaktivität
                </button>
                <button
                  type="button"
                  onClick={() => setGenerationFormat("combined")}
                className={`flex-1 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold transition-all border ${
                  generationFormat === "combined"
                    ? "bg-[var(--chemvibe-indigo)] text-white border-[var(--chemvibe-indigo)]"
                    : "bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)]"
                }`}
                >
                Kombiniert
                </button>
              </div>
            </label>
            {generationFormat === "combined" ? (
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[var(--chemvibe-ink-secondary)]">
                Aktivitätstypen
                </span>
                <div className="grid gap-2 grid-cols-3">
                {["molecule_builder", "tutorial", "quiz"].map((type) => (
                  <label
                    key={type}
                    className="flex items-center gap-2 rounded-[var(--chemvibe-radius)] border p-2 text-sm cursor-pointer transition hover:bg-[var(--chemvibe-amber-soft)]"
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
                      className="rounded text-[var(--chemvibe-ink-secondary)] focus:ring-[var(--chemvibe-indigo-soft)]"
                    />
                    <span>{getActivityLabel(type)}</span>
                  </label>
                ))}
                </div>
              </label>
            ) : (
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[var(--chemvibe-ink-secondary)]">
                Lektionstyp
                </span>
                <select
                value={generationType}
                onChange={(event) => setGenerationType(event.target.value)}
                className="h-11 w-full rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-3 text-sm font-medium text-[var(--chemvibe-ink)] outline-none focus:border-[var(--chemvibe-indigo)] focus:ring-4 focus:ring-[var(--chemvibe-indigo-soft)]"
                >
                <option value="molecule_builder">Molekül-Baukasten</option>
                <option value="tutorial">Geführtes Tutorial</option>
                <option value="quiz">Multiple-Choice-Quiz</option>
                </select>
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[var(--chemvibe-ink-secondary)]">
                Generierungsmethode
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGenerationMethod("spider")}
                  className={`flex-1 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold transition-all border ${
                    generationMethod === "spider"
                      ? "bg-[var(--chemvibe-indigo)] text-white border-[var(--chemvibe-indigo)]"
                      : "bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)]"
                  }`}
                >
                  Spider (Scrapy)
                </button>
                <button
                  type="button"
                  onClick={() => setGenerationMethod("agent")}
                  className={`flex-1 py-2 rounded-[var(--chemvibe-radius)] text-sm font-semibold transition-all border ${
                    generationMethod === "agent"
                      ? "bg-[var(--chemvibe-indigo)] text-white border-[var(--chemvibe-indigo)]"
                      : "bg-[var(--chemvibe-glass)] text-[var(--chemvibe-ink-secondary)] border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)]"
                  }`}
                >
                  Agent (Zyte)
                </button>
              </div>
            </label>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-emerald)] px-5 text-sm font-bold text-white shadow-sm shadow-[var(--chemvibe-shadow)] transition hover:bg-[var(--chemvibe-emerald)]/90 disabled:cursor-wait disabled:opacity-60"
            >
              {generating ? "Wird erstellt… (bis zu 1–2 Min.)" : "Lektion generieren"}
            </button>
          </form>
        </section>

        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start justify-between gap-4 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-rose-soft)] bg-[var(--chemvibe-rose-soft)] px-4 py-3.5 text-sm text-[var(--chemvibe-rose)]"
          >
            <div className="flex gap-3">
              <span aria-hidden="true" className="font-bold">!</span>
              <p>{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Fehlermeldung schließen"
              className="text-[var(--chemvibe-rose)] hover:text-[var(--chemvibe-ink)]"
            >
              ×
            </button>
          </div>
        )}
        {generationSuccess && (
          <p
            role="status"
            className="mt-4 rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-emerald-soft)] bg-[var(--chemvibe-emerald-soft)] px-4 py-3.5 text-sm font-medium text-[var(--chemvibe-emerald)]"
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
              icon: <ReviewIcon />,
              color: "text-[var(--chemvibe-amber)]",
            },
            {
              label: "Themenbereiche",
              value: loading ? "…" : categories.length,
              detail: "Verschiedene Kategorien",
              icon: <CategoryIcon />,
              color: "text-[var(--chemvibe-indigo)]",
            },
            {
              label: "Zuletzt eingegangen",
              value: loading ? "…" : formatDate(newestDraft?.createdAt),
              detail: newestDraft?.title || "Noch keine Entwürfe",
              icon: <InboxIcon />,
              color: "text-[var(--chemvibe-emerald)]",
            },
          ].map((stat) => (
            <article
              key={stat.label}
              className="chemvibe-slide p-5 sm:p-6 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[var(--chemvibe-muted)]">{stat.label}</p>
                  <p className="mt-2 text-3xl font-black tracking-tight text-[var(--chemvibe-ink)]">
                    {stat.value}
                  </p>
                </div>
                <span className={`grid h-11 w-11 place-items-center rounded-[var(--chemvibe-radius-lg)] bg-[var(--chemvibe-muted-soft)] ${stat.color}`}>
                  {stat.icon}
                </span>
              </div>
              <p className="mt-3 truncate text-xs text-[var(--chemvibe-muted)]">{stat.detail}</p>
            </article>
          ))}
        </section>

        <section className="mt-10">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-black tracking-tight text-[var(--chemvibe-ink)] chemvibe-serif">
                  Entwürfe
                </h2>
                <span className="rounded-full bg-[var(--chemvibe-card)] px-2.5 py-1 text-xs font-bold tabular-nums text-[var(--chemvibe-muted)] ring-1 ring-inset ring-[var(--chemvibe-border)]">
                  {loading ? "…" : visibleDrafts.length}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-[var(--chemvibe-muted)]">
                Öffne eine Vorschau oder veröffentliche geprüfte Inhalte.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-[minmax(220px,1fr)_170px_160px] lg:w-[660px]">
              <label className="relative block">
                <span className="sr-only">Entwürfe durchsuchen</span>
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--chemvibe-muted)]" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Titel, Thema oder Text…"
                  className="h-11 w-full rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] pl-10 pr-3 text-sm text-[var(--chemvibe-ink)] outline-none transition placeholder:text-[var(--chemvibe-muted)] focus:border-[var(--chemvibe-indigo)] focus:ring-4 focus:ring-[var(--chemvibe-indigo-soft)]"
                />
              </label>
              <label>
                <span className="sr-only">Nach Kategorie filtern</span>
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="h-11 w-full rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-3 text-sm font-medium text-[var(--chemvibe-ink)] outline-none focus:border-[var(--chemvibe-indigo)] focus:ring-4 focus:ring-[var(--chemvibe-indigo-soft)]"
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
                  className="h-11 w-full rounded-[var(--chemvibe-radius)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-3 text-sm font-medium text-[var(--chemvibe-ink)] outline-none focus:border-[var(--chemvibe-indigo)] focus:ring-4 focus:ring-[var(--chemvibe-indigo-soft)]"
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
                  className="h-[340px] animate-pulse rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] p-6"
                >
                  <div className="h-5 w-28 rounded-full bg-[var(--chemvibe-muted-soft)]" />
                  <div className="mt-7 h-6 w-3/4 rounded bg-[var(--chemvibe-muted-soft)]" />
                  <div className="mt-3 h-4 w-full rounded bg-[var(--chemvibe-muted-soft)]" />
                  <div className="mt-2 h-4 w-5/6 rounded bg-[var(--chemvibe-muted-soft)]" />
                  <div className="mt-8 h-20 rounded-[var(--chemvibe-radius-lg)] bg-[var(--chemvibe-indigo-soft)]" />
                  <div className="mt-8 h-10 rounded-[var(--chemvibe-radius)] bg-[var(--chemvibe-muted-soft)]" />
                </div>
              ))}
            </div>
          ) : drafts.length === 0 ? (
            <div className="rounded-[var(--chemvibe-radius-lg)] border border-dashed border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-6 py-16 text-center">
              <div className="mx-auto mt-8 h-10 w-10 place-items-center rounded-[var(--chemvibe-radius-lg)] bg-[var(--chemvibe-emerald-soft)] text-3xl text-[var(--chemvibe-emerald)]">
                <CheckIcon className="mx-auto" />
              </div>
              <h3 className="mt-5 text-xl font-bold text-[var(--chemvibe-ink)] chemvibe-serif">Alles aufgeräumt</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--chemvibe-muted)]">
                Es warten gerade keine Entwürfe auf Review. Neue generierte Inhalte
                erscheinen hier automatisch.
              </p>
              <p className="mt-5 inline-block rounded-lg bg-[var(--chemvibe-muted-soft)] px-3 py-2 font-mono text-xs text-[var(--chemvibe-muted)]">
                POST /generate-agent-lesson
              </p>
            </div>
          ) : visibleDrafts.length === 0 ? (
            <div className="rounded-[var(--chemvibe-radius-lg)] border border-[var(--chemvibe-border)] bg-[var(--chemvibe-card)] px-6 py-14 text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-[var(--chemvibe-radius-lg)] bg-[var(--chemvibe-emerald-soft)] text-[var(--chemvibe-emerald)]">
                <SearchIcon className="mx-auto w-10 h-10" />
              </span>
              <h3 className="mt-3 text-lg font-bold text-[var(--chemvibe-ink)] chemvibe-serif">Nichts gefunden</h3>
              <p className="mt-1 text-sm text-[var(--chemvibe-muted)]">
                Passe deine Suche oder den ausgewählten Themenbereich an.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("all");
                }}
                className="mt-4 text-sm font-bold text-[var(--chemvibe-indigo)] hover:text-[var(--chemvibe-ink)]"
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
          </>
        )
        }

        {view === "tree" && (
              <LearningTreeEditor onLessonsChanged={onPublish} />
            )}
      </main>
      {renderDetailModal()}
    </div>
  );
}
