import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEMO_DRAFTS, fetchAllLessons, fetchDrafts, fetchLessonById } from "../services/appwrite";
import { deleteLesson, publishLesson } from "../services/lessonGenerator";
import { formatDate } from "../utils/formatUtils";
import { categoryLabel, difficultyLabel, taskOf } from "../utils/labels";
import ConfirmDelete from "./admin/ConfirmDelete";
import Curriculum from "./admin/Curriculum";
import ImportForm from "./admin/ImportForm";
import Preview from "./admin/Preview";
import Problems from "./admin/Problems";
import { FormError } from "./kit/Fields";
import Icon from "./kit/Icon";
import Tabs from "./kit/Tabs";
import LearningTreeEditor from "./LearningTreeEditor";

const VIEWS = [
  { id: "drafts", label: "Entwürfe" },
  { id: "tree", label: "Lernpfad" },
  { id: "olympiad", label: "Olympiade" },
];
const categoryOf = (lesson) => lesson.category || "Ohne Kategorie";
const time = (lesson) => new Date(lesson.createdAt || 0).getTime();
const ORDER = {
  newest: (a, b) => time(b) - time(a),
  oldest: (a, b) => time(a) - time(b),
  title: (a, b) => (a.title ?? "").localeCompare(b.title ?? ""),
};

