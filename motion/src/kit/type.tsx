import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {E, landStart, mixColor, ramp} from './ease';

// Font stacks. On a Mac, headless Chrome resolves these to SF Pro, New York and SF Mono; elsewhere they fall back to
// Inter, Georgia and Menlo. Set the brand's own faces here when it has them (load them with @font-face in the film).
export const FONT = {
  sans: '-apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, "Helvetica Neue", Arial, sans-serif',
  serif: '"New York", ui-serif, "Iowan Old Style", Georgia, serif',
  mono: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace',
};

/** Type sizes as a share of the frame's height, so a film reads the same at 1080, 1350 or 1920 tall. */
export const SIZE = {
  hero: 0.15, // a single word or the product's name
  claim: 0.11, // a full-text claim screen; better, fitSize() over all the film's claims
  claimLong: 0.08, // a two-line claim with seven- or eight-word lines
  support: 0.045, // a claim's subhead, the smallest size a subhead may take
  label: 0.03, // small labels; never anything the story depends on
};

const measureCache = new Map<string, number>();
/** Width of `text` set at 100 px, in px, measured in the page with the same font the DOM uses. */
export const measure = (text: string, font: keyof typeof FONT = 'sans', weight = 600, tracking = -0.022) => {
  const key = `${font}|${weight}|${tracking}|${text}`;
  const hit = measureCache.get(key);
  if (hit !== undefined) return hit;
  let w = text.length * 55; // a fallback outside a page
  if (typeof document !== 'undefined') {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      ctx.font = `${weight} 100px ${FONT[font]}`;
      w = ctx.measureText(text).width;
    }
  }
  w += tracking * 100 * Math.max(0, text.length - 1);
  measureCache.set(key, w);
  return w;
};

/**
 * One claim size for the whole film: the largest that fits the longest line of any claim within `fill` of the
 * frame's width, between `min` and `max` of its height. Big, confident type is what makes a claim screen read as
 * a statement and not a slide; one size for every claim keeps them one family. Pass every claim's lines (mark-up
 * is stripped) and the frame's aspect. A line that arrives wider than it rests (stray spaces that snap shut, a
 * word that swaps for a shorter one) is measured in its widest state: pass that one.
 */
export const fitSize = (
  lines: string[],
  {font = 'sans', weight = 600, tracking = -0.022, fill = 0.8, min = 0.075, max = 0.16, aspect = 16 / 9}: {font?: keyof typeof FONT; weight?: number; tracking?: number; fill?: number; min?: number; max?: number; aspect?: number} = {},
) => {
  const plain = (l: string) => parse(l).map((t) => t.text + (t.tail ?? '')).join(' ');
  const widest = Math.max(...lines.map((l) => measure(plain(l), font, weight, tracking)));
  // widest/100 px per px of size; the line may span fill * width = fill * aspect * height
  const share = (fill * aspect) / (widest / 100);
  if (share < 0.1 && typeof console !== 'undefined') {
    // a full-text claim under 10% of the height reads as a caption that lost its picture: the line is too long
    console.warn(`fitSize: the longest claim line fits only at ${(share * 100).toFixed(1)}% of the height; cut words`);
  }
  return Math.max(min, Math.min(max, share));
};

type Token = {text: string; tail?: string; bold?: boolean; accent?: boolean; quiet?: boolean; under?: boolean};

/**
 * Mark-up for one line: *word* is bold, _word_ takes the accent colour, ~word~ is quiet (smaller and dimmer),
 * =word= is underlined (marked word by word: `=every= =save=.` underlines the phrase in one stroke, drawn on
 * `underAt`). Punctuation after the closing mark stays in the line's colour: `_sorted_.` accents the word, not the
 * full stop; `_sorted._` accents both. Words stay where they will rest; only their opacity, colour and a few pixels of position
 * animate, so nothing reflows while the line builds.
 */
export const parse = (line: string): Token[] =>
  line
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const m = /^([*_~=])(.+)\1([.,;:!?…'"’”)]*)$/.exec(w);
      if (!m) return {text: w};
      const [, mark, text, tail] = m;
      const t: Token = {text, tail: tail || undefined};
      if (mark === '*') t.bold = true;
      if (mark === '_') t.accent = true;
      if (mark === '~') t.quiet = true;
      if (mark === '=') t.under = true;
      return t;
    });

export type Reveal = 'fade' | 'rise' | 'blur' | 'cut';

