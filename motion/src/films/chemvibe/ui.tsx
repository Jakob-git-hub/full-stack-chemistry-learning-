// Nachbau der echten ChemVibe-Oberfläche (hell), Farben aus frontend/src/index.css.
import React from 'react';
import {useCurrentFrame} from 'remotion';
import {E, clamp01, mix, ramp} from '../../kit';

export const C = {
  bg: '#f4efe4', paper: '#fdfbf7', paper2: '#f5f3ee', white: '#ffffff', ink: '#111827', ink2: '#374151',
  muted: '#6b7280', soft: '#9ca3af', line: '#e7e4dc', indigo: '#4f46e5', indigoSoft: '#e0e7ff',
  amber: '#f59e0b', amberSoft: '#fef3c7', rose: '#f43f5e', roseSoft: '#fecaca', emerald: '#10b981', emeraldSoft: '#d1fae5',
};
export const UI = 'Inter, sans-serif';
export const SERIF = 'Gelasio, Georgia, serif';

// Platzhalterwerte: nicht aus echten Nutzerdaten
export const STAND_IN = {xp: 30, streakFrom: 6, streakTo: 7, level: 2};

const at = (x: number, y: number, w?: number, h?: number): React.CSSProperties => ({position: 'absolute', left: x, top: y, width: w, height: h});
const card: React.CSSProperties = {background: C.white, border: `2px solid ${C.line}`, borderRadius: 40, boxShadow: '0 40px 60px -20px rgba(60,40,10,.14), 0 10px 20px -8px rgba(60,40,10,.08)'};
export const Box: React.FC<{x: number; y: number; w: number; h: number; style?: React.CSSProperties; children?: React.ReactNode}> = ({x, y, w, h, style, children}) => (
  <div style={{...at(x, y, w, h), ...card, boxSizing: 'border-box', ...style}}>{children}</div>
);
export const T: React.FC<{x: number; y: number; s: number; w?: number; c?: string; b?: number; font?: string; center?: boolean; style?: React.CSSProperties; children: React.ReactNode}> = ({x, y, s, w, c = C.ink, b = 600, font = UI, center, style, children}) => (
  <div style={{...at(x, y, w), fontSize: s, lineHeight: 1.2, color: c, fontWeight: b, fontFamily: font, textAlign: center ? 'center' : 'left', whiteSpace: 'nowrap', ...style}}>{children}</div>
);

