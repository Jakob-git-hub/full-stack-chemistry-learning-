// Beat-locked time. A launch film is cut to its music, so every start, landing and cut is written as a beat or a
// bar, never as a raw frame. The grid comes from tools/beats.py (film time 0 sits on a downbeat).

export type Grid = {
  bpm: number;
  fps: number;
  /** seconds per beat */
  beatSec: number;
  /** frame of beat n, counted from 0 at film start; fractions are allowed (n = 2.5 is the "and" after beat 3) */
  b: (n: number) => number;
  /** frame of bar `bar` (1-based), beat `beat` (1-4) */
  bar: (bar: number, beat?: number) => number;
  /** frame of a time in seconds */
  s: (sec: number) => number;
  /** length of n beats, in frames */
  len: (beats: number) => number;
};

export const makeGrid = (bpm: number, fps: number): Grid => {
  const beatSec = 60 / bpm;
  return {
    bpm,
    fps,
    beatSec,
    b: (n) => Math.round(n * beatSec * fps),
    bar: (bar, beat = 1) => Math.round(((bar - 1) * 4 + (beat - 1)) * beatSec * fps),
    s: (sec) => Math.round(sec * fps),
    len: (beats) => Math.round(beats * beatSec * fps),
  };
};