export type WordsProps = {
  /** one line, with the mark-up above */
  text: string;
  /** frame the first word starts arriving */
  at: number;
  /** frames between words (5 at 60 fps is about 80 ms) */
  stagger?: number;
  /** frames each word takes to arrive */
  dur?: number;
  reveal?: Reveal;
  /** frame the words start leaving; omit to leave with the shot (a hard cut) */
  out?: number;
  /** 'mirror' leaves word by word in reading order; 'fade' all at once */
  outMode?: 'mirror' | 'fade';
  color: string;
  accent?: string;
  /** colour a word arrives in before it cools to `color` (the streaming look); omit for none */
  fresh?: string;
  /** frame the accent words read lit in the accent colour (they arrive in `color` until then): a quiet hit for a
   * beat inside a claim screen. Omit and they arrive in it. */
  accentAt?: number;
  /** frame the underline (=word=) starts drawing, left to right; defaults to `accentAt`, else as its word lands */
  underAt?: number;
  /** the underline's colour; defaults to `accent`, else `color` */
  underColor?: string;
  style?: React.CSSProperties;
};

export const Words: React.FC<WordsProps> = ({
  text,
  at,
  stagger = 5,
  dur = 16,
  reveal = 'rise',
  out,
  outMode = 'mirror',
  color,
  accent,
  fresh,
  accentAt,
  underAt,
  underColor,
  style,
}) => {
  const frame = useCurrentFrame();
  const tokens = parse(text);
  // the accent reads lit on `accentAt` itself: its 8-frame ramp is placed so it is 95% there on that frame
  const lit = accentAt === undefined ? 1 : ramp(frame, landStart(accentAt, 8, E.out), 8, E.out);
  // a line set wholly in the accent arrives in it, like an _accent_ word: `fresh` would grey it on the cut frame
  const wholly = accent !== undefined && color.toLowerCase() === accent.toLowerCase();
  // each run of underlined words draws as one stroke: word k of the run starts 6 frames after word k - 1
  const runIndex = tokens.map((t, i) => {
    if (!t.under) return -1;
    let k = 0;
    while (i - k - 1 >= 0 && tokens[i - k - 1].under) k++;
    return k;
  });
  return (
    <span style={{whiteSpace: 'nowrap', ...style}}>
      {tokens.map((t, i) => {
        const start = at + i * stagger;
        const p = reveal === 'cut' ? (frame >= start ? 1 : 0) : ramp(frame, start, dur, E.out);
        let o = p;
        if (out !== undefined) {
          const q = outMode === 'mirror' ? ramp(frame, out + i * Math.max(2, Math.round(stagger * 0.6)), 10, E.in) : ramp(frame, out, 10, E.in);
          o = Math.min(o, 1 - q);
        }
        const base = t.accent && accent ? (lit >= 1 ? accent : mixColor(color, accent, lit)) : color;
        const cool = ramp(frame, start, dur * 2.2, E.inOut);
        const c = fresh && !t.accent && !wholly ? mixColor(fresh, base, cool) : base;
        const plain = fresh && !wholly ? mixColor(fresh, color, cool) : color; // punctuation after an accent word
        const rise = reveal === 'rise' ? (1 - p) * 0.28 : 0;
        const blur = reveal === 'blur' ? (1 - p) * 10 : 0;
        // an underlined word followed by another carries the space inside its stroke, so the phrase reads as one
        const joined = t.under && !t.tail && i < tokens.length - 1 && tokens[i + 1].under;
        const runStart = (underAt ?? accentAt ?? start + dur) + runIndex[i] * 6;
        const drawn = t.under ? ramp(frame, runStart, 8, E.out) : 0;
        return (
          <React.Fragment key={i}>
            <span
              style={{
                display: 'inline-block',
                opacity: o,
                color: c,
                transform: rise ? `translateY(${rise}em)` : undefined,
                filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
                fontWeight: t.bold ? 700 : undefined,
                fontSize: t.quiet ? '0.72em' : undefined,
              }}
            >
              {t.under ? (
                <span style={{position: 'relative'}}>
                  {t.text}
                  {joined ? '\u00A0' : null}
                  <span
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: '-0.1em',
                      height: '0.075em',
                      borderRadius: '0.04em',
                      background: underColor ?? accent ?? color,
                      transform: `scaleX(${drawn})`,
                      transformOrigin: 'left center',
                    }}
                  />
                </span>
              ) : (
                t.text
              )}
              {t.tail ? <span style={{color: plain}}>{t.tail}</span> : null}
            </span>
            {i < tokens.length - 1 && !joined ? ' ' : null}
          </React.Fragment>
        );
      })}
    </span>
  );
};

