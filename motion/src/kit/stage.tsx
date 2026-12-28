import React from 'react';
import {AbsoluteFill, getInputProps, random, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONT} from './type';

// Grounds. One per film, two at most (a dark body and a light end card, say). A ground is a colour with, at most,
// one soft light from above: never a mesh gradient, never coloured blobs.
export const GROUND = {
  graphite: {bg: '#0C0E12', ink: '#EBEBEE', dim: '#9D9DA0', light: 0.065},
  black: {bg: '#08080A', ink: '#F2F2F4', dim: '#8E8E93', light: 0.05},
  cream: {bg: '#F4F2EC', ink: '#1C1B19', dim: '#8A8780', light: 0},
  white: {bg: '#FBFBFC', ink: '#111113', dim: '#86868B', light: 0},
};
export type GroundName = keyof typeof GROUND;

export const Stage: React.FC<{
  ground?: GroundName;
  /** override the ground colour */
  bg?: string;
  /** strength of the soft light from above, 0 to 0.1 */
  light?: number;
  /** film grain, 0 to 0.06; keeps dark gradients from banding in H.264 */
  grain?: number;
  children?: React.ReactNode;
}> = ({ground = 'graphite', bg, light, grain = 0.03, children}) => {
  const g = GROUND[ground];
  return (
    <AbsoluteFill style={{overflow: 'hidden', fontFamily: FONT.sans}}>
      <GroundFill bg={bg ?? g.bg} light={light ?? g.light} />
      {children}
      {grain > 0 ? <Grain amount={grain} /> : null}
      <StillsLabel />
    </AbsoluteFill>
  );
};

/**
 * A ground: its colour and, at most, one soft light from above. The Stage paints the film's; a Shot given `ground`
 * or `bg` paints its own over it (a light claim card between dark proofs).
 */
export const GroundFill: React.FC<{bg: string; light?: number}> = ({bg, light = 0}) => (
  <AbsoluteFill style={{background: bg}}>
    {light > 0 ? (
      <AbsoluteFill style={{background: `radial-gradient(ellipse 70% 55% at 50% -8%, rgba(255,255,255,${light}), rgba(255,255,255,0) 72%)`}} />
    ) : null}
  </AbsoluteFill>
);

/**
 * Frame, seconds and bar.beat in the corner, only when tools/stills.mjs renders with {__stills: {bpm}}. Never
 * appears in a real render.
 */
const StillsLabel: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  const st = (getInputProps() as {__stills?: {bpm?: number}}).__stills;
  if (!st) return null;
  let bb = '';
  if (st.bpm) {
    const n = (frame / fps) * (st.bpm / 60);
    const half = Math.round(n * 2) / 2;
    const exact = Math.abs(n - half) * (60 / st.bpm) * fps <= 1.01;
    const b = exact ? half : n;
    bb = ` · ${Math.floor(b / 4) + 1}.${exact ? `${Math.floor(b % 4) + 1}${half % 1 ? '+' : ''}` : (b % 4 + 1).toFixed(2)}`;
  }
  return (
    <div
      style={{
        position: 'absolute',
        left: height * 0.014,
        bottom: height * 0.014,
        padding: `${height * 0.006}px ${height * 0.011}px`,
        borderRadius: height * 0.008,
        background: 'rgba(0,0,0,0.72)',
        color: '#fff',
        fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
        fontSize: height * 0.028,
      }}
    >
      f{frame} · {(frame / fps).toFixed(2)}s{bb}
    </div>
  );
};

/** Animated film grain: a new noise seed every frame, very faint. */
export const Grain: React.FC<{amount?: number}> = ({amount = 0.03}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const seed = Math.floor(random(`grain-${frame}`) * 1000);
  return (
    <AbsoluteFill style={{pointerEvents: 'none', mixBlendMode: 'overlay', opacity: amount * 10}}>
      <svg width={width} height={height}>
        <filter id={`grain-${frame}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#grain-${frame})`} opacity={0.5} />
      </svg>
    </AbsoluteFill>
  );
};

/**
 * A floating piece of interface on the ground: hairline edge, layered soft shadow, the product's own corner radius.
 * Proof shots show a card like this, cropped to the part that matters, rather than a whole screen held small.
 */
export const Card: React.FC<{
  x: number;
  y: number;
  w: number;
  h?: number;
  radius?: number;
  dark?: boolean;
  bg?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({x, y, w, h, radius = 22, dark = true, bg, style, children}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      width: w,
      height: h,
      borderRadius: radius,
      background: bg ?? (dark ? '#17181C' : '#FFFFFF'),
      border: dark ? '1px solid rgba(255,255,255,0.09)' : '1px solid rgba(0,0,0,0.07)',
      boxShadow: dark
        ? '0 1px 0 rgba(255,255,255,0.04) inset, 0 30px 80px rgba(0,0,0,0.55), 0 8px 24px rgba(0,0,0,0.35)'
        : '0 30px 70px rgba(30,30,40,0.14), 0 6px 18px rgba(30,30,40,0.08)',
      overflow: 'hidden',
      ...style,
    }}
  >
    {children}
  </div>
);

/** A small pill naming what's on screen, bottom right: chrome at the table's 2.5% of the height, so it never carries a claim. */
export const Label: React.FC<{text: string; opacity?: number; dark?: boolean}> = ({text, opacity = 1, dark = true}) => {
  const {height, width} = useVideoConfig();
  return (
    <div
      style={{
        position: 'absolute',
        right: width * 0.035,
        bottom: height * 0.05,
        padding: `${height * 0.009}px ${height * 0.018}px`,
        borderRadius: 999,
        background: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
        border: dark ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.06)',
        color: dark ? '#B4B4B7' : '#5A5A5F',
        fontFamily: '-apple-system, BlinkMacSystemFont, Inter, sans-serif',
        fontSize: height * 0.025,
        fontWeight: 500,
        opacity,
      }}
    >
      {text}
    </div>
  );
};