function Draft({ lesson, opening, publishing, onOpen, onPublish, onDelete }) {
  const difficulty = lesson.difficulty ?? taskOf(lesson)?.difficulty;
  return (
    <article className="border-t border-ink/10 py-5">
      <h3 className="name text-lead [overflow-wrap:anywhere]">{lesson.title || "Unbenannte Lektion"}</h3>
      <p className="mt-0.5 text-caption text-mute">
        {[categoryLabel(categoryOf(lesson)), difficulty && difficultyLabel(difficulty), formatDate(lesson.createdAt)].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-2 line-clamp-2 max-w-prose text-mute">{lesson.theory?.trim() || "Für diesen Entwurf gibt es noch keine Theorie."}</p>
      <div className="mt-3 flex flex-wrap items-center gap-1">
        <button type="button" className="btn btn-foam" disabled={opening} onClick={() => onOpen(lesson)}>
          {opening ? "Öffnet …" : "Vorschau"}
        </button>
        <button type="button" className="btn-quiet" disabled={publishing} onClick={() => onPublish(lesson)}>
          {publishing ? "Wird veröffentlicht …" : "Veröffentlichen"}
        </button>
        <button type="button" className="btn-quiet ml-auto text-mute" aria-label={`Lektion ${lesson.title || ""} löschen`} title="Entwurf löschen" onClick={() => onDelete(lesson)}>
          <Icon name="trash" />
        </button>
      </div>
    </article>
  );
}

function Empty({ title, text, children }) {
  return (
    <div className="border-t border-ink/10 py-10">
      <h3 className="name text-lead">{title}</h3>
      <p className="mt-1 max-w-prose text-mute">{text}</p>
      {children}
    </div>
  );
}

export default function AdminDashboard({ onClose, onPublish }) {
  const [view, setView] = useState("drafts");
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [opening, setOpening] = useState(null);
  const [publishing, setPublishing] = useState(null);
  const [doomed, setDoomed] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [order, setOrder] = useState("newest");
  const [lessons, setLessons] = useState([]);
  const [preset, setPreset] = useState(null);
  const importRef = useRef(null);

  const loadDrafts = useCallback(async () => {
    setLoading(true);
    try {
      setDrafts((await fetchDrafts()) || []);
    } catch (err) {
      // Ohne Server zeigt die Redaktion Beispiele, statt leer zu bleiben.
      console.error("Fehler beim Laden der Drafts:", err);
      setDrafts(DEMO_DRAFTS);
    } finally {
      setLoading(false);
    }
  }, []);
  // Alle Lektionen (alle Status) für den Lehrplan; Fehler lassen den Lehrplan leer.
  const loadLessons = useCallback(async () => {
    try {
      setLessons((await fetchAllLessons()) || []);
    } catch (err) {
      console.error("Fehler beim Laden der Lektionen:", err);
      setLessons([]);
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      loadDrafts();
      loadLessons();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDrafts, loadLessons]);

  const categories = useMemo(() => [...new Set(drafts.map(categoryOf))].sort((a, b) => a.localeCompare(b)), [drafts]);
  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return drafts
      .filter((lesson) => category === "all" || categoryOf(lesson) === category)
      .filter((lesson) =>
        [lesson.title, lesson.category, lesson.topic, lesson.theory, taskOf(lesson)?.question].filter(Boolean).join(" ").toLocaleLowerCase().includes(query)
      )
      .sort(ORDER[order]);
  }, [drafts, search, category, order]);

  const open = async (lesson) => {
    // Demo-Entwürfe liegen nur lokal vor; ein Serveraufruf würde scheitern (#173).
    const local = DEMO_DRAFTS.find((draft) => draft.id === lesson.id);
    if (local) {
      setPreview(local);
      return;
    }
    setOpening(lesson.id);
    setError("");
    try {
      setPreview(await fetchLessonById(lesson.id));
    } catch (err) {
      console.error("Fehler beim Laden der Lektion:", err);
      setError("Lektion konnte nicht geladen werden.");
    } finally {
      setOpening(null);
    }
  };
  const forget = (id) => {
    setDrafts((last) => last.filter((draft) => draft.id !== id));
    setPreview(null);
  };
  const publish = async ({ id }) => {
    setPublishing(id);
    setError("");
    try {
      await publishLesson(id);
      forget(id);
      await loadLessons();
      onPublish?.();
    } catch (err) {
      console.error("Fehler beim Veröffentlichen:", err);
      setPreview(null);
      setError(`Veröffentlichung fehlgeschlagen: ${err.message}`);
    } finally {
      setPublishing(null);
    }
  };
  const remove = async () => {
    const { id } = doomed;
    setDoomed(null);
    setError("");
    try {
      await deleteLesson(id);
      forget(id);
    } catch (err) {
      console.error("Fehler beim Löschen:", err);
      setError("Löschen fehlgeschlagen.");
    }
  };

  return (
    <div className="mx-auto max-w-page px-5 pb-20 sm:px-8">
      <header className="flex h-[var(--bar)] items-center">
        <button type="button" className="btn-quiet -ml-3" onClick={onClose}>
          <Icon name="arrow-left" />
          Zurück zur App
        </button>
      </header>
      <main>
        <h1 className="display mt-4 [--display:clamp(2rem,6vw,3rem)]">Redaktion</h1>
        <div className="mt-6">
          <Tabs label="Bereiche der Redaktion" tabs={VIEWS} value={view} onChange={setView} panelId="admin-panel" />
        </div>

        <div id="admin-panel" role="tabpanel" aria-label={VIEWS.find(({ id }) => id === view).label} className="mt-10">
          {view === "olympiad" ? (
            <Problems />
          ) : view === "tree" ? (
            <LearningTreeEditor onLessonsChanged={onPublish} />
          ) : (
            <div className="grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_21rem]">
              <section aria-labelledby="drafts-title">
                <Curriculum
                  lessons={lessons}
                  onCreate={(topic) => {
                    // Neues Objekt, damit auch ein erneut gewähltes Thema den Effekt im Import-Panel auslöst.
                    setPreset({ ...topic });
                    importRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
                  }}
                />
                <div className="flex items-center justify-between gap-4">
                  <h2 id="drafts-title" className="title">Entwürfe</h2>
                  <button type="button" className="btn-quiet -mr-3" disabled={loading} onClick={loadDrafts}>
                    <Icon name="repeat" />
                    Aktualisieren
                  </button>
                </div>
                <dl className="figures mt-1 flex flex-wrap gap-x-6 text-mute">
                  {[["Zu prüfen", drafts.length], ["Themenbereiche", categories.length]].map(([label, value]) => (
                    <div key={label} className="flex gap-2">
                      <dt>{label}</dt>
                      <dd className="font-[650] text-ink">{loading ? "…" : value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mb-6 mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                  <div className="relative">
                    <Icon name="search" className="pointer-events-none absolute left-4 top-3.5 text-mute" />
                    <input type="search" aria-label="Entwürfe durchsuchen" className="field pl-12" placeholder="Titel, Thema oder Text …" value={search} onChange={(event) => setSearch(event.target.value)} />
                  </div>
                  <select aria-label="Nach Kategorie filtern" className="field" value={category} onChange={(event) => setCategory(event.target.value)}>
                    <option value="all">Alle Kategorien</option>
                    {categories.map((key) => (
                      <option key={key} value={key}>{categoryLabel(key)}</option>
                    ))}
                  </select>
                  <select aria-label="Entwürfe sortieren" className="field" value={order} onChange={(event) => setOrder(event.target.value)}>
                    <option value="newest">Neueste zuerst</option>
                    <option value="oldest">Älteste zuerst</option>
                    <option value="title">Titel A–Z</option>
                  </select>
                </div>
                {error && <div className="mb-5"><FormError>{error}</FormError></div>}

                {loading && !drafts.length ? (
                  <p className="late border-t border-ink/10 py-10 text-mute">Entwürfe werden geladen …</p>
                ) : !drafts.length ? (
                  <Empty title="Alles geprüft" text="Neue Entwürfe erscheinen hier, sobald du eine Lektion generierst." />
                ) : !visible.length ? (
                  <Empty title="Nichts gefunden" text="Zu dieser Suche und Kategorie gibt es keinen Entwurf.">
                    <button
                      type="button"
                      className="btn btn-foam mt-5"
                      onClick={() => {
                        setSearch("");
                        setCategory("all");
                      }}
                    >
                      Filter zurücksetzen
                    </button>
                  </Empty>
                ) : (
                  visible.map((lesson) => (
                    <Draft
                      key={lesson.id}
                      lesson={lesson}
                      opening={opening === lesson.id}
                      publishing={publishing === lesson.id}
                      onOpen={open}
                      onPublish={publish}
                      onDelete={setDoomed}
                    />
                  ))
                )}
              </section>
              <aside ref={importRef}>
                <ImportForm
                  preset={preset}
                  onCreated={async () => {
                    await loadDrafts();
                    await loadLessons();
                  }}
                />
              </aside>
            </div>
          )}
        </div>
      </main>
      <Preview lesson={preview} publishing={publishing === preview?.id && publishing !== null} onPublish={publish} onClose={() => setPreview(null)} />
      <ConfirmDelete lesson={doomed} onCancel={() => setDoomed(null)} onConfirm={remove} />
    </div>
  );
}