export type StatementProps = {
  /** one or two lines; the second can say why the first matters */
  lines: string[];
  /** the beat the claim lands on: its first word is legible on this frame (put the shot's cut here too) */
  at: number;
  /** frames the words start arriving before `at`, so the cut frame is never empty ground; default 0.1 s */
  lead?: number;
  /** the beat the second line lands on; omit and it follows the first line by `lineGap` */
  secondAt?: number;
  /** one start per line, for a claim that builds phrase by phrase as the product does each part beside it (a split:
   * "Your day sorts itself" / "by project," / "and by app."); overrides `at` and `secondAt` for the lines after the first */
  linesAt?: number[];
  /** a small label above the headline, on the cut frame: the chapter and the feature's kind ("01 / 03 · Speed") */
  eyebrow?: string;
  /** the eyebrow's colour; defaults to `color`, dimmed */
  eyebrowColor?: string;
  /** the eyebrow's face; mono by default */
  eyebrowFont?: keyof typeof FONT;
  /** the subhead under the headline, smaller: why it matters. A list is a body of lines (the fact, then the reason),
   * each landing on its own beat */
  sub?: string | string[];
  /** the beat the subhead lands on (a list, one per line); omit and it follows the last line by `lineGap` */
  subAt?: number | number[];
  /** frame the underlined words (=word=) start drawing; defaults to `accentAt`, else as each lands */
  underAt?: number;
  /** the subhead's size as a share of the claim's (0.42), kept between 4.5% and 6% of the frame's height */
  subScale?: number;
  /** the subhead's colour; defaults to `secondColor`, else `color` dimmed, so the reason sits under the claim */
  subColor?: string;
  /** the subhead's face; defaults to `font`, but to the sans under a mono claim (a command-line tool's name) */
  subFont?: keyof typeof FONT;
  /** frames between the first line finishing and the second starting */
  lineGap?: number;
  out?: number;
  outMode?: 'mirror' | 'fade';
  font?: keyof typeof FONT;
  weight?: number;
  /** font size as a share of frame height (see SIZE) */
  size?: number;
  /** the size of the lines after the first as a share of the first's; 1 keeps them equal (a name over its promise:
   * the claim size over the hero's) */
  secondScale?: number;
  color: string;
  /** colour of the lines after the first; defaults to `color` */
  secondColor?: string;
  accent?: string;
  fresh?: string;
  /** frame the accent word takes its colour; omit and it arrives in it */
  accentAt?: number;
  reveal?: Reveal;
  stagger?: number;
  /** 'left' sets the block on the left margin, the layout of a feature card with an eyebrow and a body */
  align?: 'center' | 'left';
  /** the left margin as a share of the width, for `align="left"` */
  marginX?: number;
  /** vertical centre of the block as a share of height; optical centre sits a little above the middle */
  y?: number;
  tracking?: number;
  leading?: number;
  /** the block's widest line as a share of the width: 0.78 centred; with `align="left"` the margins' span, or less for
   * a split (0.42 keeps the words in the left half while the product works in the right) */
  maxWidth?: number;
};

/**
 * A full-text claim screen: one or two short lines on the ground, centred; or, with `align="left"`, an `eyebrow` and a
 * body of `sub` lines, a feature card set on the left margin.
 */
