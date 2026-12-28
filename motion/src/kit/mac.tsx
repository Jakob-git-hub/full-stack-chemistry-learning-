import React from 'react';
import {useCurrentFrame} from 'remotion';
import {E, ramp} from './ease';
import {FONT} from './type';

// System interface for Mac apps that live outside a window: the display's corner, the menu bar, a popover and a
// notification. Lay them out in scene pixels at about 2x a real Mac's points (a 24 pt menu bar is 48 here), so a
// macro crop under the Camera stays sharp. A crop of the menu bar against the frame's top edge leaves the frame
// empty; draw the display's corner instead, so the bar sits on the upper third with the bezel and rim above it.

/**
 * Interface type at `px` scene pixels, set with the optical size of its points (px / 2 at 2x), as macOS and iOS set
 * it. Without it Chrome picks SF Pro's display cut for anything over 20 px, and a rebuilt 11 or 13 pt label comes out
 * tighter and darker than the real one. Use it for every word of a rebuilt interface; never for claims.
 */
export const uiType = (px: number, scale = 2): React.CSSProperties => ({fontSize: px, fontVariationSettings: `'opsz' ${px / scale}`});

export const MAC = {
  menubar: 'rgba(30,31,36,0.92)',
  panel: 'rgba(38,39,45,0.97)',
  edge: 'rgba(255,255,255,0.09)',
  ink: '#F2F2F5',
  dim: 'rgba(235,235,245,0.6)',
  shadow: '0 40px 90px rgba(0,0,0,0.55), 0 10px 28px rgba(0,0,0,0.35)',
  banner: 'rgba(43,44,50,0.98)',
  bannerPressed: '#34353C',
  pressed: 'rgba(255,255,255,0.2)',
};

/** The same parts in light mode (`theme="light"`). A light accent (yellow, a pale green) on it is a fill with dark ink on it,
 * never text: as text on white it is unreadable. */
export const MAC_LIGHT: typeof MAC = {
  menubar: 'rgba(246,246,248,0.88)',
  panel: 'rgba(248,248,250,0.97)',
  edge: 'rgba(0,0,0,0.12)',
  ink: '#1D1D1F',
  dim: 'rgba(60,60,67,0.62)',
  shadow: '0 40px 90px rgba(0,0,0,0.22), 0 10px 28px rgba(0,0,0,0.12)',
  banner: 'rgba(246,246,248,0.98)',
  bannerPressed: '#E2E2E7',
  pressed: 'rgba(0,0,0,0.12)',
};
export type MacTheme = 'dark' | 'light';
const palette = (theme: MacTheme = 'dark') => (theme === 'light' ? MAC_LIGHT : MAC);

/**
 * The Camera `bounds` of a display corner's set, so a move never shows the stage past the rim: `screen` stops at the
 * screen's edge (a crop inside it), `display` at the rim (a shot that shows the bezel).
 */
export const displayBounds = (w: number, h: number, {corner = 'right', bezel = 28, rim = 4}: {corner?: 'right' | 'left'; bezel?: number; rim?: number} = {}) => ({
  screen: {x0: 0, y0: 0, x1: w, y1: h},
  display: corner === 'right' ? {x0: -800, y0: -bezel - rim, x1: w + bezel + rim, y1: h} : {x0: -bezel - rim, y0: -bezel - rim, x1: w + 800, y1: h},
});

/**
 * One corner of a Mac's display: an aluminium rim, the black bezel, then the screen, clipped to its rounded corner.
 * The screen is `w` x `h` scene pixels from (0, 0); the bezel and rim sit outside it.
 */
export const DisplayCorner: React.FC<{
  w: number;
  h: number;
  corner?: 'right' | 'left';
  bezel?: number;
  radius?: number;
  screen?: string;
  children?: React.ReactNode;
}> = ({w, h, corner = 'right', bezel = 28, radius = 46, screen = '#15171C', children}) => {
  const right = corner === 'right';
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: right ? -800 : -bezel,
          top: -bezel,
          width: w + 800 + bezel,
          height: h + bezel,
          [right ? 'borderTopRightRadius' : 'borderTopLeftRadius']: radius + bezel,
          background: '#040405',
          boxShadow: '0 0 0 2.5px #2C2D33, 0 -1px 0 3.5px rgba(255,255,255,0.05), 0 40px 120px rgba(0,0,0,0.6)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: w,
          height: h,
          [right ? 'borderTopRightRadius' : 'borderTopLeftRadius']: radius,
          background: screen,
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    </>
  );
};

