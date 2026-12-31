/** Kopf einer Teilaufgabe: Buchstabe, Punkte und die Frage. Kurze Fragen stehen groß. */
export default function PartHead({ part, note, headingRef }) {
  const short = part.prompt.length <= 110 && !part.prompt.includes("\n");
  return (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="part-title" ref={headingRef} tabIndex={-1} className="name outline-none focus-visible:outline-none">Teil {part.id})</h2>
        <p className="figures shrink-0 text-mute">{note}</p>
      </div>
      <p className={`mt-2 whitespace-pre-line ${short ? "max-w-[34ch] text-[1.375rem] font-[650] leading-[1.35]" : "max-w-prose text-lead"}`}>{part.prompt}</p>
    </>
  );
}
