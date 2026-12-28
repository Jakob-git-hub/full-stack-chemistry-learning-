import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {E, landStart, ramp, settle} from './ease';

/**
 * Horizontal motion blur that only an SVG filter can do (CSS blur is round). Wrap anything that moves fast sideways.
 */
export const MotionBlur: React.FC<{x: number; y?: number; id: string; children: React.ReactNode}> = ({x, y = 0, id, children}) => {
  if (x < 0.2 && y < 0.2) return <>{children}</>;
  return (
    <>
      <svg width={0} height={0} style={{position: 'absolute'}}>
        {/* sRGB, or Chrome blurs in linearRGB at 8 bits and a dark ground shifts colour while the camera moves */}
        <filter id={id} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={`${x} ${y}`} />
        </filter>
      </svg>
      <AbsoluteFill style={{filter: `url(#${id})`}}>{children}</AbsoluteFill>
    </>
  );
};

/**
 * A whip pan from one scene to the next, centred on the cut frame `at` (put it on a downbeat). The outgoing scene
 * accelerates away, the incoming one arrives braking, both blurred along the move. Use it for a change of place;
 * a plain change of subject is a hard cut.
 */
export const Whip: React.FC<{
  at: number;
  /** total frames, half before the cut and half after */
  dur?: number;
  dir?: 1 | -1;
  flash?: number;
  from: React.ReactNode;
  to: React.ReactNode;
}> = ({at, dur = 12, dir = 1, flash = 0, from, to}) => {
  const frame = useCurrentFrame();
  const {width} = useVideoConfig();
  const half = Math.round(dur / 2);
  if (frame < at) {
    const p = ramp(frame, at - half, half, E.in);
    return (
      <AbsoluteFill style={{transform: `translateX(${-dir * p * width * 0.55}px)`}}>
        <MotionBlur x={p * 60} id={`whip-out-${at}`}>{from}</MotionBlur>
      </AbsoluteFill>
    );
  }
  const p = ramp(frame, at, half + 2, E.out);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{transform: `translateX(${dir * (1 - p) * width * 0.55}px)`}}>
        <MotionBlur x={(1 - p) * 60} id={`whip-in-${at}`}>{to}</MotionBlur>
      </AbsoluteFill>
      {flash > 0 ? <AbsoluteFill style={{background: '#fff', opacity: flash * (1 - ramp(frame, at, 8, E.out))}} /> : null}
    </AbsoluteFill>
  );
};

/**
 * Enter huge and settle into place: the object arrives filling the frame and shrinks onto its resting spot, which
 * is how a mark or an icon can carry the eye from one shot into the next. The shrink runs in log space (each halving
 * takes the same time) and stops on its size without dipping under it: a big object that overshoots looks elastic.
 * `fade` is the frames it takes to appear: 0 lands it opaque, which an opaque card over a busy frame needs (a fade
 * would double-expose the two).
 */
export const useLand = (at: number, from = 5, durSec = 0.6, fade = 4) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = ramp(frame, at, Math.round(durSec * fps), E.outSoft);
  const opacity = fade > 0 ? ramp(frame, at, fade, E.out) : frame >= at ? 1 : 0;
  return {scale: Math.exp(Math.log(from) * (1 - p)), opacity, p};
};

/** A pop for small marks (a tick, a dot, a badge): 0 → slightly over 1 → 1. Never for text. */
export const usePop = (at: number, durSec = 0.45) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = settle(frame, at, fps, durSec);
  return {scale: p, opacity: Math.min(1, p * 2)};
};

/**
 * Draws an SVG path on, from 0 to its full length, starting at `at` over `dur` frames. A stroke that should land on
 * the music takes `landAt` instead: it starts early enough (landStart) to read as drawn on that beat.
 */
export const Draw: React.FC<{
  d: string;
  at?: number;
  /** the beat the stroke reads as drawn on (95% of its length), in place of `at` */
  landAt?: number;
  dur?: number;
  stroke?: string;
  width?: number;
  fill?: string;
  ease?: (t: number) => number;
}> = ({d, at, landAt, dur = 24, stroke = 'currentColor', width = 1.5, fill = 'none', ease = E.inOut}) => {
  const frame = useCurrentFrame();
  const start = landAt !== undefined ? landStart(landAt, dur, ease) : at ?? 0;
  const p = ramp(frame, start, dur, ease);
  if (p <= 0) return null;
  return <path d={d} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} stroke={stroke} strokeWidth={width} fill={fill} strokeLinecap="round" strokeLinejoin="round" />;
};

/** A tick that draws itself, for a check landing on a beat. */
export const Tick: React.FC<{at: number; size: number; color: string; width?: number}> = ({at, size, color, width = 2}) => {
  const pop = usePop(at, 0.4);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{transform: `scale(${pop.scale})`, opacity: pop.opacity, overflow: 'visible'}}>
      <Draw d="M5 12.5l4.2 4.2L19 7" at={at} dur={12} stroke={color} width={width} ease={E.out} />
    </svg>
  );
};

/** The three-dot "working" indicator, each dot breathing in turn. */
export const Working: React.FC<{color: string; size: number; from: number}> = ({color, size, from}) => {
  const frame = useCurrentFrame();
  return (
    <span style={{display: 'inline-flex', gap: size * 0.55, alignItems: 'center'}}>
      {[0, 1, 2].map((i) => {
        const ph = ((frame - from) / 10 - i * 0.7) % 3;
        const a = 0.3 + 0.7 * Math.max(0, Math.sin(Math.max(0, Math.min(Math.PI, ph))));
        return <span key={i} style={{width: size, height: size, borderRadius: 99, background: color, opacity: a}} />;
      })}
    </span>
  );
};
