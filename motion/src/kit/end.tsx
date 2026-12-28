import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {E, landStart, ramp, settle} from './ease';
import {FONT} from './type';

/**
 * The end card: a lockup of the mark and the name, then one line, then the address only when the viewer's next step
 * needs one (a URL, an install command). Nothing else: no feature list, no badges unless the product lives in a store.
 *
 * The mark lands on `at`, settling from `lead` frames before it, so the cut frame is never empty. The name then
 * arrives in one move, landing on `nameAt` (put it on a beat): it slides out from behind the mark, or rises out of a
 * mask when there is no mark (`reveal="slide"`, the default). Sliding needs a solid mark that has settled: a mark of
 * strokes or an outline can't hide the name, and one still landing from huge covers the name's path, so either reads
 * as letters colliding with the mark. Use `reveal="rise"` for those: the name rises out of a mask beside the mark and
 * never crosses it. `reveal="type"` types it letter by letter instead, its newest letter in the accent: only for a
 * command-line tool, where typing is the product's own gesture.
 *
 * The group sits centred on its final layout from the first frame. A mark that draws itself must be whole on the cut
 * frame too: pass it as a function, which gets the frame the mark starts on, and start its drawing at least 0.25 s
 * before `at`. Until the name lands the mark sits alone left of centre, so keep `nameAt` within a beat of `at`. The
 * line and the address (the line's size; an install line is what the viewer acts on) never drop below 3.6% of the
 * frame's height: smaller is unreadable on a phone.
 */
