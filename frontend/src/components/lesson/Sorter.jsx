import { useMemo, useState } from "react";
import { modelForChallenge } from "../../utils/moleculeModel";
import { sortingTask } from "../../utils/tasks";
import CutOut from "../kit/CutOut";
import Icon from "../kit/Icon";
import { useWork } from "./Quiz";
import TaskFoot from "./TaskFoot";

/** Was gerade in der Hand liegt: Modell, Name und der wievielte Stoff es ist. */
function InHand({ item, position, total }) {
  const drawing = item?.smiles && { target_smiles: item.smiles };
  return (
    <div className="recess in-hand">
      {item ? (
        <>
          {drawing && modelForChallenge(drawing) && (
            <CutOut key={item.id} challenge={drawing} state="done" bare letters width={200} height={124} maxScale={0.5} />
          )}
          <div className="min-w-0">
            <p className="name text-title hyphens-auto [overflow-wrap:anywhere]">{item.name}</p>
            <p className="figures text-caption text-mute">Stoff {position} von {total}</p>
          </div>
        </>
      ) : (
        <p className="name text-lead">Alles ist verteilt.<br />Stimmt es so?</p>
      )}
    </div>
  );
}

/** Ein Fach. Die ganze Fläche nimmt den Stoff auf, liegende Stoffe lassen sich zurückholen. */
function Bin({ bin, items, current, locked, done, onPlace, onTake }) {
  return (
    <div className="bin">
      <button
        type="button"
        className="bin-target"
        aria-label={current ? `${current.name} zu ${bin.name} legen` : bin.name}
        aria-disabled={!current}
        onClick={() => current && onPlace(bin.id)}
      >
        {bin.name}
      </button>
      {items.length > 0 && (
        <ul className="flex flex-wrap gap-2 px-3 pb-3">
          {items.map((item) =>
            locked.has(item.id) || done ? (
              <li key={item.id} className="bin-item text-ok">
                {item.name}
                <Icon name="check" strokeWidth={3} className="shrink-0" />
                <span className="sr-only">richtig</span>
              </li>
            ) : (
              <li key={item.id}>
                <button type="button" className="bin-item" aria-label={`${item.name} zurücknehmen`} onClick={() => onTake(item.id)}>
                  {item.name}
                </button>
              </li>
            )
          )}
        </ul>
      )}
    </div>
  );
}

/** Stoffe nacheinander in Fächer legen: Stoffklassen oder Edukte und Produkte. */
export default function Sorter({ challenge, onward, onComplete, onLoseHeart, onProgress, xpReward, help, work, onWork }) {
  const { reaction, bins, items } = useMemo(() => sortingTask(challenge), [challenge]);
  const [placed, setPlaced] = useState(work?.placed ?? {});
  const [locked, setLocked] = useState(() => new Set(work?.locked));
  const [first, setFirst] = useState(null); // zurückgeholt, also wieder zuerst dran
  const [feedback, setFeedback] = useState(work?.solved ? { good: true, turn: 1, text: `Richtig! ${challenge.explanation || ""}` } : null);
  const [said, setSaid] = useState("");

  const open = items.filter((item) => !placed[item.id]);
  const current = open.find((item) => item.id === first) ?? open[0];
  const done = Boolean(feedback?.good);
  useWork({ placed, locked: [...locked], solved: done }, onWork);

  const place = (binId) => {
    const next = open.find((item) => item !== current);
    setPlaced({ ...placed, [current.id]: binId });
    setFirst(null);
    setFeedback(null);
    setSaid(`${current.name} liegt bei ${bins.find((bin) => bin.id === binId).name}. ${next ? `Als Nächstes: ${next.name}.` : "Alle Stoffe liegen."}`);
    onProgress?.(((items.length - open.length + 1) / items.length) * 0.9);
  };
  const take = (id) => {
    setPlaced({ ...placed, [id]: undefined });
    setFirst(id);
    setFeedback(null);
  };

  const check = async () => {
    if (current || done) return;
    const right = items.filter((item) => placed[item.id] === item.bin);
    const good = right.length === items.length;
    setSaid("");
    setFeedback((last) => ({
      good,
      turn: (last?.turn ?? 0) + 1,
      text: good ? `Richtig! ${challenge.explanation || ""}` : `${right.length} von ${items.length} stimmen. Lege die übrigen noch einmal.`,
    }));
    if (good) {
      onProgress?.(1);
      onComplete?.(xpReward);
      return;
    }
    setLocked(new Set(right.map((item) => item.id)));
    setPlaced(Object.fromEntries(right.map((item) => [item.id, item.bin])));
    await onLoseHeart?.();
  };

  return (
    <div className="lesson-task lesson-split mx-auto max-w-page px-5 sm:px-8">
      <div>
        <h1 className="display max-w-[24ch] hyphens-auto [--display:clamp(1.75rem,4vw,3.25rem)]">
          {challenge.question || (reaction ? "Was reagiert, was entsteht?" : "Was gehört wohin?")}
        </h1>
        <InHand item={current} position={items.length - open.length + 1} total={items.length} />
      </div>
      <div>
        <div className={reaction ? "equation" : "grid gap-3 sm:grid-cols-2"}>
          {bins.map((bin, i) => [
            reaction && i > 0 && (
              <Icon key={`${bin.id}-sign`} name={bin.id === "product" ? "arrow-right" : "plus"} className={bin.id === "product" ? "equation-arrow" : "text-mute"} />
            ),
            <Bin
              key={bin.id}
              bin={bin}
              items={items.filter((item) => placed[item.id] === bin.id)}
              current={current}
              locked={locked}
              done={done}
              onPlace={place}
              onTake={take}
            />,
          ])}
        </div>
        <p className="sr-only" aria-live="polite">{said}</p>
        <TaskFoot onward={onward} label="Zuordnung prüfen" disabled={Boolean(current) || done} onClick={check} feedback={feedback} help={help} />
      </div>
    </div>
  );
}