export const Atom: React.FC<{x: number; y: number; type: 'C' | 'H' | 'O'; ring?: number; del?: boolean; k?: number; scale?: number}> = ({x, y, type, ring = 0, del, k = 2, scale = 1}) => {
  const r = (type === 'C' ? 18 : type === 'O' ? 16 : 12) * k * 1.45;
  const fill = type === 'C' ? C.ink : type === 'O' ? C.rose : C.white;
  return (
    <div style={{...at(x - r, y - r, 2 * r, 2 * r), transform: `scale(${scale})`}}>
      {ring > 0 && <div style={{position: 'absolute', inset: -16, borderRadius: '50%', border: `${7}px solid ${C.amber}`, opacity: ring, boxShadow: `0 0 ${50 * ring}px ${16 * ring}px rgba(245,158,11,.45)`}} />}
      <div style={{position: 'absolute', inset: 0, borderRadius: '50%', background: fill, border: `5px solid ${C.ink2}`, boxSizing: 'border-box', boxShadow: '0 6px 14px rgba(0,0,0,.18)', color: type === 'H' ? C.ink2 : C.white, fontWeight: 700, fontSize: r * 0.8, fontFamily: UI, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{type}</div>
      {del && <div style={{...at(2 * r - 24, -4, 24, 24), borderRadius: 12, background: C.rose}} />}
    </div>
  );
};

export const Bond: React.FC<{a: [number, number]; b: [number, number]; p: number}> = ({a, b, p}) => (
  <svg style={{...at(0, 0), overflow: 'visible'}} width={1} height={1}>
    {p > 0 && <line x1={a[0]} y1={a[1]} x2={mix(a[0], b[0], p)} y2={mix(a[1], b[1], p)} stroke={C.muted} strokeWidth={14} strokeLinecap="round" />}
  </svg>
);

// ---- Molekül-Baukasten: Szene 1600 x 1600 ----
export const BUILD = {w: 1600, h: 1620, c: [800, 750] as [number, number]};
export const H_TARGETS: Array<[number, number]> = [[800, 550], [1000, 750], [800, 950], [600, 750]];
export const H_START: Array<[number, number]> = [[1000, 620], [1130, 740], [1130, 880], [1000, 960]];
export const PAL_Y = 1420;
export const CHECK = {x: 1160, y: 1450}; // Mitte des Knopfs "Überprüfen"

export const Builder: React.FC<{atoms: Array<{p: [number, number]; ring?: number; scale?: number} | null>; bonds?: number[]; cRing?: number; bondMode?: boolean; check?: 'idle' | 'press' | 'busy' | 'ok'; banner?: number; hideAtoms?: boolean}> = ({atoms, bonds = [], cRing = 0, bondMode, check = 'idle', banner = 0, hideAtoms}) => {
  const grid = `repeating-linear-gradient(0deg, transparent 0 78px, ${C.line} 78px 80px), repeating-linear-gradient(90deg, transparent 0 78px, ${C.line} 78px 80px)`;
  return (
    <div style={at(0, 0, BUILD.w, BUILD.h)}>
      <Box x={40} y={0} w={1520} h={1600} style={{background: C.paper2}} />
      <T x={104} y={48} s={34} c={C.amber} b={700} style={{letterSpacing: 3}}>MOLEKÜL-BAUKASTEN</T>
      <div style={{...at(540, 42), background: C.white, borderRadius: 40, padding: '6px 24px', fontSize: 28, fontFamily: UI, fontWeight: 600, border: `2px solid ${C.line}`}}>easy</div>
      <T x={104} y={118} s={44} b={650}>Baue Methan (CH₄) – ein Kohlenstoff mit vier Wasserstoffen.</T>
      <div style={{...at(100, 230, 1400, 1000), borderRadius: 30, border: `2px solid ${C.line}`, background: `${grid}, ${C.white}`, boxSizing: 'border-box'}} />
      {!hideAtoms && H_TARGETS.map((t, i) => <Bond key={i} a={BUILD.c} b={atoms[i]?.p ?? t} p={bonds[i] ?? 0} />)}
      {!hideAtoms && <Atom x={BUILD.c[0]} y={BUILD.c[1]} type="C" ring={cRing} />}
      {!hideAtoms && atoms.map((a, i) => a && <Atom key={i} x={a.p[0]} y={a.p[1]} type="H" ring={a.ring} scale={a.scale} del />)}
      <div style={{...at(100, 1258), display: 'flex', gap: 14, alignItems: 'center', background: bondMode ? C.amber : C.white, color: bondMode ? C.white : C.ink, border: `2px solid ${bondMode ? C.amber : C.line}`, borderRadius: 22, padding: '18px 34px', fontFamily: UI, fontWeight: 600, fontSize: 36}}>
        {bondMode ? '✓' : '⌁'} Atome verbinden
      </div>
      <T x={104} y={PAL_Y - 40} s={26} c={C.muted} style={{letterSpacing: 2}}>BAUSTEINE</T>
      {(['C', 'H'] as const).map((t, i) => (
        <div key={t} style={{...at(104 + i * 130, PAL_Y, 104, 104), borderRadius: 24, border: `3px solid ${C.line}`, background: C.white}}>
          <Atom x={49} y={49} type={t} k={1.2} />
        </div>
      ))}
      <div style={{...at(CHECK.x - 230, CHECK.y - 56, 460, 112), borderRadius: 30, background: check === 'ok' ? C.emerald : check === 'busy' ? C.soft : C.indigo, transform: `scale(${check === 'press' ? 0.93 : 1})`, color: C.white, fontFamily: UI, fontWeight: 700, fontSize: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18, boxShadow: '0 24px 40px -14px rgba(60,50,200,.45)'}}>
        {check === 'busy' ? 'Prüfe...' : (
          <>
            <svg width={46} height={46} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round"><circle cx={11} cy={11} r={7} /><path d="M20 20l-4-4" /></svg>
            Überprüfen
          </>
        )}
      </div>
      {banner > 0 && (
        <div style={{...at(700, 1246, 800, 104), borderRadius: 26, background: C.emeraldSoft, border: `3px solid ${C.emerald}`, color: '#047857', fontFamily: UI, fontWeight: 700, fontSize: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, transform: `scale(${mix(1.25, 1, banner)})`, opacity: clamp01(banner * 3)}}>
          ✓ Richtig! {STAND_IN.xp} XP verdient.
        </div>
      )}
    </div>
  );
};

// ---- Ergebnis ----
export const Flame: React.FC<{s: number; c?: string}> = ({s, c = C.amber}) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill={c}><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2.5 1.2-4 2.4-5.2.2 1.7 1 2.7 2.1 3.2C10 8 10.500 4.500 12 2z" /></svg>
);
export const Heart: React.FC<{s: number; c?: string}> = ({s, c = C.rose}) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill={c}><path d="M12 21C5 15.500 2 12 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 4-3 7.500-10 13z" /></svg>
);

