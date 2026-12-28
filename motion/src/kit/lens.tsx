import React, {useId} from 'react';
import {AbsoluteFill, Freeze, random, useCurrentFrame, useVideoConfig} from 'remotion';
import {E, clamp01, mix} from './ease';

// The cinematic layer: a camera that moves in three dimensions around the product, a lens that has depth of field and
// fringes, a shutter that smears what moves fast, and hits that shake the frame. The product stays the subject; these
// make it look filmed rather than laid out.

type Ease = (t: number) => number;
/** A hit: a frame, or [frame, strength 0 to 1]. */
export type Hit = number | [number, number];

const hitOf = (h: Hit): [number, number] => (typeof h === 'number' ? [h, 1] : h);

/**
 * A value through keys [frame, value, ease?]. Each segment eases with the ease of the key it ends on (E.inOut when
 * none); before the first key and after the last the value holds.
 */
export const keys = (frame: number, ks: Array<[number, number, Ease?]>): number => {
  if (frame <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    const [f1, v1, ease = E.inOut] = ks[i];
    const [f0, v0] = ks[i - 1];
    if (frame <= f1) return mix(v0, v1, ease(clamp01((frame - f0) / Math.max(1e-6, f1 - f0))));
  }
  return ks[ks.length - 1][1];
};

/** 1 on a hit, decaying with a time constant of `tau` frames: the strongest of the hits so far. */
export const impulse = (frame: number, hits: Hit[], tau = 6) => {
  let v = 0;
  for (const h of hits) {
    const [f, s] = hitOf(h);
    if (frame >= f) v = Math.max(v, s * Math.exp(-(frame - f) / tau));
  }
  return v;
};

// ---------------------------------------------------------------------------------------------------------------
// The camera

export type Cam = {
  /** the point of the subject the camera aims at, in the subject's own pixels: it sits on the frame's centre */
  ax: number;
  ay: number;
  /** scale of the subject (a dolly or a zoom) */
  s: number;
  /** tilt (positive: the top leans away), pan (positive: the right side leans away) and roll, in degrees */
  rx: number;
  ry: number;
  rz: number;
  /** distance toward the lens, in pixels */
  z?: number;
  /** where the aim point lands on the frame, if not its centre */
  cx?: number;
  cy?: number;
};

const camTransform = (c: Cam, W: number, H: number) =>
  `translate(${c.cx ?? W / 2}px, ${c.cy ?? H / 2}px) translateZ(${c.z ?? 0}px) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale(${c.s}) translate(${-c.ax}px, ${-c.ay}px)`;

/**
 * A subject (any 2D layout in its own pixels) seen by a camera: the camera aims at (ax, ay), orbits it with rx, ry
 * and rz, and dollies with s. `perspective` is the lens: about 1100 is a wide lens that exaggerates depth, 2400 a
 * long lens that flattens it. Children are drawn from the subject's (0, 0).
 */