/** Battery, Wi-Fi and Control Centre, drawn plain (no one's logo). */
export const StatusGlyphs: React.FC<{color?: string; gap?: number}> = ({color = MAC.ink, gap = 26}) => (
  <div style={{display: 'flex', alignItems: 'center', gap}}>
    <svg width={50} height={24} viewBox="0 0 50 24" fill="none">
      <rect x={1.5} y={2.5} width={40} height={19} rx={6} stroke={color} strokeOpacity={0.85} strokeWidth={2} />
      <rect x={5} y={6} width={27} height={12} rx={3} fill={color} />
      <path d="M45 9v6" stroke={color} strokeOpacity={0.85} strokeWidth={2.4} strokeLinecap="round" />
    </svg>
    <svg width={34} height={26} viewBox="0 0 34 26" fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round">
      <path d="M3 9.5a20 20 0 0 1 28 0" />
      <path d="M8.5 15a12.5 12.5 0 0 1 17 0" />
      <circle cx={17} cy={21} r={2.4} fill={color} stroke="none" />
    </svg>
    <svg width={34} height={26} viewBox="0 0 34 26" fill="none" stroke={color} strokeWidth={2.4}>
      <rect x={3} y={3} width={28} height={9} rx={4.5} />
      <rect x={3} y={15} width={28} height={9} rx={4.5} />
      <circle cx={10} cy={7.5} r={2.4} fill={color} />
      <circle cx={24} cy={19.5} r={2.4} fill={color} />
    </svg>
  </div>
);

/**
 * A desktop picture for a Mac scene: light pooling softly over a dark field, the way the system's own pictures read
 * dimmed under windows. It's the Mac's, not the film's, so it is the one place a soft gradient belongs; keep it
 * darker than anything the viewer should look at, and put a window of real work over it. Without one, a menu bar app
 * floats over an empty grey screen that reads as a mockup.
 */
export const Wallpaper: React.FC<{w: number; h: number; hues?: [string, string]; base?: string; theme?: MacTheme}> = ({
  w,
  h,
  theme = 'dark',
  hues = theme === 'light' ? ['#B9C9E4', '#D9C9E2'] : ['#243049', '#3A2E4A'],
  base = theme === 'light' ? '#E9ECF2' : '#0D0F14',
}) => (
  <div
    style={{
      position: 'absolute',
      left: 0,
      top: 0,
      width: w,
      height: h,
      background: `radial-gradient(70% 80% at 20% 90%, ${hues[0]} 0%, transparent 70%), radial-gradient(60% 70% at 85% 15%, ${hues[1]} 0%, transparent 72%), ${base}`,
    }}
  />
);

/**
 * The menu bar across the top of the screen: the frontmost app's menus on the left, the product's item, the status
 * glyphs and the clock on the right. `item` is the product's own menu bar item (its glyph and any text); `pressedAt`
 * highlights it from that frame for `pressFor` frames, the way a click looks.
 */
export const MenuBar: React.FC<{
  w: number;
  h?: number;
  clock: string;
  item: React.ReactNode;
  /** the item's centre, in scene pixels from the left, to pin it. Omit it and the item sits just left of the status
   * items, where macOS puts it, laid out leftwards from the clock so a long clock can't run into it */
  itemX?: number;
  itemW?: number;
  pressedAt?: number;
  pressFor?: number;
  /** extra items left of the product's, as [centre x, node] */
  others?: [number, React.ReactNode][];
  /** the frontmost app's menus, its name first (set bold), e.g. ['Xcode', 'File', 'Edit', 'View']: a Mac in use */
  menus?: string[];
  theme?: MacTheme;
  /** the items straight on the film's ground: no bar, no edge, no wallpaper behind, so a proof stays in the claims'
   * world. Set `theme` to the ground's value (dark items on a light ground) */
  bare?: boolean;
}> = ({w, h = 48, clock, item, itemX, itemW = 168, pressedAt, pressFor = 10, others = [], menus = [], theme, bare}) => {
  const frame = useCurrentFrame();
  const P = palette(theme);
  const pressed = pressedAt !== undefined && frame >= pressedAt && frame < pressedAt + pressFor;
  const at = (x: number, child: React.ReactNode, key: React.Key) => (
    <div key={key} style={{position: 'absolute', left: x, top: 0, height: h, display: 'flex', alignItems: 'center', transform: 'translateX(-50%)'}}>
      {child}
    </div>
  );
  const fs = Math.round(h * 0.56);
  return (
    <div style={{position: 'absolute', left: 0, top: 0, width: w, height: h, background: bare ? 'transparent' : P.menubar, borderBottom: bare ? 'none' : `1px solid ${P.edge}`, fontFamily: FONT.sans, ...uiType(fs), fontWeight: 400, color: P.ink, fontVariantNumeric: 'tabular-nums'}}>
      {pressed && itemX !== undefined ? <div style={{position: 'absolute', left: itemX - itemW / 2, top: h * 0.1, width: itemW, height: h * 0.8, borderRadius: h * 0.19, background: P.pressed}} /> : null}
      {menus.length ? (
        <div style={{position: 'absolute', left: h * 0.75, top: 0, height: h, display: 'flex', alignItems: 'center', gap: h * 0.8}}>
          {menus.map((m, i) => (
            <span key={i} style={{fontWeight: i === 0 ? 700 : 400}}>
              {m}
            </span>
          ))}
        </div>
      ) : null}
      {others.map(([x, node], i) => at(x, node, i))}
      {itemX !== undefined ? at(itemX, item, 'item') : null}
      {/* macOS spaces the status items about 40 px apart at 2x (34 between these padded glyphs) and draws the clock
          light, in SF's display cut, named first: the renderer's system font has no light weight */}
      <div style={{position: 'absolute', right: h * 0.5, top: 0, height: h, display: 'flex', alignItems: 'center', gap: h * 0.72, whiteSpace: 'pre'}}>
        {itemX === undefined ? (
          <div style={{position: 'relative', display: 'flex', alignItems: 'center', height: h}}>
            {pressed ? <div style={{position: 'absolute', left: -h * 0.3, right: -h * 0.3, top: h * 0.1, bottom: h * 0.1, borderRadius: h * 0.19, background: P.pressed}} /> : null}
            <div style={{position: 'relative', display: 'flex', alignItems: 'center'}}>{item}</div>
          </div>
        ) : null}
        <StatusGlyphs gap={h * 0.72} color={P.ink} />
        <span style={{fontFamily: `"SF Pro Display", ${FONT.sans}`, fontSize: Math.round(h * 0.54), fontVariationSettings: `'opsz' ${Math.round(h * 0.54)}`, fontWeight: 300}}>{clock}</span>
      </div>
    </div>
  );
};