export const EndCard: React.FC<{
  at: number;
  /** the mark, or a function given the frame the mark starts settling (a mark that times its own drawing) */
  mark?: React.ReactNode | ((start: number) => React.ReactNode);
  name: string;
  /** how the name arrives: one move out from behind the mark ('slide', the default), up out of a mask beside it
   * ('rise', for a mark that isn't solid or lands from huge), or letter by letter ('type', a command-line tool) */
  reveal?: 'slide' | 'rise' | 'type';
  /** the frame the name lands on ('slide') or starts typing on ('type'); defaults to 0.3 s after `at` with a mark */
  nameAt?: number;
  /** letters of the name that keep the accent, as [from, to) indices: a version number ("Ferry 2") */
  accentLetters?: [number, number];
  /** a thin, dim caret after the name as it types, blinking once it is done ('type' only) */
  caret?: boolean;
  /** the width of a space in the name, in em; a mono space is a whole cell, too wide between a name and a version */
  space?: number;
  /** one line, or phrases on one row that land one by one ("Open source.", "Out now."), each on its `lineAt` */
  line?: string | string[];
  /** a URL or an install command; set in mono */
  url?: string;
  ink: string;
  dim: string;
  accent: string;
  font?: keyof typeof FONT;
  /** the name's own face when it differs from the line's (a command-line tool's name in mono); defaults to `font` */
  nameFont?: keyof typeof FONT;
  /** the name's tracking in em */
  nameTracking?: number;
  /** the line's size as a share of the name's (never below 3.6% of the frame's height) */
  lineScale?: number;
  /** name size as a share of frame height: a lockup reads as an ending only when it is big */
  size?: number;
  /** letters per second for a typed name */
  cps?: number;
  /** frames the mark starts before `at`; default 0.1 s */
  lead?: number;
  /** frame the line lands (a list, one per phrase, when `line` is a list); omit and it follows the name */
  lineAt?: number | number[];
  /** frame the address lands; omit and it follows the line */
  urlAt?: number;
}> = ({
  at,
  mark,
  name,
  reveal = 'slide',
  nameAt,
  accentLetters,
  caret,
  space,
  line,
  url,
  ink,
  dim,
  accent,
  font = 'sans',
  nameFont,
  nameTracking = -0.045,
  lineScale = 0.3,
  size = 0.15,
  cps = 16,
  lead,
  lineAt,
  urlAt,
}) => {
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  const pre = lead ?? Math.round(0.1 * fps);
  const m = settle(frame, at - pre, fps, 0.6);
  const typing = reveal === 'type';
  const nameFrame = nameAt ?? (mark ? at + Math.round(0.3 * fps) : at);
  // typed: the name starts on nameFrame; slid: it lands (95% of the way) on nameFrame
  const typeAt = typing ? nameFrame - (mark ? 0 : pre) : 0;
  const n = Math.max(0, Math.min(name.length, Math.floor(((frame - typeAt) / fps) * cps) + 1));
  const typed = typing ? (frame >= typeAt ? n : 0) : name.length;
  const slideDur = Math.round(0.5 * fps);
  const slide = typing ? 1 : ramp(frame, landStart(nameFrame, slideDur, E.out), slideDur, E.out);
  const doneAt = typing ? typeAt + Math.ceil((name.length / cps) * fps) : nameFrame;
  const phrases = line === undefined ? [] : Array.isArray(line) ? line : [line];
  const phraseAt = (i: number) =>
    Array.isArray(lineAt)
      ? lineAt[i] ?? lineAt[lineAt.length - 1] + (i - lineAt.length + 1) * Math.round(0.5 * fps)
      : (lineAt ?? doneAt + 6) + i * Math.round(0.5 * fps);
  const lastPhraseAt = phrases.length ? phraseAt(phrases.length - 1) : doneAt;
  const urlP = ramp(frame, (urlAt ?? lastPhraseAt + 10) - 4, 18, E.out);
  const px = size * height;
  const small = Math.max(0.036 * height, px * lineScale);
  const kept = (i: number) => accentLetters !== undefined && i >= accentLetters[0] && i < accentLetters[1];
  // solid while typing, then blinking about twice a second
  const caretOn = typing && caret && frame >= typeAt - pre && (frame < doneAt || Math.floor((frame - doneAt) / Math.round(0.27 * fps)) % 2 === 1);
  // a zero-width box at the caret's place between letters, so the caret never moves the name
  const caretMark = (
    <span style={{display: 'inline-block', width: 0, position: 'relative'}}>
      <span style={{position: 'absolute', left: '0.05em', top: '-0.76em', width: '0.06em', height: '0.9em', background: dim}} />
    </span>
  );
  const letters = name.split('').map((ch, i) => {
    const shown = i < typed;
    const color = kept(i) || (typing && i === typed - 1 && frame < doneAt) ? accent : ink;
    const glyph =
      ch === ' ' && space !== undefined ? (
        <span style={{display: 'inline-block', width: `${space}em`}} />
      ) : (
        <span style={{opacity: shown ? 1 : 0, color}}>{ch}</span>
      );
    return (
      <React.Fragment key={i}>
        {caretOn && i === typed ? caretMark : null}
        {glyph}
        {caretOn && i === name.length - 1 && typed === name.length ? caretMark : null}
      </React.Fragment>
    );
  });
  return (
    <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: FONT[font]}}>
      <div style={{display: 'flex', alignItems: 'center', gap: px * 0.22}}>
        {mark ? (
          // above the name, so the name slides out from behind it
          <div style={{position: 'relative', zIndex: 1, transform: `scale(${0.86 + 0.14 * m})`, opacity: Math.min(1, m * 1.6)}}>
            {typeof mark === 'function' ? mark(at - pre) : mark}
          </div>
        ) : null}
        {/* the mask's left edge sits at the mark's right edge, so a sliding name comes out from behind the mark */}
        <div
          style={{
            overflow: typing ? 'visible' : 'hidden',
            fontSize: px,
            padding: `0.08em 0.04em 0.16em ${mark ? 0.22 : 0.04}em`,
            margin: `-0.08em -0.04em -0.16em -${mark ? 0.22 : 0.04}em`,
          }}
        >
          <div
            style={{
              fontWeight: 700,
              letterSpacing: `${nameTracking}em`,
              color: ink,
              whiteSpace: 'pre',
              fontFamily: FONT[nameFont ?? font],
              transform: typing ? undefined : mark && reveal === 'slide' ? `translateX(calc(${slide - 1} * (100% + 0.3em)))` : `translateY(${(1 - slide) * 110}%)`,
              opacity: typing ? 1 : Math.min(1, slide * 2.5),
            }}
          >
            {letters}
          </div>
        </div>
      </div>
      {phrases.length ? (
        <div style={{marginTop: px * 0.3, display: 'flex', gap: '0.32em', fontSize: small, fontWeight: 500, color: dim, letterSpacing: '-0.01em'}}>
          {phrases.map((ph, i) => {
            const p = ramp(frame, phraseAt(i) - 4, 18, E.out);
            return (
              <span key={i} style={{opacity: p, transform: `translateY(${(1 - p) * 8}px)`, display: 'inline-block'}}>
                {ph}
              </span>
            );
          })}
        </div>
      ) : null}
      {url ? (
        <div style={{marginTop: small * 0.5, fontFamily: FONT.mono, fontSize: small, color: dim, opacity: urlP, letterSpacing: '-0.01em'}}>{url}</div>
      ) : null}
    </div>
  );
};