export const Space: React.FC<{cam: Cam; perspective?: number; w: number; h: number; preserve3d?: boolean; children: React.ReactNode}> = ({
  cam,
  perspective = 1500,
  w,
  h,
  preserve3d = false,
  children,
}) => {
  const {width, height} = useVideoConfig();
  return (
    <AbsoluteFill style={{perspective, perspectiveOrigin: '50% 50%', overflow: 'hidden'}}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: w,
          height: h,
          transformOrigin: '0 0',
          transform: camTransform(cam, width, height),
          transformStyle: preserve3d ? 'preserve-3d' : undefined,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** Where a point of the subject lands on the frame under a camera, for things drawn in the frame's own space (a flare). */
export const project = (u: number, v: number, c: Cam, W: number, H: number, perspective = 1500) => {
  const rad = Math.PI / 180;
  let x = (u - c.ax) * c.s;
  let y = (v - c.ay) * c.s;
  let z = 0;
  // rotateZ, then rotateY, then rotateX: the order CSS applies them to a point
  const [cz, sz] = [Math.cos(c.rz * rad), Math.sin(c.rz * rad)];
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  const [cy, sy] = [Math.cos(c.ry * rad), Math.sin(c.ry * rad)];
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const [cx, sx] = [Math.cos(c.rx * rad), Math.sin(c.rx * rad)];
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  z += c.z ?? 0;
  const X = (c.cx ?? W / 2) + x;
  const Y = (c.cy ?? H / 2) + y;
  const k = perspective / Math.max(1, perspective - z);
  return {x: W / 2 + (X - W / 2) * k, y: H / 2 + (Y - H / 2) * k, k, z};
};

/** Interpolate two camera positions. */
export const camMix = (a: Cam, b: Cam, t: number): Cam => ({
  ax: mix(a.ax, b.ax, t),
  ay: mix(a.ay, b.ay, t),
  s: a.s * Math.pow(b.s / a.s, t), // a dolly reads even when scale moves geometrically
  rx: mix(a.rx, b.rx, t),
  ry: mix(a.ry, b.ry, t),
  rz: mix(a.rz, b.rz, t),
  z: mix(a.z ?? 0, b.z ?? 0, t),
  cx: a.cx === undefined && b.cx === undefined ? undefined : mix(a.cx ?? 960, b.cx ?? 960, t),
  cy: a.cy === undefined && b.cy === undefined ? undefined : mix(a.cy ?? 540, b.cy ?? 540, t),
});

/** A camera through keyed positions [frame, cam, ease?], each segment on the ease of the key it ends on. */
export const camAt = (frame: number, ks: Array<[number, Cam, Ease?]>): Cam => {
  if (frame <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    const [f1, c1, ease = E.camera] = ks[i];
    const [f0, c0] = ks[i - 1];
    if (frame <= f1) return camMix(c0, c1, ease(clamp01((frame - f0) / Math.max(1e-6, f1 - f0))));
  }
  return ks[ks.length - 1][1];
};

// ---------------------------------------------------------------------------------------------------------------
// The lens

/**
 * Depth of field on a flat subject: sharp inside a band, soft outside it. The band runs across the subject at
 * `angle` (180: from top to bottom, 90: from left to right), from `from` to `to` per cent, with `feather` per cent of
 * falloff. Put it inside the Space, around the subject, so the band tilts with it; move the band to rack focus.
 * It draws the subject twice.
 */
export const Focus: React.FC<{blur: number; from: number; to: number; feather?: number; angle?: number; children: React.ReactNode}> = ({
  blur,
  from,
  to,
  feather = 14,
  angle = 180,
  children,
}) => {
  if (blur < 0.4) return <>{children}</>;
  const mask = `linear-gradient(${angle}deg, transparent ${from - feather}%, #000 ${from}%, #000 ${to}%, transparent ${to + feather}%)`;
  return (
    <>
      <div style={{position: 'absolute', inset: 0, filter: `blur(${blur}px)`}}>{children}</div>
      <div style={{position: 'absolute', inset: 0, maskImage: mask, WebkitMaskImage: mask}}>{children}</div>
    </>
  );
};

/** A blur along one direction (a whip, a fast pan): `x` and `y` are its spread in pixels. */
export const DirBlur: React.FC<{x?: number; y?: number; children: React.ReactNode}> = ({x = 0, y = 0, children}) => {
  const id = `db${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (Math.abs(x) < 0.4 && Math.abs(y) < 0.4) return <>{children}</>;
  return (
    <AbsoluteFill>
      <svg width={0} height={0} style={{position: 'absolute'}}>
        <filter id={id} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={`${Math.abs(x)} ${Math.abs(y)}`} edgeMode="duplicate" />
        </filter>
      </svg>
      <AbsoluteFill style={{filter: `url(#${id})`}}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * A shutter that stays open: the children drawn at `samples` moments across the last `shutter` of a frame and laid
 * over each other, so what moves fast smears along its path and what stands still stays sharp. Costly: give it only
 * the frames that move (`active`). A transparent subject leaves a fading trail, brightest at its head. The children
 * must read the frame themselves (a component that calls useCurrentFrame): an element computed outside and passed in
 * is the same in every sample, so nothing smears. Never sample what moves in steps (a caret, a ticking count): each
 * sample shows a different step, and the frame shows two of them. Keep it where the film's frames are its own (inside
 * a Shot, or at the top level): its samples are Freezes, and Remotion hands a Freeze's children the composition's own
 * frame, clamped to the composition's length, so inside a <Sequence> that shifts time, or a TimeWarp that runs ahead,
 * every sample lands at the wrong moment.
 */
export const Shutter: React.FC<{
  samples?: number;
  shutter?: number;
  active?: boolean;
  /** the shot's first frame: no moment before it is sampled, so a cut stays a cut */
  from?: number;
  children: React.ReactNode;
}> = ({samples = 6, shutter = 0.6, active = true, from = -Infinity, children}) => {
  const frame = useCurrentFrame();
  if (!active || samples < 2) return <>{children}</>;
  return (
    <AbsoluteFill>
      {Array.from({length: samples}, (_, i) => (
        <AbsoluteFill key={i} style={{opacity: 1 / (i + 1)}}>
          <Freeze frame={Math.max(from, frame - (shutter * i) / (samples - 1))}>{children}</Freeze>
        </AbsoluteFill>
      ))}
    </AbsoluteFill>
  );
};

/** Time itself bent: the children see `map(frame)` (a speed ramp, a freeze, a rewind). */
export const TimeWarp: React.FC<{map: (frame: number) => number; children: React.ReactNode}> = ({map, children}) => {
  const frame = useCurrentFrame();
  return <Freeze frame={map(frame)}>{children}</Freeze>;
};

/**
 * An anamorphic streak: the long horizontal flare a cinema lens draws through a bright point, with its hot core.
 * In the frame's own pixels; `project` finds where a point of the subject is.
 */
export const Streak: React.FC<{x: number; y: number; intensity?: number; length?: number; thickness?: number; color?: string; core?: number}> = ({
  x,
  y,
  intensity = 1,
  length = 1500,
  thickness = 3,
  color = '#E8B04B',
  core = 26,
}) => {
  if (intensity <= 0.01) return null;
  const L = length * (0.55 + 0.45 * intensity);
  const line = (h: number, blur: number, alpha: number, len: number) => (
    <div
      style={{
        position: 'absolute',
        left: x - len / 2,
        top: y - h / 2,
        width: len,
        height: h,
        borderRadius: h,
        background: `linear-gradient(90deg, transparent 0%, ${color}00 6%, ${color} 38%, #FFF8EA 50%, ${color} 62%, ${color}00 94%, transparent 100%)`,
        filter: `blur(${blur}px)`,
        opacity: alpha * intensity,
        mixBlendMode: 'screen',
      }}
    />
  );
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {line(thickness * 9, 14, 0.28, L * 0.7)}
      {line(thickness, 1.2, 0.9, L)}
      <div
        style={{
          position: 'absolute',
          left: x - core * 2,
          top: y - core * 2,
          width: core * 4,
          height: core * 4,
          borderRadius: '50%',
          background: `radial-gradient(circle, #FFF8EA 0%, ${color}CC 18%, ${color}33 42%, transparent 70%)`,
          opacity: intensity,
          mixBlendMode: 'screen',
        }}
      />
    </AbsoluteFill>
  );
};

/** The frame shaken by hits: a sharp jolt that dies away, as a handheld camera takes an impact. */
export const Shake: React.FC<{hits: Hit[]; amp?: number; tau?: number; children: React.ReactNode}> = ({hits, amp = 16, tau = 5, children}) => {
  const frame = useCurrentFrame();
  const k = impulse(frame, hits, tau);
  const f = Math.floor(frame);
  const x = (random(`shx${f}`) - 0.5) * 2 * amp * k;
  const y = (random(`shy${f}`) - 0.5) * 2 * amp * k;
  const r = (random(`shr${f}`) - 0.5) * 1.2 * k;
  return <AbsoluteFill style={{transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(${1 + 0.03 * k})`}}>{children}</AbsoluteFill>;
};

/**
 * The lens over the whole film: colour fringes (chromatic aberration) that flare on hits, a vignette, grain, and a
 * flash of exposure on the hardest hits. Wrap the Stage's contents in it, once.
 */
export const Lens: React.FC<{
  /** the resting fringe, in pixels (0.6 is a good lens; 2 an old one) */
  ca?: number;
  caHits?: Hit[];
  /** the fringe a full-strength hit adds */
  caKick?: number;
  vignette?: number;
  grain?: number;
  /** how many frames a hit's fringe takes to fade (its time constant) */
  caTau?: number;
  flashes?: Hit[];
  flashColor?: string;
  /** a flash is an exposure: how far a full one pushes the picture's brightness (blacks stay black, lights bloom) */
  flashGain?: number;
  /** and how much light it lays over the frame (this one lifts the blacks, so keep it small) */
  flashLift?: number;
  children: React.ReactNode;
}> = ({ca = 0.6, caHits = [], caKick = 7, caTau = 5, vignette = 0.5, grain = 0.05, flashes = [], flashColor = '#FFF6E6', flashGain = 0.9, flashLift = 0.14, children}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const d = ca + caKick * impulse(frame, caHits, caTau);
  const flash = impulse(frame, flashes, 3.2);
  const filter = [d > 0.25 ? `url(#ca${id})` : '', flash > 0.01 ? `brightness(${1 + flashGain * flash})` : ''].filter(Boolean).join(' ');
  const seed = Math.floor(random(`lens-grain-${Math.floor(frame)}`) * 1000);
  return (
    <AbsoluteFill>
      <svg width={0} height={0} style={{position: 'absolute'}}>
        <filter id={`ca${id}`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
          <feOffset in="r" dx={-d} dy={0} result="ro" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
          <feOffset in="b" dx={d} dy={0} result="bo" />
          <feBlend in="ro" in2="g" mode="screen" result="rg" />
          <feBlend in="rg" in2="bo" mode="screen" />
        </filter>
      </svg>
      <AbsoluteFill style={{filter: filter || undefined}}>{children}</AbsoluteFill>
      {vignette > 0 ? (
        <AbsoluteFill style={{pointerEvents: 'none', background: `radial-gradient(ellipse 75% 70% at 50% 48%, transparent 52%, rgba(0,0,0,${vignette}) 100%)`}} />
      ) : null}
      {grain > 0 ? (
        <AbsoluteFill style={{pointerEvents: 'none', mixBlendMode: 'overlay', opacity: grain * 8}}>
          <svg width={width} height={height}>
            <filter id={`gr${id}`}>
              <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={1} seed={seed} stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
            </filter>
            <rect width="100%" height="100%" filter={`url(#gr${id})`} opacity={0.55} />
          </svg>
        </AbsoluteFill>
      ) : null}
      {flash > 0.01 ? <AbsoluteFill style={{pointerEvents: 'none', background: flashColor, opacity: flashLift * flash, mixBlendMode: 'screen'}} /> : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------------------------
// Type that hits

/**
 * Words that hit on a beat, landing on `at` itself (the move leads into the beat). `drop`: from oversize, smearing
 * as it lands. `slide`: in from the left at speed, leaning and smeared along its path. `cut`: there on the frame.
 * `out` takes it away the way it came, fast. `size` is a share of the frame's height.
 */
export const Slam: React.FC<{
  /** words; `_word_` takes the accent colour (from `accentAt`, if given) */
  text: string;
  at: number;
  size: number;
  color: string;
  mode?: 'drop' | 'slide' | 'cut' | 'rise';
  weight?: number;
  tracking?: number;
  x?: number;
  y?: number;
  align?: 'left' | 'center';
  out?: number;
  /** how it leaves: `slide` away to the right, or `through` the lens (it grows past the camera) */
  outMode?: 'slide' | 'through';
  outDur?: number;
  /** which way a slide leaves: 1 right (on through), -1 left (with a camera that pans right) */
  outDir?: 1 | -1;
  accent?: string;
  accentAt?: number;
  font?: string;
  lead?: number;
  lineHeight?: number;
}> = ({
  text,
  at,
  size,
  color,
  mode = 'drop',
  weight = 800,
  tracking = -0.035,
  x,
  y = 0.5,
  align = 'center',
  out,
  outMode = 'slide',
  outDur,
  outDir = 1,
  accent,
  accentAt,
  font,
  lead = 7,
  lineHeight = 1.05,
}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const px = size * height;
  const p = mode === 'cut' ? (frame >= at ? 1 : 0) : clamp01((frame - (at - lead)) / lead);
  if (p <= 0) return null;
  const e = mode === 'cut' ? 1 : E.out(p);
  const od = outDur ?? (outMode === 'through' ? 12 : 6);
  const q = out === undefined ? 0 : clamp01((frame - out) / od);
  if (q >= 1) return null;
  const qe = E.in(q);
  let transform = '';
  let blurX = 0;
  let blurAll = 0;
  let opacity = 1;
  if (mode === 'drop') {
    transform = `scale(${mix(1.7, 1, e)})`;
    blurAll = (1 - e) * 14;
    opacity = Math.min(1, p * 2.2);
  } else if (mode === 'slide') {
    transform = `translateX(${mix(-0.55 * width, 0, e)}px) skewX(${mix(-16, 0, e)}deg)`;
    blurX = (1 - e) * 60;
    opacity = Math.min(1, p * 3);
  } else if (mode === 'rise') {
    transform = `translateY(${(1 - e) * 0.35 * px}px)`;
    blurAll = (1 - e) * 8;
    opacity = e;
  }
  if (q > 0 && outMode === 'slide') {
    transform += ` translateX(${outDir * qe * 0.6 * width}px) skewX(${-14 * outDir * qe}deg)`;
    blurX = Math.max(blurX, qe * 60);
    opacity *= 1 - qe;
  } else if (q > 0) {
    transform += ` scale(${1 + 5 * qe})`;
    blurAll = Math.max(blurAll, qe * 26);
    opacity *= 1 - clamp01((q - 0.3) / 0.7);
  }
  const lit = accentAt === undefined || frame >= accentAt;
  const words = text.split(/(_[^_]+_)/).filter(Boolean).map((part, i) =>
    part.startsWith('_') && part.endsWith('_') ? (
      <span key={i} style={{color: lit && accent ? accent : color}}>
        {part.slice(1, -1)}
      </span>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
  const left = align === 'center' ? 0 : (x ?? 0.075) * width;
  const block = (
    <div
      style={{
        position: 'absolute',
        left,
        right: align === 'center' ? 0 : undefined,
        top: y * height - px * 0.62,
        textAlign: align,
        fontFamily: font ?? '"SF Pro Display", -apple-system, sans-serif',
        fontSize: px,
        fontWeight: weight,
        letterSpacing: `${tracking}em`,
        lineHeight,
        color,
        whiteSpace: 'pre',
        transform,
        transformOrigin: align === 'center' ? '50% 50%' : '0% 50%',
        filter: blurAll > 0.3 ? `blur(${blurAll}px)` : undefined,
        opacity,
      }}
    >
      {words}
    </div>
  );
  return blurX > 0.4 ? <DirBlur x={blurX}>{block}</DirBlur> : <AbsoluteFill>{block}</AbsoluteFill>;
};

// ---------------------------------------------------------------------------------------------------------------
// Depth of field in the frame's own pixels

/** A band of focus across the frame: its centre, its direction as a CSS gradient's angle, and its half-width. */
export type Band = {x: number; y: number; angle: number; half: number};

/**
 * Where a camera's plane of focus crosses a flat subject: the subject's point (u, v) is sharp, and so is all of the
 * subject within `dz` pixels of its depth. On a flat subject the points at one depth lie on a straight line in the
 * frame too, so focus is a straight band, as a tilt-shift lens draws it. Null when the subject faces the lens square,
 * which puts all of it in focus.
 */
export const focusBand = (c: Cam, u: number, v: number, W: number, H: number, P = 1500, dz = 120): Band | null => {
  const p0 = project(u, v, c, W, H, P);
  const pu = project(u + 1, v, c, W, H, P);
  const pv = project(u, v + 1, c, W, H, P);
  const a = pu.x - p0.x;
  const b = pv.x - p0.x;
  const cc = pu.y - p0.y;
  const d = pv.y - p0.y;
  const zu = pu.z - p0.z;
  const zv = pv.z - p0.z;
  const det = a * d - b * cc;
  if (Math.abs(det) < 1e-9) return null;
  // the depth's gradient across the frame: solve [a cc; b d] [gx gy] = [zu zv]
  const gx = (zu * d - cc * zv) / det;
  const gy = (a * zv - b * zu) / det;
  const g = Math.hypot(gx, gy);
  if (g < 1e-4) return null;
  return {x: p0.x, y: p0.y, angle: (Math.atan2(gx, -gy) * 180) / Math.PI, half: dz / g};
};

/**
 * A scene filmed with a shallow depth of field: `render` draws the scene, and it is drawn three times (sharp, a
 * little soft, out of focus), each masked to its share of the frame so the three add up to one picture with no halo
 * round the sharp parts. `blur` is the blur at its strongest, in frame pixels. With no band, it draws the scene once.
 */
export const ScreenFocus: React.FC<{band: Band | null; blur: number; render: () => React.ReactNode; feather?: number}> = ({
  band,
  blur,
  render,
  feather = 0.9,
}) => {
  const {width: W, height: H} = useVideoConfig();
  if (!band || blur < 0.6 || band.half > 5000) return <AbsoluteFill>{render()}</AbsoluteFill>;
  const t = (band.angle * Math.PI) / 180;
  const sn = Math.sin(t);
  const cs = Math.cos(t);
  const L = Math.abs(W * sn) + Math.abs(H * cs);
  const p0 = (band.x - W / 2) * sn - (band.y - H / 2) * cs + L / 2;
  const h0 = Math.max(8, band.half);
  const f0 = Math.max(40, h0 * feather);
  const h1 = h0 + f0;
  const f1 = Math.max(90, h1 * 1.1);
  const cov = (d: number, h: number, f: number) => (d <= h ? 1 : d >= h + f ? 0 : 1 - (d - h) / f);
  const breaks = [0, h0, h1, h1 + f1];
  const positions = [...breaks.slice(1).reverse().map((d) => p0 - d), p0, ...breaks.slice(1).map((d) => p0 + d)];
  const mask = (w: (d: number) => number) => {
    const g = `linear-gradient(${band.angle.toFixed(2)}deg, ${positions
      .map((p) => `rgba(0,0,0,${Math.min(1, Math.max(0, w(Math.abs(p - p0)))).toFixed(3)}) ${p.toFixed(1)}px`)
      .join(', ')})`;
    return {maskImage: g, WebkitMaskImage: g};
  };
  const sharp = (d: number) => cov(d, h0, f0);
  const mid = (d: number) => cov(d, h1, f1) - cov(d, h0, f0);
  const far = (d: number) => 1 - cov(d, h1, f1);
  return (
    <AbsoluteFill style={{isolation: 'isolate'}}>
      <AbsoluteFill style={{filter: `blur(${blur}px)`, ...mask(far)}}>{render()}</AbsoluteFill>
      <AbsoluteFill style={{filter: `blur(${blur * 0.38}px)`, mixBlendMode: 'plus-lighter', ...mask(mid)}}>{render()}</AbsoluteFill>
      <AbsoluteFill style={{mixBlendMode: 'plus-lighter', ...mask(sharp)}}>{render()}</AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * The fastest move on screen between this frame and the last: how far (in frame pixels) and which way. A point that
 * lands outside the frame (with a tenth of it to spare) doesn't count: under a zoom, a corner far out of shot sweeps
 * fast while everything the viewer sees holds still, and a shutter sized from it would smear a frame that looks still.
 */
export const camMove = (cam: (f: number) => Cam, frame: number, pts: Array<[number, number]>, W: number, H: number, P = 1500) => {
  let v = 0;
  let dx = 0;
  let dy = 0;
  const c = cam(frame);
  const prev = cam(frame - 1);
  for (const [u, w] of pts) {
    const b = project(u, w, c, W, H, P);
    if (b.x < -0.1 * W || b.x > 1.1 * W || b.y < -0.1 * H || b.y > 1.1 * H) continue;
    const a = project(u, w, prev, W, H, P);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d > v) [v, dx, dy] = [d, b.x - a.x, b.y - a.y];
  }
  return {v, dx, dy};
};

/** How far (in frame pixels) the fastest of the subject's points on screen moves between this frame and the last. */
export const camSpeed = (cam: (f: number) => Cam, frame: number, pts: Array<[number, number]>, W: number, H: number, P = 1500) =>
  camMove(cam, frame, pts, W, H, P).v;

/**
 * Motion blur sized to the camera's move: the shutter opens wider the faster the frame moves, so frames at rest stay
 * sharp and whips smear along the move. It probes the aim point and four points near the frame's corners, plus any
 * `pts` the shot names (a fast object). Under `threshold` pixels a frame it draws the children once: the eye reads that
 * as smooth, and sampling it would double anything that steps. The samples are spread along the move by a blur as
 * long as the gap between them, so a fast pan smears instead of ghosting. `cut` is the shot's first frame: nothing
 * before it is sampled. The children must read the frame themselves (see Shutter), and so must `cam`.
 */
export const Exposed: React.FC<{
  cam: (f: number) => Cam;
  cut: number;
  pts?: Array<[number, number]>;
  threshold?: number;
  perspective?: number;
  children: React.ReactNode;
}> = ({cam, cut, pts = [], threshold = 18, perspective = 1500, children}) => {
  const frame = useCurrentFrame();
  const {width: W, height: H} = useVideoConfig();
  let m = {v: 0, dx: 0, dy: 0};
  if (frame - 1 >= cut) {
    const c = cam(frame);
    const rw = (0.38 * W) / c.s;
    const rh = (0.38 * H) / c.s;
    const probe: Array<[number, number]> = [[c.ax, c.ay], [c.ax - rw, c.ay - rh], [c.ax + rw, c.ay - rh], [c.ax - rw, c.ay + rh], [c.ax + rw, c.ay + rh], ...pts];
    m = camMove(cam, frame, probe, W, H, perspective);
  }
  const n = m.v > threshold ? Math.min(8, 3 + Math.round(m.v / 40)) : 1;
  const step = n > 1 ? 0.6 / (n - 1) : 0;
  return (
    <DirBlur x={Math.min(40, Math.abs(m.dx) * step * 0.55)} y={Math.min(40, Math.abs(m.dy) * step * 0.55)}>
      <Shutter samples={n} active={n > 1} from={cut}>
        {children}
      </Shutter>
    </DirBlur>
  );
};
