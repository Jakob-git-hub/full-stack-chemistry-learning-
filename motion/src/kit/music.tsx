import React from 'react';
import {Html5Audio, interpolate, staticFile, useVideoConfig} from 'remotion';

/**
 * The song. Play the cut that tools/beats.py writes with --cut (public/song-cut.wav: stereo, starting on the film's
 * first downbeat to the sample) with startSec 0. A startSec above 0 trims inside Remotion, which rounds to a whole
 * frame: up to 8 ms off the beat at 60 fps. Fades are in frames. A launch film starts on a hit (no fade in) and ends
 * with the ring-out: the last downbeat sounds under the end card, then the sound fades over about a second (the
 * default). `volume` defaults to -1 dB, so the peaks survive AAC and the re-encode on upload.
 */
export const Music: React.FC<{src: string; startSec?: number; volume?: number; fadeIn?: number; fadeOut?: number}> = ({
  src,
  startSec = 0,
  volume = 0.89,
  fadeIn = 0,
  fadeOut,
}) => {
  const {fps, durationInFrames} = useVideoConfig();
  const fadeOutFrames = fadeOut ?? Math.round(fps);
  return (
    <Html5Audio
      src={staticFile(src)}
      trimBefore={startSec > 0 ? Math.round(startSec * fps) : undefined}
      volume={(f) => {
        const a = fadeIn > 0 ? interpolate(f, [0, fadeIn], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
        const b =
          fadeOutFrames > 0
            ? interpolate(f, [durationInFrames - fadeOutFrames, durationInFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
            : 1;
        return volume * Math.min(a, b);
      }}
    />
  );
};
