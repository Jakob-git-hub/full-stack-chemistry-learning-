import React from 'react';
import {useCurrentFrame} from 'remotion';
import {E, mix, mixColor, ramp} from './ease';
import {FONT} from './type';
import {uiType} from './mac';

// Developer tools: source in an editor with a gutter, a terminal card, and code that changes in place. For a
// formatter or a linter (whitespace-only changes) CodeMorph flies each token from its old place to its new one.
// Every size is in scene pixels; put these inside a Camera for the macro crops.

// The mono advance as a share of the font size, measured in the page with the same font stack the DOM uses (it is
// about 0.615 here, not the 0.6 one would guess, and a guess makes adjacent tokens collide).
let advance: number | null = null;
export const monoAdvance = () => {
  if (advance !== null) return advance;
  if (typeof document === 'undefined') return 0.6;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return 0.6;
  ctx.font = `100px ${FONT.mono}`;
  advance = ctx.measureText('0123456789abcdefghijklmnopqrstuvwxyz{}()[]').width / (42 * 100);
  return advance;
};

// A restrained dark theme: low-chroma tints, so the product's accent stays the only loud colour on screen.
export const SYN = {
  ink: '#E4E5E9',
  kw: '#D7A9C6',
  type: '#9EC3E0',
  num: '#D9C08E',
  str: '#C9D19A',
  punct: '#8C9099',
  dim: '#5C616B',
  gutter: '#474B54',
};

// Keywords of the C family, Swift, TypeScript, Rust, Go and Python: enough for a few lines on screen to colour the
// way their editors do.
const KEYWORDS = new Set(
  [
    'struct class enum var let const func fn function def if else elif return some any in is as import from export',
    'true false guard private public internal fileprivate open static final override self Self super this init deinit',
    'extension protocol associatedtype typealias subscript where throws throw rethrows try do catch defer inout',
    'mutating lazy weak unowned convenience required indirect actor nonisolated get set willSet didSet',
    'for while repeat break continue match case default switch async await new type interface implements extends',
    'readonly abstract declare namespace keyof typeof instanceof void yield impl trait pub use mod crate mut ref dyn',
    'move unsafe loop nil null undefined None True False lambda with pass raise not and or package go chan map range',
    'select',
  ]
    .join(' ')
    .split(' '),
);

export type Tok = {text: string; line: number; col: number};

export const tokenize = (src: string): Tok[] => {
  const out: Tok[] = [];
  src.split('\n').forEach((line, li) => {
    const re = /[A-Za-z_@$][A-Za-z0-9_]*|\d+(?:\.\d+)?|"[^"]*"|->|\S/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line))) out.push({text: m[0], line: li, col: m.index});
  });
  return out;
};

export const colorOf = (t: string) => {
  if (KEYWORDS.has(t) || t.startsWith('@')) return SYN.kw;
  if (/^\d/.test(t)) return SYN.num;
  if (t.startsWith('"')) return SYN.str;
  if (/^[A-Z]/.test(t)) return SYN.type;
  if (/^[A-Za-z_$]/.test(t)) return SYN.ink;
  return SYN.punct;
};

/**
 * Code that reformats itself: every token glides from its place in `before` to its place in `after`, starting at
 * `at`, in a wave down the file (`wave` frames per line, counted from the first line that moves, so the first token
 * to move leaves on `at` itself: a one-line edit answers its key press on the frame). Before `at` an optional typing
 * window hides the not-yet-typed tail of one line.
 */
