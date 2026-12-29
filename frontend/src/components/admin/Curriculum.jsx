import { CURRICULUM, CURRICULUM_AREAS } from "../../data/curriculum";
import { curriculumProgress, topicStatus } from "../../utils/curriculum";

const STATUS_TEXT = { none: "keine Lektion", draft: "Entwurf", published: "veröffentlicht" };

/** Olympiade-Lehrplan: Fortschritt, nächstes Thema und alle Themen je Bereich. */
export default function Curriculum({ lessons, onCreate }) {
  const progress = curriculumProgress(lessons);
  const next = progress.next;

  return (
    <section aria-labelledby="curriculum-title" className="mb-10">
      <h2 id="curriculum-title" className="title">Lehrplan</h2>
      <p className="mt-1 text-mute">
        {progress.published} von {progress.total} Themen veröffentlicht
        {progress.draft > 0 && `, ${progress.draft} als Entwurf`}
      </p>

      {next ? (
        <div className="recess mt-4 rounded-[16px] p-4">
          <p className="label">Nächstes Thema</p>
          <p className="font-[650]">{next.title}</p>
          <p className="text-caption text-mute">Niveau {next.level}</p>
          <button type="button" className="btn btn-core mt-3" onClick={() => onCreate(next)}>
            Lektion erstellen
          </button>
        </div>
      ) : (
        <p className="mt-4 font-[600] text-ok">Alle Themen haben eine Lektion.</p>
      )}

      {CURRICULUM_AREAS.map((area) => (
        <details key={area.key} className="mt-4">
          <summary className="cursor-pointer font-[650]">{area.label}</summary>
          <ul>
            {CURRICULUM.filter((topic) => topic.area === area.key).map((topic) => {
              const status = topicStatus(topic.id, lessons);
              const action = status === "published" ? "Weitere Lektion" : "Erstellen";
              return (
                <li key={topic.id} className="flex min-h-[44px] items-center justify-between gap-3 border-t border-ink/10 py-2">
                  <span>
                    <span className="block">{topic.title}</span>
                    <span className="text-caption text-mute">Niveau {topic.level} · {STATUS_TEXT[status]}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-foam"
                    onClick={() => onCreate(topic)}
                    aria-label={`${action}: ${topic.title}`}
                  >
                    {action}
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </section>
  );
}
