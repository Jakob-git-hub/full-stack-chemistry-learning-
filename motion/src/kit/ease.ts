import {Easing, interpolate, spring} from 'remotion';

// One easing family for the whole film. Mixing curves from different families is what makes motion look assembled.
export const E = {
  /** arrivals: covers most of the distance at once, then glides in (text, cards, UI answering) */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** softer arrival for big, heavy things (a window, a device) */
  outSoft: Easing.bezier(0.22, 1, 0.36, 1),
  /** a move from one place to another: pulls away and brakes */
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  /** the camera: an unhurried start and a long landing, so it settles on the beat instead of stopping */
  camera: Easing.bezier(0.45, 0, 0.15, 1),
  /** an exit that leaves the frame: accelerates away */
  in: Easing.bezier(0.55, 0, 1, 0.45),
  /** a fall or a slam (a lid shutting): faster every frame until it lands on the hit; E.in's last frame is a jump */
  fall: (t: number) => Math.pow(Math.min(1, Math.max(0, t)), 2.2),
  linear: (t: number) => t,
};

/** 0 → 1 from `start` over `dur` frames, clamped, on `ease`. For frames only: its span is at least one frame, so a
 * stretch of a 0 → 1 progress goes through `part` */
export const ramp = (frame: number, start: number, dur: number, ease: (t: number) => number = E.out) =>
  interpolate(frame, [start, start + Math.max(1, dur)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: ease,
  });

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** A stretch of a 0 → 1 progress, eased: `part(p, 0.4, 0.8)` is 0 until `p` reaches 0.4 and 1 from 0.8 on. */
export const part = (p: number, from: number, to: number, ease: (t: number) => number = E.linear) =>
  ease(clamp01((p - from) / Math.max(1e-6, to - from)));

/**
 * A landing with a small overshoot (about 3%), for objects that arrive and settle: a card, a tick, a dot.
 * Never for text, which lands without wobble.
 */
export const settle = (frame: number, start: number, fps: number, durSec = 0.55) =>
  spring({
    frame: frame - start,
    fps,
    // damping ratio 0.75: about 3% past the mark, then back
    config: {damping: 18, stiffness: 160, mass: 0.9},
    durationInFrames: Math.round(durSec * fps),
  });

/** Critically damped: arrives with no overshoot at all. UI state changes and anything with text in it. */
export const glide = (frame: number, start: number, fps: number, durSec = 0.45) =>
  spring({
    frame: frame - start,
    fps,
    config: {damping: 200, stiffness: 120, mass: 1},
    durationInFrames: Math.round(durSec * fps),
  });

/**
 * The start frame that puts a `dur`-frame arrival's landing on `beat`. An ease-out reads as landed when it is about
 * `share` of the way there (95%): an 18-frame E.out is there 10 frames before its end, so a ramp that merely ends on
 * the beat looks early. For a count, pass the share at which its last digit stops changing: 1 - 0.5 / the final value (true when it
 * shows with Math.round; a floored figure lands later), and key it a frame early when that digit must read on the
 * beat: the start rounds to the nearest frame.
 */
export const landStart = (beat: number, dur: number, ease: (t: number) => number = E.out, share = 0.95) => {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (ease(m) < share) lo = m;
    else hi = m;
  }
  return Math.round(beat - hi * dur);
};

/** Mix two hex colours (#rrggbb) */
export const mixColor = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(mix(v, pb[i], clamp01(t))));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
};
