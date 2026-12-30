import { useLayoutEffect, useRef } from "react";
import { lessonName, taskOf } from "../utils/labels";
import CutOut from "./kit/CutOut";

/**
 * Das Fach einer Lektion: Aussparung, Name, eine Zeile dazu.
 * arrived markiert das Fach, in das das Molekül gerade zurückwandert.
 */
export default function LessonSlot({ lesson, state, note, arrived = false, onStart }) {
  const slot = useRef(null);
  useLayoutEffect(() => {
    if (arrived) slot.current?.scrollIntoView?.({ block: "nearest" });
  }, [arrived]);
  return (
    <li ref={slot} id={`slot-${lesson.id}`} className="scroll-my-8">
      <button
        type="button"
        aria-label={`${state === "done" ? "Lektion wiederholen" : "Lektion starten"}: ${lesson.title}`}
        className="slot group block w-full rounded-panel text-left"
        onClick={() => onStart(lesson)}
      >
        <CutOut
          challenge={taskOf(lesson)}
          state={state}
          width={250}
          height={176}
          maxScale={0.66}
          depth={5}
          align="start"
          className="max-w-[20rem]"
          style={arrived ? { viewTransitionName: "molecule" } : undefined}
        />
        <span className="name mt-4 block hyphens-auto leading-6 [hyphenate-limit-chars:15_5_5] [overflow-wrap:anywhere] sm:text-lead">{lessonName(lesson)}</span>
        <span className="mt-1 block text-caption text-mute">{note}</span>
      </button>
    </li>
  );
}
