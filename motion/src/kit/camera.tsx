import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {MotionBlur} from './cuts';
import {E, mix, ramp} from './ease';

/**
 * A camera key: at frame `f` the camera looks at scene point (x, y) with zoom `s`, tilted `rx`/`ry` degrees.
 * The scene is laid out in frame pixels, so (width/2, height/2) with s = 1 is the plain, unmoved view.
 * Each segment eases into its key with that key's `ease` (E.camera by default): put the key's frame on a beat,
 * and the move lands on the beat. A move that answers a click or a key press is a small reframe: `ease:
 * E.outSoft` from the input's frame to a key on the next eighth, since E.camera's slow start reads as lag there. An
 * ease-out looks landed long before its key, so a longer travel after a click is choreography: E.camera or E.inOut,
 * keyed on the beat it lands.
 */
export type CamKey = {f: number; x?: number; y?: number; s?: number; rx?: number; ry?: number; rz?: number; ease?: (t: number) => number};

/** The scene's extent in scene pixels; the camera never looks past it at any zoom (ignoring tilt). */
export type Bounds = {x0?: number; y0?: number; x1: number; y1: number};

const clampView = <T extends {x: number; y: number; s: number}>(c: T, W: number, H: number, b?: Bounds): T => {
  if (!b) return c;
  const hw = W / (2 * c.s);
  const hh = H / (2 * c.s);
  const x0 = b.x0 ?? 0;
  const y0 = b.y0 ?? 0;
  const x = b.x1 - x0 <= 2 * hw ? (x0 + b.x1) / 2 : Math.min(b.x1 - hw, Math.max(x0 + hw, c.x));
  const y = b.y1 - y0 <= 2 * hh ? (y0 + b.y1) / 2 : Math.min(b.y1 - hh, Math.max(y0 + hh, c.y));
  return {...c, x, y};
};

const lerpKeys = (keys: CamKey[], frame: number, W: number, H: number, bounds?: Bounds) => clampView(lerpRaw(keys, frame, W, H), W, H, bounds);

const lerpRaw = (keys: CamKey[], frame: number, W: number, H: number) => {
  const full = keys.map((k) => ({x: W / 2, y: H / 2, s: 1, rx: 0, ry: 0, rz: 0, ...k}));
  if (frame <= full[0].f) return full[0];
  for (let i = 1; i < full.length; i++) {
    const a = full[i - 1];
    const b = full[i];
    if (frame <= b.f) {
      const t = ramp(frame, a.f, b.f - a.f, b.ease ?? E.camera);
      // zoom interpolates in log space so a 1x → 4x push feels even all the way in
      return {
        f: frame,
        x: mix(a.x, b.x, t),
        y: mix(a.y, b.y, t),
        s: Math.exp(mix(Math.log(a.s), Math.log(b.s), t)),
        rx: mix(a.rx, b.rx, t),
        ry: mix(a.ry, b.ry, t),
        rz: mix(a.rz, b.rz, t),
      };
    }
  }
  return full[full.length - 1];
};

export const useCamera = (keys: CamKey[], bounds?: Bounds) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  return lerpKeys(keys, frame, width, height, bounds);
};

export const Camera: React.FC<{
  keys: CamKey[];
  perspective?: number;
  /** motion blur as a share of each frame's travel (a 180° shutter is 0.5); 0 turns it off */
  shutter?: number;
  /** the scene's extent: keys that would show past it are pulled back inside */
  bounds?: Bounds;
  children: React.ReactNode;
}> = ({keys, perspective = 1800, shutter = 0.5, bounds, children}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const id = React.useId().replace(/:/g, '');
  const c = lerpKeys(keys, frame, width, height, bounds);
  const p = lerpKeys(keys, frame - 1, width, height, bounds);
  // how far the scene slid across the screen since the last frame, in screen pixels
  // a shutter open for `shutter` of the frame streaks the travel that long; a Gaussian of that streak's width is
  // its length / sqrt(12), not half of it, or the blur reads as smear
  const bx = Math.abs((c.x - p.x) * c.s) * shutter * 0.29;
  const by = Math.abs((c.y - p.y) * c.s) * shutter * 0.29;
  return (
    <MotionBlur x={bx} y={by} id={`cam-${id}`}>
      <AbsoluteFill style={{perspective, perspectiveOrigin: '50% 50%', overflow: 'hidden'}}>
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width,
            height,
            transformOrigin: '0 0',
            transform: `translate(${width / 2}px, ${height / 2}px) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale(${c.s}) translate(${-c.x}px, ${-c.y}px)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {children}
        </div>
      </AbsoluteFill>
    </MotionBlur>
  );
};

/** A key for the cursor: where it is at frame f (scene pixels, under the camera). */
export type CursorKey = {f: number; x: number; y: number};

/**
 * The macOS arrow, the protagonist of every interface shot. It travels on a slight arc (a hand never moves in a
 * straight line), eases between stops, and dips on each click. Put it inside the Camera so it scales with the zoom.
 */
export const Cursor: React.FC<{
  path: CursorKey[];
  clicks?: number[];
  /** arrow height in scene pixels */
  size?: number;
  /** arc bend, as a share of each hop's length */
  arc?: number;
  /** frames when the cursor is visible: [from, to] */
  show?: [number, number];
  hand?: boolean;
}> = ({path, clicks = [], size = 34, arc = 0.12, show, hand = false}) => {
  const frame = useCurrentFrame();
  if (show && (frame < show[0] || frame > show[1])) return null;
  let x = path[0].x;
  let y = path[0].y;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (frame >= a.f) {
      const t = ramp(frame, a.f, b.f - a.f, E.inOut);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const bend = Math.sin(Math.PI * t) * arc;
      x = a.x + dx * t - dy * bend;
      y = a.y + dy * t + dx * bend;
    }
  }
  let press = 0;
  for (const c of clicks) {
    if (frame >= c - 2 && frame < c + 12) press = Math.max(press, frame < c + 3 ? ramp(frame, c - 2, 5, E.out) : 1 - ramp(frame, c + 3, 9, E.out));
  }
  const sc = 1 - 0.16 * press;
  const fadeIn = show ? ramp(frame, show[0], 6, E.out) : 1;
  return (
    <div style={{position: 'absolute', left: x, top: y, transform: `scale(${sc})`, transformOrigin: '0 0', opacity: fadeIn, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))'}}>
      {hand ? (
        <svg width={size * 0.95} height={size} viewBox="0 0 19 20" style={{transform: 'translate(-30%, -5%)'}}>
          <path d="M6.5 1.6c.9 0 1.6.7 1.6 1.6v6.2l.3-.1c.7-.2 1.5.1 1.8.8.6-.3 1.4-.1 1.8.5.6-.3 1.5 0 1.8.6.2.4.6 1.5.6 3.4 0 2.6-1 4.3-1.9 5.2H6.9c-.4-.6-2.8-3.9-3.6-5.1-.5-.7-.4-1.5.2-1.9.6-.5 1.4-.3 1.9.3l.5.7V3.2c0-.9.7-1.6 1.6-1.6z" fill="#fff" stroke="#000" strokeWidth="1.1" />
        </svg>
      ) : (
        <svg width={size * 0.7} height={size} viewBox="0 0 14 20">
          <path d="M1 1v15.2l3.6-3.4 2.2 5.3 2.6-1.1-2.2-5.2h5.1z" fill="#000" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
};
