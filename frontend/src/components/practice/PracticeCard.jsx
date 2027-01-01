import { plural } from "../../utils/labels";

/** Die Karte „Üben“ unter der Tagesaufgabe: wie viele Fragen es gibt und wie viele davon falsch beantwortet sind. */
export default function PracticeCard({ total, wrong, onStart }) {
  const text =
    wrong === 0
      ? plural(total, "Frage aus deinen Lektionen.", "Fragen aus deinen Lektionen.")
      : `Falsch beantwortet: ${plural(wrong, "Frage", "Fragen")}. ${wrong === 1 ? "Sie kommt zuerst." : "Sie kommen zuerst."}`;
  return (
    <section aria-labelledby="practice-title" className="recess mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-panel px-5 py-6 sm:px-8">
      <div className="min-w-0">
        <h2 id="practice-title" className="title">Üben</h2>
        <p id="practice-text" className="mt-1 text-mute">{text}</p>
      </div>
      <button type="button" className="btn btn-foam w-full sm:w-auto" aria-describedby="practice-text" onClick={onStart}>
        Runde starten
      </button>
    </section>
  );
}
