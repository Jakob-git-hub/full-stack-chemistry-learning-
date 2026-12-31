import { useCallback, useEffect, useMemo, useState } from "react";
import { CURRICULUM } from "../../data/curriculum";
import { deleteProblem, fetchAllProblems, importProblem, publishProblem } from "../../services/olympiadApi";
import { PART_TYPES, selfCheck } from "../../utils/grading";
import { factsOf, pointsOf } from "../../utils/olympiad";
import Dialog from "../kit/Dialog";
import { Field, FormError } from "../kit/Fields";
import Icon from "../kit/Icon";
import Solution from "../olympiad/Solution";
import ConfirmDelete from "./ConfirmDelete";

const TOPICS = new Map(CURRICULUM.map(({ id, title }) => [id, title]));
const TOPIC_IDS = new Set(TOPICS.keys());
function Warnings({ items }) {
  if (!items.length) return null;
  return (
    <div className="mt-4 text-bad">
      <p className="flex gap-2.5 font-[600]">
        <Icon name="alert" className="mt-0.5 shrink-0" />
        So lässt sich die Aufgabe nicht veröffentlichen:
      </p>
      <ul className="mt-1 list-disc pl-12">
        {items.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </div>
  );
}

function ProblemPreview({ problem, busy, onPublish, onClose }) {
  return (
    <Dialog open={Boolean(problem)} onClose={onClose} labelledBy="problem-title" className="max-w-2xl px-6 py-7 sm:px-10 sm:py-9">
      {problem && (
        <>
          <button type="button" className="btn-quiet absolute right-3 top-3" aria-label="Vorschau schließen" onClick={onClose}>
            <Icon name="close" />
          </button>
          <h2 id="problem-title" className="display pr-10 [--display:clamp(1.75rem,3.2vw,2.25rem)]">{problem.title}</h2>
          <p className="mt-2 text-mute">{factsOf(problem)}</p>
          <Warnings items={problem.warnings} />
          <p className="mt-6 max-w-prose whitespace-pre-line">{problem.content?.intro}</p>
          {(problem.content?.parts ?? []).map((part) => {
            const solution = problem.solution?.[part.id];
            return (
              <section key={part.id} aria-labelledby={`part-${part.id}`} className="mt-8 border-t border-ink/10 pt-6">
                <h3 id={`part-${part.id}`} className="name text-lead">Teilaufgabe {part.id})</h3>
                <p className="text-caption text-mute">
                  {[pointsOf(part.points), PART_TYPES[part.type], TOPICS.get(part.topic) ?? part.topic].join(" · ")}
                </p>
                <p className="mt-3 max-w-prose whitespace-pre-line">{part.prompt}</p>
                {part.carry && <p className="mt-1 text-mute">{part.carry}</p>}
                {solution && (
                  <>
                    <h4 className="label mt-5">Lösung</h4>
                    <Solution part={part} solution={solution} raw />
                    <h4 className="label mt-5">Lösungsweg</h4>
                    <p className="max-w-prose whitespace-pre-line">{solution.explanation}</p>
                  </>
                )}
              </section>
            );
          })}
          <div className="mt-9 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-quiet" onClick={onClose}>Zurück zur Übersicht</button>
            {problem.status === "draft" && (
              <button type="button" className="btn btn-core" disabled={busy || problem.warnings.length > 0} onClick={() => onPublish(problem)}>
                {busy ? "Wird veröffentlicht …" : "Aufgabe veröffentlichen"}
              </button>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}

function ImportProblem({ onCreated }) {
  const [json, setJson] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");

  const save = async (event) => {
    event.preventDefault();
    setError("");
    setCreated("");
    if (!json.trim()) {
      setError("Bitte füge zuerst das JSON ein.");
      return;
    }
    setBusy(true);
    try {
      const { title } = await importProblem(json);
      setJson("");
      setCreated(`„${title}“ wurde als Entwurf gespeichert.`);
      await onCreated();
    } catch (err) {
      console.error("Fehler beim Import der Aufgabe:", err);
      setError(err?.message || "Aufgabe konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="import-problem-title">
      <h2 id="import-problem-title" className="title">Neue Aufgabe</h2>
      <p className="mt-1 text-mute">Füge eine Aufgabe als JSON ein. Sie landet als Entwurf in der Liste.</p>
      <form onSubmit={save} className="mt-6 grid gap-5">
        <Field label="JSON einfügen" as="textarea" rows={8} placeholder='{"title": …}' value={json} onChange={(event) => setJson(event.target.value)} />
        <FormError>{error && <span className="whitespace-pre-line">{error}</span>}</FormError>
        {created && <p role="status" className="font-[600] text-ok">{created}</p>}
        <button type="submit" className="btn btn-lg btn-core w-full" disabled={busy}>
          {busy ? "Wird gespeichert …" : "Als Entwurf speichern"}
        </button>
      </form>
    </section>
  );
}

/** Olympiade-Aufgaben prüfen und veröffentlichen. */
export default function Problems() {
  const demo = !import.meta.env.VITE_APPWRITE_PROJECT_ID;
  const [problems, setProblems] = useState(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [doomed, setDoomed] = useState(null);

  const load = useCallback(async () => {
    try {
      setProblems(await fetchAllProblems());
      setError("");
    } catch (err) {
      console.error("Fehler beim Laden der Aufgaben:", err);
      setError("Aufgaben konnten nicht geladen werden.");
    }
  }, []);
  useEffect(() => {
    if (demo) return undefined;
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [demo, load]);

  const checked = useMemo(
    () =>
      (problems ?? []).map((problem) => ({
        ...problem,
        warnings: problem.content && problem.solution ? selfCheck(problem.content, problem.solution, TOPIC_IDS) : ["Der gespeicherte Text ist nicht lesbar."],
      })),
    [problems]
  );
  const groups = [
    ["Zu prüfen", checked.filter(({ status }) => status !== "published"), "Alles geprüft. Neue Entwürfe erscheinen hier."],
    ["Veröffentlicht", checked.filter(({ status }) => status === "published"), "Noch keine Aufgabe ist veröffentlicht."],
  ];

  const change = async (action, failure) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
    } catch (err) {
      console.error(failure, err);
      setError(`${failure} ${err?.message ?? ""}`.trim());
    } finally {
      setBusy(false);
      setOpenId(null);
      setDoomed(null);
    }
  };

  if (demo) return <p className="text-mute">Im Demo-Modus nicht verfügbar: Olympiade-Aufgaben liegen in Appwrite.</p>;

  return (
    <div className="grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="grid content-start gap-12">
        {error && (
          <div className="flex flex-wrap items-center gap-3">
            <FormError>{error}</FormError>
            <button type="button" className="btn-quiet" onClick={load}>Neu laden</button>
          </div>
        )}
        {!problems && !error && <p className="late text-mute">Aufgaben werden geladen …</p>}
        {problems &&
          groups.map(([title, items, empty]) => (
            <section key={title} aria-label={title}>
              <h2 className="title mb-4">{title} <span className="figures text-mute">{items.length}</span></h2>
              {!items.length && <p className="border-t border-ink/10 py-5 text-mute">{empty}</p>}
              {items.map((problem) => (
                <article key={problem.id} className="border-t border-ink/10 py-5">
                  <h3 className="name text-lead [overflow-wrap:anywhere]">{problem.title}</h3>
                  <p className="mt-0.5 text-caption text-mute">{factsOf(problem)}</p>
                  {problem.warnings.length > 0 && <p className="mt-2 font-[600] text-bad">{problem.warnings.length === 1 ? "Ein Fehler" : `${problem.warnings.length} Fehler`} in der Lösung, siehe Vorschau</p>}
                  <div className="mt-3 flex items-center gap-1">
                    <button type="button" className="btn btn-foam" onClick={() => setOpenId(problem.id)}>Vorschau</button>
                    <button type="button" className="btn-quiet ml-auto text-mute" aria-label={`Aufgabe ${problem.title} löschen`} title="Aufgabe löschen" onClick={() => setDoomed(problem)}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </article>
              ))}
            </section>
          ))}
      </div>
      <aside>
        <ImportProblem onCreated={load} />
      </aside>
      <ProblemPreview
        problem={checked.find(({ id }) => id === openId) ?? null}
        busy={busy}
        onPublish={({ id }) => change(() => publishProblem(id), "Veröffentlichen hat nicht geklappt.")}
        onClose={() => setOpenId(null)}
      />
      <ConfirmDelete
        noun="Aufgabe"
        lesson={doomed}
        busy={busy}
        onCancel={() => setDoomed(null)}
        onConfirm={() => change(() => deleteProblem(doomed.id), "Löschen hat nicht geklappt.")}
      />
    </div>
  );
}
