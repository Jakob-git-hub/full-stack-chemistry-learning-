import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {GROUND, GroundFill, GroundName} from './stage';

const ShotContext = React.createContext<{from: number; to: number} | null>(null);

/**
 * A shot: renders its children only from frame `from` until `to`. Frames inside stay the film's own (no
 * re-zeroing, unlike <Sequence>), so every beat in the film is written against one grid. Use <Sequence> only
 * around a video clip that must start at its own 0.
 *
 * `ground` (a GROUND name) or `bg` (any colour: the accent for the full-bleed moment) paints the shot's own ground
 * over the Stage's, so two grounds can take turns on the cuts: light claim cards between dark proofs. Text on it
 * takes that ground's ink (`GROUND.cream.ink`).
 */
export const Shot: React.FC<{from: number; to: number; ground?: GroundName; bg?: string; children: React.ReactNode}> = ({
  from,
  to,
  ground,
  bg,
  children,
}) => {
  const frame = useCurrentFrame();
  if (frame < from || frame >= to) return null;
  const g = ground ? GROUND[ground] : null;
  return (
    <ShotContext.Provider value={{from, to}}>
      <AbsoluteFill>
        {g || bg ? <GroundFill bg={bg ?? g!.bg} light={g ? g.light : 0} /> : null}
        {children}
      </AbsoluteFill>
    </ShotContext.Provider>
  );
};

/** The current shot's first frame and the frame after its last, or null outside a Shot. */
export const useShot = () => React.useContext(ShotContext);

/**
 * A slow push-in across the whole shot: a held frame that keeps moving reads as filmed, a frozen one as a slide.
 * `amount` is the zoom gained by the shot's last frame (0.04 = 4%). Wrap claim screens and held cards in it.
 */
export const Push: React.FC<{amount?: number; originY?: number; children: React.ReactNode}> = ({amount = 0.04, originY = 0.47, children}) => {
  const frame = useCurrentFrame();
  const shot = useShot();
  const t = shot ? Math.min(1, Math.max(0, (frame - shot.from) / Math.max(1, shot.to - shot.from))) : 0;
  return (
    <AbsoluteFill style={{transform: `scale(${1 + amount * t})`, transformOrigin: `50% ${originY * 100}%`}}>{children}</AbsoluteFill>
  );
};