export const RESULT = {w: 1800, h: 1100};
export const Result: React.FC<{xp: number; streak: number; streakPop: number; level: number}> = ({xp, streak, streakPop, level}) => (
  <div style={at(0, 0, RESULT.w, RESULT.h)}>
    <Box x={130} y={300} w={480} h={320} />
    <T x={184} y={346} s={32} c={C.amber} b={700} style={{letterSpacing: 2}}>XP VERDIENT</T>
    <T x={180} y={400} s={160} b={800} style={{fontVariantNumeric: 'tabular-nums'}}>{xp}<span style={{fontSize: 60, color: C.amber}}> XP</span></T>
    <Box x={660} y={300} w={480} h={320} />
    <T x={714} y={346} s={32} c={C.indigo} b={700} style={{letterSpacing: 2}}>STREAK</T>
    <div style={{...at(714, 420), display: 'flex', alignItems: 'center', gap: 18, transform: `scale(${1 + 0.18 * streakPop})`, transformOrigin: '0 50%'}}>
      <Flame s={130} />
      <span style={{fontFamily: UI, fontWeight: 800, fontSize: 160, color: C.amber}}>{streak}</span>
      <span style={{fontFamily: UI, fontWeight: 600, fontSize: 52, color: C.indigo}}>Tage</span>
    </div>
    <Box x={1190} y={300} w={480} h={320} />
    <T x={1244} y={346} s={32} c={C.rose} b={700} style={{letterSpacing: 2}}>LEBEN ÜBRIG</T>
    <div style={{...at(1244, 440), display: 'flex', gap: 24}}>{[0, 1, 2].map((i) => <Heart key={i} s={108} />)}</div>
    {level > 0 && (
      <Box x={330} y={690} w={1140} h={230} style={{background: C.indigoSoft, borderColor: C.indigo, transform: `scale(${mix(1.2, 1, level)})`, opacity: clamp01(level * 3)}}>
        <T x={60} y={36} s={74} b={700} font={SERIF}>Levelaufstieg!</T>
        <T x={60} y={134} s={50} b={500} c={C.ink2}>Du bist jetzt <b>Level {STAND_IN.level}</b>. Weiter so!</T>
      </Box>
    )}
  </div>
);