/**
 * A popover hanging from the menu bar. It opens on `at` (two frames after the click reads well), dropping a few
 * pixels and fading in over 14 frames; lay its contents out inside in scene pixels.
 */
export const Popover: React.FC<{
  at: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** frame it closes; omit to stay open */
  closeAt?: number;
  radius?: number;
  bg?: string;
  theme?: MacTheme;
  children?: React.ReactNode;
}> = ({at, x, y, w, h, closeAt, radius = 26, bg, theme, children}) => {
  const frame = useCurrentFrame();
  const P = palette(theme);
  if (frame < at) return null;
  const open = ramp(frame, at, 14, E.out);
  const close = closeAt === undefined ? 0 : ramp(frame, closeAt, 10, E.in);
  if (close >= 1) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        borderRadius: radius,
        background: bg ?? P.panel,
        border: `1px solid ${P.edge}`,
        boxShadow: P.shadow,
        opacity: open * (1 - close),
        transform: `translateY(${(1 - open) * -16}px) scale(${0.985 + 0.015 * open})`,
        transformOrigin: '50% 0',
        fontFamily: FONT.sans,
        color: P.ink,
        overflow: 'hidden',
      }}
    >
      {children}
    </div>
  );
};

/**
 * A notification banner sliding in from the right edge of the screen, landing on `at`. `clickAt` darkens it the
 * way a click does, and it leaves on `outAt` (or two frames after the click). With `handoff` it is gone on the click
 * frame, for a window that grows from it.
 */
export const Notification: React.FC<{
  at: number;
  x: number;
  y: number;
  w?: number;
  icon: React.ReactNode;
  title: string;
  body: string;
  time?: string;
  clickAt?: number;
  outAt?: number;
  /** with `clickAt`: gone on the click frame, so a window grown from the banner (started as the pressed banner, its
   * words clearing in 6 frames) never has the banner showing over it */
  handoff?: boolean;
  theme?: MacTheme;
}> = ({at, x, y, w = 728, icon, title, body, time = 'now', clickAt, outAt, handoff, theme}) => {
  const frame = useCurrentFrame();
  const P = palette(theme);
  const inP = ramp(frame, at - 13, 16, E.out);
  const leave = outAt ?? (clickAt !== undefined ? clickAt + 2 : undefined);
  const outP = leave === undefined ? 0 : ramp(frame, leave, 12, E.in);
  if (frame < at - 13 || outP >= 1 || (handoff && clickAt !== undefined && frame >= clickAt)) return null;
  const pressed = clickAt !== undefined && frame >= clickAt - 1 && frame < clickAt + 8;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: 152,
        borderRadius: 30,
        background: pressed ? P.bannerPressed : P.banner,
        border: `1px solid ${P.edge}`,
        boxShadow: theme === 'light' ? '0 24px 60px rgba(0,0,0,0.2), 0 6px 18px rgba(0,0,0,0.1)' : '0 24px 60px rgba(0,0,0,0.5), 0 6px 18px rgba(0,0,0,0.3)',
        transform: `translateX(${(1 - inP) * (w + 52) + outP * 40}px)`,
        opacity: 1 - outP,
        fontFamily: FONT.sans,
        color: P.ink,
      }}
    >
      <div style={{position: 'absolute', left: 26, top: 40, width: 72, height: 72}}>{icon}</div>
      <div style={{position: 'absolute', left: 124, top: 30, right: 90, ...uiType(30), fontWeight: 600, whiteSpace: 'nowrap'}}>{title}</div>
      <div style={{position: 'absolute', left: 124, top: 76, right: 28, ...uiType(27), color: P.dim, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums'}}>{body}</div>
      <div style={{position: 'absolute', right: 28, top: 32, ...uiType(24), color: P.dim}}>{time}</div>
    </div>
  );
};
