import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {E, ramp} from './ease';
import {FONT} from './type';
import {uiType} from './mac';

// Frames for real interface: a Mac window and a phone. They only draw the chrome; what goes inside is the product's
// own screen, rebuilt in HTML at its real proportions (or a capture in an <Img>). Keep the chrome quiet: the story
// is what happens inside.

export const MacWindow: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  dark?: boolean;
  /** body colour */
  bg?: string;
  radius?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({x, y, w, h, title, dark = false, bg, radius = 20, style, children}) => {
  const bar = Math.round(h * 0.07);
  const dot = Math.round(bar * 0.3);
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        borderRadius: radius,
        overflow: 'hidden',
        background: bg ?? (dark ? '#1E1F23' : '#FFFFFF'),
        border: dark ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(0,0,0,0.12)',
        boxShadow: '0 40px 100px rgba(0,0,0,0.5), 0 10px 30px rgba(0,0,0,0.3)',
        ...style,
      }}
    >
      <div style={{height: bar, display: 'flex', alignItems: 'center', gap: dot * 0.65, paddingLeft: bar * 0.45, position: 'relative'}}>
        {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
          <span key={c} style={{width: dot, height: dot, borderRadius: 99, background: c, opacity: 0.95}} />
        ))}
        {title ? (
          <span
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              textAlign: 'center',
              fontFamily: FONT.sans,
              fontWeight: 600,
              ...uiType(bar * 0.34),
              color: dark ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.7)',
            }}
          >
            {title}
          </span>
        ) : null}
      </div>
      <div style={{position: 'absolute', top: bar, left: 0, right: 0, bottom: 0}}>{children}</div>
    </div>
  );
};

export const Phone: React.FC<{
  x: number;
  y: number;
  /** outer width; the height follows the phone's proportions */
  w: number;
  screen?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({x, y, w, screen = '#F5F5F7', style, children}) => {
  const h = w * 2.08;
  const bezel = w * 0.032;
  const r = w * 0.17;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        borderRadius: r,
        background: '#0A0A0B',
        boxShadow: '0 0 0 1.5px #3A3A3F inset, 0 40px 100px rgba(0,0,0,0.55), 0 10px 30px rgba(0,0,0,0.35)',
        ...style,
      }}
    >
      <div style={{position: 'absolute', inset: bezel, borderRadius: r - bezel, background: screen, overflow: 'hidden'}}>
        {children}
        <div
          style={{
            position: 'absolute',
            top: w * 0.03,
            left: '50%',
            width: w * 0.3,
            height: w * 0.085,
            marginLeft: -w * 0.15,
            borderRadius: 99,
            background: '#000',
          }}
        />
      </div>
    </div>
  );
};

/** A touch on glass: a soft disc that presses in and a ring that spreads and fades. Phones and tablets only. */
export const Tap: React.FC<{x: number; y: number; at: number; size?: number; color?: string}> = ({
  x,
  y,
  at,
  size = 64,
  color = 'rgba(0,0,0,0.2)',
}) => {
  const frame = useCurrentFrame();
  if (frame < at - 6 || frame > at + 26) return null;
  const press = frame < at ? ramp(frame, at - 6, 6, E.out) : 1 - ramp(frame, at + 4, 12, E.out);
  const ring = ramp(frame, at, 22, E.out);
  const box = {position: 'absolute' as const, left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: 999};
  return (
    <>
      <div style={{...box, background: color, opacity: press, transform: `scale(${0.75 + 0.25 * press})`}} />
      <div style={{...box, border: `2px solid ${color}`, opacity: (1 - ring) * 0.9, transform: `scale(${1 + ring})`}} />
    </>
  );
};

/**
 * Keycaps for a shortcut (["⌘", "V"]): they rise in a beat early, press down on `at` (put the result of the
 * shortcut on the same frame), and leave. Shows a shortcut without a caption explaining it. Draw them outside the
 * Camera, in frame pixels, and keep them in one place all film (bottom centre, under the interface), never over the
 * lines they act on: frame every proof that shows keys with its bottom 15% clear of interface.
 */
export const Keys: React.FC<{
  keys: string[];
  at: number;
  /** the centre of the row of caps */
  x: number;
  /** the top edge of the caps */
  y: number;
  /** cap height in px; defaults to 8% of the frame's height, which keeps the label over the 3.5% floor */
  size?: number;
  dark?: boolean;
  lead?: number;
  /** frames the caps stay after the press; end them before the camera's next move (about half a beat) */
  hold?: number;
}> = ({keys, at, x, y, size: sizeIn, dark = true, lead = 18, hold = 18}) => {
  const frame = useCurrentFrame();
  const {height} = useVideoConfig();
  const size = sizeIn ?? Math.round(0.08 * height);
  if (frame < at - lead || frame > at + hold + 12) return null;
  const inP = ramp(frame, at - lead, 12, E.out);
  const outP = ramp(frame, at + hold, 12, E.in);
  const press = frame < at - 3 ? 0 : frame < at + 6 ? ramp(frame, at - 3, 3, E.out) : 1 - ramp(frame, at + 6, 8, E.out);
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: `translate(-50%, ${(1 - inP) * 14 + outP * 10}px)`,
        opacity: inP * (1 - outP),
        display: 'flex',
        gap: size * 0.16,
      }}
    >
      {keys.map((k, i) => (
        <div
          key={i}
          style={{
            minWidth: size,
            height: size,
            padding: `0 ${size * 0.22}px`,
            borderRadius: size * 0.2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: FONT.sans,
            fontWeight: 500,
            fontSize: size * 0.46,
            color: dark ? '#EDEDF0' : '#1C1C1E',
            background: dark ? '#2A2B30' : '#FFFFFF',
            border: dark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(0,0,0,0.1)',
            boxShadow: `0 ${4 - 3 * press}px 0 ${dark ? '#151518' : '#C9C9CE'}, 0 ${10 - 6 * press}px 24px rgba(0,0,0,0.35)`,
            transform: `translateY(${press * 3}px)`,
          }}
        >
          {k}
        </div>
      ))}
    </div>
  );
};