// ---- Quiz ----
export const QUIZ = {w: 1600, h: 1000};
export const OPTIONS = ['Carbonylgruppe', 'Hydroxygruppe (–OH)', 'Aminogruppe'];
export const optY = (i: number) => 350 + i * 150;
export const Quiz: React.FC<{wrong: number; right: boolean; broke: number}> = ({wrong, right, broke}) => (
  <div style={at(0, 0, QUIZ.w, QUIZ.h)}>
    <Box x={0} y={0} w={QUIZ.w} h={QUIZ.h} />
    <T x={90} y={70} s={34} c={C.amber} b={700} style={{letterSpacing: 3}}>WISSENS-QUIZ</T>
    <div style={{...at(1130, 56), display: 'flex', gap: 18, alignItems: 'center'}}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{transform: i === 2 && broke > 0 ? `scale(${1 + 0.6 * (1 - broke)}) rotate(${-14 * broke}deg)` : undefined}}>
          <Heart s={84} c={i === 2 && broke > 0 ? C.roseSoft : C.rose} />
        </div>
      ))}
    </div>
    <T x={90} y={200} s={56} b={700}>Welche funktionelle Gruppe hat Methanol?</T>
    {OPTIONS.map((o, i) => {
      const bad = i === 0 && wrong > 0;
      const good = i === 1 && right;
      return (
        <div key={o} style={{...at(90 + (bad ? Math.sin(wrong * 26) * 26 * (1 - wrong) : 0), optY(i), 1420, 120), boxSizing: 'border-box', borderRadius: 28, border: `4px solid ${good ? C.emerald : bad ? C.rose : C.line}`, background: good ? C.emeraldSoft : bad ? '#ffe4e6' : C.white, fontFamily: UI, fontWeight: 600, fontSize: 48, color: C.ink, display: 'flex', alignItems: 'center', paddingLeft: 48}}>{o}{good ? '  ✓' : ''}</div>
      );
    })}
    {(wrong > 0 || right) && (
      <T x={90} y={840} s={44} c={right ? '#047857' : C.rose} b={600}>{right ? 'Richtig!' : 'Noch nicht richtig. Versuche es erneut.'}</T>
    )}
  </div>
);

// ---- Lernpfad ----
export const TREE = {w: 1900, h: 900};
const LESSONS = [
  ['easy', 'Methan aufbauen', 'CH₄ · das einfachste Alkan', C.emerald, C.emeraldSoft],
  ['medium', 'Methanol aufbauen', 'CH₃OH · der einfachste Alkohol', C.amber, C.amberSoft],
  ['hard', 'Ethen aufbauen', 'C₂H₄ · mit Doppelbindung', C.rose, C.roseSoft],
] as const;
export const Tree: React.FC<{done: number[]}> = ({done}) => (
  <div style={at(0, 0, TREE.w, TREE.h)}>
    <T x={60} y={40} s={96} b={700} font={SERIF}>Deine Lernreise</T>
    {LESSONS.map(([diff, title, sub, col, colSoft], i) => {
      const d = done[i] ?? 0;
      return (
        <Box key={title} x={60 + i * 610} y={220} w={560} h={440} style={d > 0 ? {background: C.emeraldSoft, borderColor: C.emerald} : {}}>
          <div style={{...at(44, 44), background: colSoft, color: col, borderRadius: 16, padding: '8px 22px', fontFamily: UI, fontWeight: 700, fontSize: 34}}>{diff}</div>
          <T x={44} y={146} s={50} b={700}>{title}</T>
          <T x={44} y={232} s={32} b={500} c={C.muted}>{sub}</T>
          <T x={44} y={348} s={38} c={C.indigo} b={700}>{d > 0 ? 'Wiederholen →' : 'Starten →'}</T>
          {d > 0 && <div style={{...at(420, 30, 100, 100), borderRadius: 50, background: C.emerald, color: C.white, fontSize: 62, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${mix(1.8, 1, d)})`}}>✓</div>}
        </Box>
      );
    })}
  </div>
);

export const useRamp = (from: number, dur: number) => ramp(useCurrentFrame(), from, dur, E.out);