export const Statement: React.FC<StatementProps> = ({
  lines,
  at,
  lead,
  secondAt,
  linesAt,
  eyebrow,
  eyebrowColor,
  eyebrowFont = 'mono',
  sub,
  subAt,
  underAt,
  subScale = 0.42,
  subColor,
  subFont,
  lineGap = 6,
  out,
  outMode = 'mirror',
  font = 'sans',
  weight = 600,
  size = SIZE.claim,
  secondScale = 1,
  color,
  secondColor,
  accent,
  fresh,
  accentAt,
  reveal = 'rise',
  stagger = 5,
  align = 'center',
  marginX = 0.075,
  y = 0.47,
  tracking,
  leading = 1.12,
  maxWidth,
}) => {
  const {height, width, fps} = useVideoConfig();
  const px = size * height;
  const pre = lead ?? Math.round(0.1 * fps);
  // tight, but not so tight that big letters touch ('atch' fusing at 15% of the height)
  const track = tracking ?? (font === 'serif' ? -0.012 : -0.022);
  const firstWords = parse(lines[0]).length;
  const lineAt = (i: number) => (linesAt?.[i] !== undefined ? linesAt[i] : i === 0 ? at : secondAt ?? at + firstWords * stagger + lineGap);
  const lastWords = parse(lines[lines.length - 1]).length;
  const subLines = sub === undefined ? [] : Array.isArray(sub) ? sub : [sub];
  const subStagger = Math.max(2, Math.round(stagger * 0.6));
  const subStarts: number[] = [];
  subLines.forEach((l, i) => {
    const given = Array.isArray(subAt) ? subAt[i] : i === 0 ? subAt : undefined;
    const prev = i === 0 ? lineAt(lines.length - 1) + lastWords * stagger + lineGap : subStarts[i - 1] + parse(subLines[i - 1]).length * subStagger + lineGap;
    subStarts.push(given ?? prev);
  });
  // read on a phone, but never a second claim
  const subPx = Math.min(0.06 * height, Math.max(0.045 * height, px * subScale));
  const eyePx = Math.max(0.035 * height, px * 0.24);
  const left = align === 'left';
  return (
    <div
      style={{
        position: 'absolute',
        left: left ? width * marginX : 0,
        right: left ? undefined : 0,
        top: y * height,
        transform: 'translateY(-50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: left ? 'flex-start' : 'center',
        textAlign: align,
        fontFamily: FONT[font],
        fontWeight: weight,
        fontSize: px,
        letterSpacing: `${track}em`,
        lineHeight: leading,
        maxWidth: left ? width * (maxWidth ?? 1 - 2 * marginX) : width * (maxWidth ?? 0.78),
        margin: left ? 0 : '0 auto',
        fontFeatureSettings: '"ss01" on',
      }}
    >
      {eyebrow ? (
        <div
          style={{
            fontFamily: FONT[eyebrowFont],
            fontSize: eyePx,
            fontWeight: 500,
            letterSpacing: eyebrowFont === 'mono' ? '0.02em' : '0.04em',
            lineHeight: 1.2,
            marginBottom: px * 0.24,
            opacity: eyebrowColor ? 1 : 0.6,
          }}
        >
          <Words text={eyebrow} at={at - pre} stagger={3} reveal={reveal === 'cut' ? 'cut' : 'fade'} out={out} outMode="fade" color={eyebrowColor ?? color} accent={accent} />
        </div>
      ) : null}
      {lines.map((line, i) => (
        <div key={i} style={{fontSize: i >= 1 ? `${secondScale}em` : undefined}}>
          <Words
            text={line}
            at={lineAt(i) - pre}
            stagger={stagger}
            reveal={reveal}
            out={out === undefined ? undefined : out + Math.min(i, 3) * 4}
            outMode={outMode}
            color={i >= 1 && secondColor ? secondColor : color}
            accent={accent}
            fresh={fresh}
            accentAt={accentAt}
            underAt={underAt}
          />
        </div>
      ))}
      {subLines.length ? (
        <div
          style={{
            fontSize: subPx,
            fontWeight: 500,
            letterSpacing: '-0.008em',
            lineHeight: 1.3,
            marginTop: subPx * 0.55,
            opacity: subColor || secondColor ? 1 : 0.78,
            fontFamily: FONT[subFont ?? (font === 'mono' ? 'sans' : font)],
            display: 'flex',
            flexDirection: 'column',
            alignItems: left ? 'flex-start' : 'center',
          }}
        >
          {subLines.map((l, i) => (
            <div key={i}>
              <Words
                text={l}
                at={subStarts[i] - pre}
                stagger={subStagger}
                reveal={reveal === 'cut' ? 'fade' : reveal}
                out={out === undefined ? undefined : out + 6 + i * 3}
                outMode={outMode}
                color={subColor ?? secondColor ?? color}
                accent={accent}
                fresh={fresh}
                accentAt={accentAt}
                underAt={underAt}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

/** Types `text` at `cps` characters a second from `at`, with a caret that blinks only while idle. */
export const Typed: React.FC<{
  text: string;
  at: number;
  cps?: number;
  caret?: boolean;
  caretColor?: string;
  /** colour of the last few characters while typing (the newest-letter accent) */
  fresh?: string;
  style?: React.CSSProperties;
}> = ({text, at, cps = 28, caret = true, caretColor = 'currentColor', fresh, style}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const n = Math.max(0, Math.min(text.length, Math.floor(((frame - at) / fps) * cps)));
  const typing = frame >= at && n < text.length;
  const blinkOn = typing || frame < at || Math.floor((frame - at) / (fps * 0.5)) % 2 === 0;
  const head = fresh && typing ? text.slice(0, Math.max(0, n - 1)) : text.slice(0, n);
  const tail = fresh && typing ? text.slice(Math.max(0, n - 1), n) : '';
  return (
    <span style={{whiteSpace: 'pre', ...style}}>
      {head}
      {tail ? <span style={{color: fresh}}>{tail}</span> : null}
      {caret ? (
        <span
          style={{
            display: 'inline-block',
            width: '0.07em',
            height: '1.05em',
            marginLeft: '0.04em',
            verticalAlign: '-0.15em',
            background: caretColor,
            opacity: blinkOn ? 1 : 0,
          }}
        />
      ) : null}
    </span>
  );
};

/** A number that rolls from `from` to `to`, in tabular figures so the width never jitters. */
export const Count: React.FC<{
  from: number;
  to: number;
  at: number;
  dur: number;
  format?: (n: number) => string;
  style?: React.CSSProperties;
}> = ({from, to, at, dur, format = (n) => Math.round(n).toLocaleString('en-US'), style}) => {
  const frame = useCurrentFrame();
  const v = from + (to - from) * ramp(frame, at, dur, E.outSoft);
  return <span style={{fontVariantNumeric: 'tabular-nums', ...style}}>{format(v)}</span>;
};