export const CodeMorph: React.FC<{
  before: string;
  after: string;
  at: number;
  dur?: number;
  wave?: number;
  size: number;
  lh: number;
  x: number;
  y: number;
  typing?: {line: number; col: number; from: number; to: number};
  caretColor?: string;
  /** the colour a moving token takes as it leaves, cooling back to its own over about two of its moves */
  flash?: string;
  /** E.inOut lands a move on a beat; E.out answers a key press on the frame it lands */
  ease?: (t: number) => number;
}> = ({before, after, at, dur = 20, wave = 1.5, size, lh, x, y, typing, caretColor = '#E4E5E9', flash, ease = E.inOut}) => {
  const frame = useCurrentFrame();
  const a = React.useMemo(() => tokenize(before), [before]);
  const b = React.useMemo(() => tokenize(after), [after]);
  if (a.length !== b.length || a.some((t, i) => t.text !== b[i].text)) {
    throw new Error(`CodeMorph: before and after differ in tokens (${a.length} vs ${b.length})`);
  }
  const cw = size * monoAdvance();
  let typedTo = Infinity;
  if (typing && frame < at) {
    const p = Math.max(0, Math.min(1, (frame - typing.from) / Math.max(1, typing.to - typing.from)));
    const lineLen = before.split('\n')[typing.line].length;
    typedTo = typing.col + Math.round(p * (lineLen - typing.col));
  }
  // the wave starts at the first line that moves, not at the top of the file
  const first = React.useMemo(
    () => a.reduce((m, t, i) => (t.line !== b[i].line || t.col !== b[i].col ? Math.min(m, b[i].line) : m), Infinity),
    [a, b],
  );
  const nodes: React.ReactNode[] = [];
  a.forEach((ta, i) => {
    const tb = b[i];
    let text = ta.text;
    if (typing && frame < at && ta.line === typing.line) {
      if (ta.col >= typedTo) return;
      if (ta.col + ta.text.length > typedTo) text = ta.text.slice(0, typedTo - ta.col);
    }
    const moves = ta.line !== tb.line || ta.col !== tb.col;
    const delay = moves ? (tb.line - first) * wave : 0;
    const p = moves ? ramp(frame, at + delay, dur, ease) : 0;
    const px = mix(ta.col, tb.col, p) * cw;
    const py = mix(ta.line, tb.line, p) * lh;
    const lit = flash && moves ? Math.max(0, ramp(frame, at + delay, 3, E.out) - ramp(frame, at + delay + dur * 0.5, dur * 2, E.inOut)) : 0;
    const color = lit > 0.01 ? mixColor(colorOf(ta.text), flash as string, lit) : colorOf(ta.text);
    nodes.push(
      <span
        key={i}
        style={{position: 'absolute', left: x + px, top: y + py, color, whiteSpace: 'pre'}}
      >
        {text}
      </span>,
    );
  });
  let caret: React.ReactNode = null;
  if (typing && frame >= typing.from - 30 && frame < at) {
    // solid while typing and before it starts; blinks only once the line is done
    const blink = frame <= typing.to ? true : Math.floor((frame - typing.to) / 16) % 2 === 0;
    caret = (
      <span
        style={{
          position: 'absolute',
          left: x + Math.min(typedTo, 999) * cw - (typedTo === Infinity ? 0 : 0) + 1,
          top: y + typing.line * lh + lh * 0.12,
          width: Math.max(3, size * 0.07),
          height: lh * 0.76,
          background: caretColor,
          opacity: blink ? 1 : 0,
        }}
      />
    );
  }
  return (
    <div style={{position: 'absolute', inset: 0, fontFamily: FONT.mono, fontSize: size, lineHeight: `${lh}px`}}>
      {nodes}
      {caret}
    </div>
  );
};

/** One terminal line made of coloured runs. */
export const Runs: React.FC<{runs: [string, string][]; style?: React.CSSProperties}> = ({runs, style}) => (
  <div style={{whiteSpace: 'pre', ...style}}>
    {runs.map(([t, c], i) => (
      <span key={i} style={{color: c}}>
        {t}
      </span>
    ))}
  </div>
);

/** The dark editor chrome: a tab with the file name (and the unsaved dot), a gutter of line numbers. `codeX`/`codeY`
 * are where the code's first column and line sit, in scene pixels; put the code (CodeMorph, Runs) in `children`. */
export const EditorFrame: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  file: string;
  dirty?: boolean;
  lines: number;
  size: number;
  lh: number;
  codeX: number;
  codeY: number;
  children?: React.ReactNode;
}> = ({x, y, w, h, file, dirty = false, lines, size, lh, codeX, codeY, children}) => {
  const tabH = Math.round(size * 1.55);
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        borderRadius: 26,
        background: '#14161B',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '0 1px 0 rgba(255,255,255,0.04) inset, 0 40px 100px rgba(0,0,0,0.55), 0 10px 30px rgba(0,0,0,0.35)',
        overflow: 'hidden',
      }}
    >
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: tabH, background: '#0F1115', borderBottom: '1px solid rgba(255,255,255,0.06)'}}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            height: tabH,
            padding: `0 ${size * 0.9}px`,
            display: 'flex',
            alignItems: 'center',
            gap: size * 0.5,
            background: '#14161B',
            borderRight: '1px solid rgba(255,255,255,0.06)',
            fontFamily: FONT.sans,
            ...uiType(size * 0.62),
            fontWeight: 500,
            color: '#C9CBD1',
          }}
        >
          <FileGlyph size={size * 0.62} />
          {file}
          <span style={{width: size * 0.3, height: size * 0.3, borderRadius: 99, background: '#C9CBD1', opacity: dirty ? 0.9 : 0, marginLeft: size * 0.1}} />
        </div>
      </div>
      <div style={{position: 'absolute', left: 0, top: codeY - y, fontFamily: FONT.mono, fontSize: size * 0.78, lineHeight: `${lh}px`, color: SYN.gutter}}>
        {Array.from({length: lines}, (_, i) => (
          <div key={i} style={{width: codeX - x - size * 1.1, textAlign: 'right'}}>
            {i + 1}
          </div>
        ))}
      </div>
      <div style={{position: 'absolute', left: -x, top: -y, width: 4000, height: 4000}}>{children}</div>
    </div>
  );
};

/** A generic source-file glyph (no language's logo): a page with a code chevron. */
export const FileGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#9EC3E0" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M10.5 11.5l-2 2 2 2M13.5 11.5l2 2-2 2" />
  </svg>
);

// a #rrggbb colour at an opacity
const tint = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${a})`;

/** A folder glyph for sidebar rows. */
export const FolderGlyph: React.FC<{size: number; color?: string}> = ({size, color = SYN.type}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round">
    <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.2h8.5A1.5 1.5 0 0 1 21 8.7v9.8A1.5 1.5 0 0 1 19.5 20h-15A1.5 1.5 0 0 1 3 18.5z" />
  </svg>
);

/**
 * One row of a project sidebar (a file tree): the indent, a chevron for a folder, its glyph and its name. `lit` (0 to
 * 1) marks it in the product's accent, as when the proof acts on that file; `hot` (0 to 1) is the pointer's hover.
 * Place each row yourself (top = the first row's y + i * h) so rows can arrive, fold away or close up.
 */
export const TreeRow: React.FC<{
  x: number;
  y: number;
  w: number;
  name: string;
  h?: number;
  size?: number;
  folder?: boolean;
  open?: boolean;
  depth?: number;
  lit?: number;
  hot?: number;
  accent?: string;
  style?: React.CSSProperties;
}> = ({x, y, w, name, h = 76, size = 40, folder, open = true, depth = 0, lit = 0, hot = 0, accent = '#FF6A3D', style}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      width: w,
      height: h,
      borderRadius: h * 0.18,
      display: 'flex',
      alignItems: 'center',
      gap: size * 0.45,
      paddingLeft: size * (0.55 + depth * 1.1) + (folder ? 0 : size),
      fontFamily: FONT.sans,
      ...uiType(size),
      fontWeight: 500,
      color: SYN.ink,
      whiteSpace: 'nowrap',
      background: lit > 0 ? tint(accent, 0.2 * lit) : hot > 0 ? `rgba(255,255,255,${0.07 * hot})` : undefined,
      boxShadow: lit > 0 ? `inset 0 0 0 2px ${tint(accent, 0.55 * lit)}` : undefined,
      ...style,
    }}
  >
    {folder ? <span style={{color: SYN.punct, fontSize: size * 0.6, width: size * 0.55, display: 'inline-block', transform: `rotate(${open ? 90 : 0}deg)`}}>›</span> : null}
    {folder ? <FolderGlyph size={size * 0.95} /> : <FileGlyph size={size * 0.85} />}
    <span>{name}</span>
  </div>
);

/** A dark terminal card; put its lines (Runs, Typed) in `children`. */
export const TermFrame: React.FC<{x: number; y: number; w: number; h: number; title?: string; children?: React.ReactNode; style?: React.CSSProperties}> = ({
  x,
  y,
  w,
  h,
  title,
  children,
  style,
}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      width: w,
      height: h,
      borderRadius: 26,
      background: '#0E1014',
      border: '1px solid rgba(255,255,255,0.08)',
      boxShadow: '0 1px 0 rgba(255,255,255,0.04) inset, 0 40px 100px rgba(0,0,0,0.55), 0 10px 30px rgba(0,0,0,0.35)',
      overflow: 'hidden',
      ...style,
    }}
  >
    {title ? (
      <div style={{height: 54, display: 'flex', alignItems: 'center', gap: 12, paddingLeft: 24, borderBottom: '1px solid rgba(255,255,255,0.06)', position: 'relative'}}>
        {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
          <span key={c} style={{width: 15, height: 15, borderRadius: 99, background: c, opacity: 0.9}} />
        ))}
        <span style={{position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: FONT.sans, ...uiType(22), fontWeight: 600, color: 'rgba(255,255,255,0.55)'}}>{title}</span>
      </div>
    ) : null}
    {children}
  </div>
);
