import React from 'react';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/gelasio/600.css';
import '@fontsource/gelasio/700.css';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {Cam, Cursor, E, Exposed, Lens, Music, ScreenFocus, Shake, Shot, Slam, Space, Stage, camAt, clamp01, focusBand, mix, ramp, makeGrid} from '../../kit';
import {Atom, BUILD, Builder, C, CHECK, H_START, H_TARGETS, PAL_Y, QUIZ, Quiz, RESULT, Result, SERIF, STAND_IN, TREE, Tree, optY} from './ui';

export const BPM = 120;
export const FPS = 60;
const G = makeGrid(BPM, FPS);
const P = 1500;

export const CUTS = {macro: 0, title: G.bar(1, 2), build: G.bar(2, 2), bonds: G.bar(4, 1), check: G.bar(5, 1), result: G.bar(6, 3), quiz: G.bar(8, 1), tree: G.bar(9, 1), full: G.bar(10, 1), end: G.bar(11, 1), out: G.bar(13, 1) + Math.round(1.5 * FPS)};
const DRAG = [G.bar(2, 3), G.bar(2, 4), G.bar(3, 1), G.bar(3, 2)];
const BONDS = [G.bar(4, 1), G.bar(4, 2), G.bar(4, 3), G.bar(4, 4)];
const CLICK = G.bar(5, 3);
const RIGHT = G.bar(6, 1);
const XP_AT = G.bar(7, 1);
const STREAK_AT = G.bar(7, 2);
const LEVEL_AT = G.bar(7, 3);
const WRONG = G.bar(8, 2);
const CORRECT = G.bar(8, 4);
const DONE = [G.bar(9, 2), G.bar(9, 3), G.bar(9, 4)];

// Eine Einstellung: Kamera (Funktion des Frames) + Szene, mit Tiefenschärfe auf dem Zielpunkt
const View: React.FC<{cam: (f: number) => Cam; w: number; h: number; cut: number; blur?: number; dz?: number; children: (f: number) => React.ReactNode}> = ({cam, w, h, cut, blur = 9, dz = 170, children}) => {
  const Scene: React.FC = () => {
    const f = useCurrentFrame();
    const {width: W, height: H} = useVideoConfig();
    const c = cam(f);
    return <ScreenFocus band={focusBand(c, c.ax, c.ay, W, H, P, dz)} blur={blur} render={() => <Space cam={c} w={w} h={h} perspective={P}>{children(f)}</Space>} />;
  };
  return (
    <Exposed cam={cam} cut={cut} perspective={P}>
      <Scene />
    </Exposed>
  );
};

const p = (f: number, to: number, dur: number) => ramp(f, to - dur, dur, E.out);
const [cx, cy] = BUILD.c;
const empty = [null, null, null, null];

// 1.1 Makro auf das Kohlenstoffatom: der bernsteinfarbene Ring geht an
const camMacro = (f: number) => camAt(f, [[0, {ax: cx, ay: cy, s: 8.5, rx: 26, ry: -24, rz: -6}], [CUTS.title, {ax: cx, ay: cy, s: 6.2, rx: 20, ry: -18, rz: -4}]]);
const Macro = () => (
  <View cam={camMacro} w={BUILD.w} h={BUILD.h} cut={0}>
    {(f) => <Builder atoms={empty} cRing={0.55 + 0.45 * ramp(f, 0, 10, E.out)} />}
  </View>
);

// 1.2 Name und Versprechen, dahinter der Baukasten; Flug hindurch auf 2.2
const methane = H_TARGETS.map((t) => ({p: t}));
const camTitle = (f: number) => camAt(f, [[CUTS.title, {ax: cx, ay: cy, s: 1.9, rx: 30, ry: 26, rz: 6}], [G.bar(2, 1), {ax: cx, ay: cy, s: 2.1, rx: 24, ry: 16, rz: 3}], [CUTS.build, {ax: cx, ay: cy, s: 3.6, rx: 18, ry: 4, rz: 0}, E.in]]);
const Title = () => (
  <>
    <AbsoluteFill style={{filter: 'blur(13px)', opacity: 0.55}}>
      <View cam={camTitle} w={BUILD.w} h={BUILD.h} cut={CUTS.title} blur={6}>
        {() => <Builder atoms={methane} bonds={[1, 1, 1, 1]} />}
      </View>
    </AbsoluteFill>
    <Slam text="ChemVibe" at={CUTS.title} size={0.24} color={C.ink} font={SERIF} weight={700} y={0.43} out={CUTS.build - 12} outMode="through" />
    <Slam text="Organische Chemie zum _Anfassen._" at={G.bar(1, 3)} size={0.062} color={C.ink} weight={600} y={0.66} accent={C.indigo} accentAt={G.bar(2, 1)} mode="rise" out={CUTS.build - 12} outMode="through" />
  </>
);

// 2.2 Atome werden gezogen und rasten auf den Schlägen ein
const atomAt = (f: number, i: number) => {
  const t = ramp(f, DRAG[i] - 22, 22, E.inOut);
  const pos: [number, number] = [mix(H_START[i][0], H_TARGETS[i][0], t), mix(H_START[i][1], H_TARGETS[i][1], t)];
  const land = f >= DRAG[i] ? Math.exp(-(f - DRAG[i]) / 9) : 0;
  return {p: pos, ring: f >= DRAG[i] - 22 && f < DRAG[i] + 20 ? 1 : 0, scale: 1 + 0.25 * land};
};
const cursorPath = [{f: CUTS.build, x: 1180, y: 700}, ...DRAG.flatMap((d, i) => [{f: d - 22, x: H_START[i][0] + 10, y: H_START[i][1] + 10}, {f: d, x: H_TARGETS[i][0] + 10, y: H_TARGETS[i][1] + 10}])];
const camBuild = (f: number) => camAt(f, [
  [CUTS.build, {ax: 920, ay: 730, s: 2.5, rx: 26, ry: -28, rz: -5, cx: 1240, cy: 600}],
  [DRAG[0], {ax: 870, ay: 720, s: 2.15, rx: 22, ry: -22, rz: -4, cx: 1270, cy: 580}],
  [DRAG[1], {ax: 900, ay: 760, s: 2.1, rx: 20, ry: -19, rz: -3, cx: 1270, cy: 580}],
  [DRAG[2], {ax: 860, ay: 790, s: 2.1, rx: 19, ry: -17, rz: -3, cx: 1270, cy: 580}],
  [DRAG[3], {ax: 800, ay: 750, s: 2.2, rx: 17, ry: -14, rz: -2, cx: 1270, cy: 570}],
  [CUTS.bonds, {ax: 800, ay: 750, s: 2.05, rx: 12, ry: -9, rz: -1, cx: 1260, cy: 560}],
]);
const Build = () => (
  <>
    <View cam={camBuild} w={BUILD.w} h={BUILD.h} cut={CUTS.build}>
      {(f) => (
        <>
          <Builder atoms={[0, 1, 2, 3].map((i) => atomAt(f, i))} />
          <Cursor path={cursorPath} size={70} />
        </>
      )}
    </View>
    <AbsoluteFill style={{background: `linear-gradient(90deg, ${C.bg} 0%, ${C.bg}f2 30%, ${C.bg}00 48%)`, opacity: 1}} />
    <Slam text="Baue Moleküle" at={G.bar(2, 3)} size={0.088} color={C.ink} font={SERIF} weight={700} x={0.06} y={0.43} align="left" mode="slide" out={CUTS.bonds - 6} outDir={-1} />
    <Slam text="_selbst._" at={G.bar(2, 4)} size={0.088} color={C.ink} accent={C.indigo} font={SERIF} weight={700} x={0.06} y={0.54} align="left" mode="slide" out={CUTS.bonds - 6} outDir={-1} />
  </>
);

// 4.1 Gegenschuss: Bindungen ziehen sich auf den Schlägen
const camBonds = (f: number) => camAt(f, [
  [CUTS.bonds, {ax: 800, ay: 660, s: 4.2, rx: 24, ry: 32, rz: 6}],
  [BONDS[1], {ax: 880, ay: 740, s: 3.7, rx: 22, ry: 27, rz: 4}],
  [BONDS[2], {ax: 800, ay: 820, s: 3.4, rx: 20, ry: 22, rz: 3}],
  [BONDS[3], {ax: 760, ay: 750, s: 2.6, rx: 14, ry: 16, rz: 2}],
  [CUTS.check, {ax: 760, ay: 750, s: 2.4, rx: 12, ry: 12, rz: 1}],
]);
const Bonds = () => (
  <View cam={camBonds} w={BUILD.w} h={BUILD.h} cut={CUTS.bonds}>
    {(f) => <Builder atoms={methane} bondMode bonds={BONDS.map((b) => p(f, b, 9))} cRing={f < BONDS[3] + 20 ? 1 : 0} />}
  </View>
);

// 5.1 Überprüfen: Klick auf 5.3, "Richtig!" auf 6.1, dem härtesten Schlag
const camCheck = (f: number) => camAt(f, [
  [CUTS.check, {ax: CHECK.x, ay: CHECK.y, s: 3.7, rx: 28, ry: -30, rz: -6}],
  [CLICK, {ax: CHECK.x, ay: CHECK.y, s: 3.1, rx: 20, ry: -22, rz: -4}],
  [G.bar(5, 4), {ax: CHECK.x - 20, ay: CHECK.y - 10, s: 3.25, rx: 19, ry: -20, rz: -4}],
  [RIGHT, {ax: 1100, ay: 1300, s: 2.15, rx: -10, ry: 18, rz: 3}],
  [CUTS.result, {ax: 1095, ay: 1300, s: 2.3, rx: -8, ry: 13, rz: 2}],
]);
const Check = () => (
  <View cam={camCheck} w={BUILD.w} h={BUILD.h} cut={CUTS.check}>
    {(f) => (
      <>
        <Builder atoms={methane} bonds={[1, 1, 1, 1]} check={f >= RIGHT ? 'ok' : f >= CLICK + 7 ? 'busy' : f >= CLICK ? 'press' : 'idle'} banner={f >= RIGHT - 6 ? p(f, RIGHT, 8) : 0} />
        {f < CLICK + 24 && <Cursor path={[{f: CUTS.check, x: CHECK.x + 320, y: CHECK.y + 90}, {f: CLICK - 8, x: CHECK.x + 80, y: CHECK.y + 6}]} clicks={[CLICK]} size={70} />}
      </>
    )}
  </View>
);

// 6.3 Ergebnis: XP, Streak, Level
const camResult = (f: number) => camAt(f, [
  [CUTS.result, {ax: 520, ay: 450, s: 2.1, rx: 18, ry: -24, rz: -4, cx: 960, cy: 660}],
  [XP_AT, {ax: 470, ay: 450, s: 2.3, rx: 16, ry: -20, rz: -3, cx: 960, cy: 660}],
  [STREAK_AT, {ax: 900, ay: 450, s: 2.15, rx: 14, ry: -10, rz: -1, cx: 960, cy: 660}],
  [LEVEL_AT, {ax: 900, ay: 640, s: 1.16, rx: 12, ry: 12, rz: 2, cx: 960, cy: 670}],
  [CUTS.quiz, {ax: 900, ay: 645, s: 1.21, rx: 10, ry: 8, rz: 1, cx: 960, cy: 670}],
]);
const Results = () => (
  <>
    <View cam={camResult} w={RESULT.w} h={RESULT.h} cut={CUTS.result} dz={260}>
      {(f) => <Result xp={Math.round(STAND_IN.xp * ramp(f, CUTS.result, XP_AT - CUTS.result, E.outSoft))} streak={f >= STREAK_AT ? STAND_IN.streakTo : STAND_IN.streakFrom} streakPop={f >= STREAK_AT ? Math.exp(-(f - STREAK_AT) / 10) : 0} level={f >= LEVEL_AT - 6 ? p(f, LEVEL_AT, 8) : 0} />}
    </View>
    <AbsoluteFill style={{background: `linear-gradient(180deg, ${C.bg} 0%, ${C.bg}f0 18%, ${C.bg}00 32%)`}} />
    <Slam text="XP, Streak, _Level._" at={CUTS.result} size={0.092} color={C.ink} accent={C.indigo} font={SERIF} weight={700} x={0.07} y={0.14} align="left" mode="slide" out={CUTS.quiz - 6} outDir={-1} />
  </>
);

// 8.1 Quiz: falsche Antwort kostet ein Leben, dann richtig
const camQuiz = (f: number) => camAt(f, [
  [CUTS.quiz, {ax: 680, ay: 430, s: 1.25, rx: 20, ry: 26, rz: 4}],
  [WRONG, {ax: 690, ay: 520, s: 1.12, rx: 16, ry: 20, rz: 3}],
  [G.bar(8, 3), {ax: 740, ay: 500, s: 1.16, rx: 18, ry: 10, rz: 1}],
  [CORRECT, {ax: 680, ay: 580, s: 1.2, rx: 12, ry: -16, rz: -2}],
  [CUTS.tree, {ax: 680, ay: 585, s: 1.25, rx: 10, ry: -12, rz: -2}],
]);
const QuizShot = () => (
  <View cam={camQuiz} w={QUIZ.w} h={QUIZ.h} cut={CUTS.quiz} dz={260}>
    {(f) => (
      <>
        <Quiz wrong={f >= WRONG && f < G.bar(8, 3) + 20 ? Math.max(0.001, ramp(f, WRONG, 30, E.out)) : 0} right={f >= CORRECT} broke={f >= G.bar(8, 3) - 6 ? ramp(f, G.bar(8, 3) - 6, 14, E.out) : 0} />
        <Cursor path={[{f: CUTS.quiz, x: 900, y: optY(0) + 190}, {f: WRONG - 6, x: 620, y: optY(0) + 60}, {f: G.bar(8, 3), x: 620, y: optY(0) + 70}, {f: CORRECT - 6, x: 720, y: optY(1) + 60}]} clicks={[WRONG, CORRECT]} size={70} />
      </>
    )}
  </View>
);

// 9.1 Lernpfad: die Haken landen
const camTree = (f: number) => camAt(f, [
  [CUTS.tree, {ax: 380, ay: 420, s: 2.1, rx: 22, ry: -30, rz: -5}],
  [DONE[0], {ax: 420, ay: 420, s: 1.9, rx: 20, ry: -26, rz: -4}],
  [DONE[1], {ax: 940, ay: 430, s: 1.75, rx: 17, ry: -14, rz: -2}],
  [DONE[2], {ax: 1420, ay: 430, s: 1.7, rx: 15, ry: 4, rz: 1}],
  [CUTS.full, {ax: 980, ay: 420, s: 0.98, rx: 14, ry: 10, rz: 2}],
]);
const TreeShot = () => (
  <View cam={camTree} w={TREE.w} h={TREE.h} cut={CUTS.tree} dz={300}>
    {(f) => <Tree done={DONE.map((d) => (f >= d - 4 ? p(f, d, 8) : 0))} />}
  </View>
);

// 10.1 Die eine Vollfläche
const Full = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: C.indigo, transform: `scale(${1 + 0.05 * clamp01((f - CUTS.full) / 120)})`}}>
      <Slam text="Lernen wie" at={CUTS.full} size={0.17} color="#fff" font={SERIF} weight={700} y={0.4} />
      <Slam text="ein Spiel." at={G.bar(10, 2)} size={0.17} color="#fff" font={SERIF} weight={700} y={0.6} />
    </AbsoluteFill>
  );
};

// 11.1 Schluss: nah am Zeichen mit dem Ring, dann zurück zum Namen
const Mark: React.FC<{s: number; ring: number}> = ({s, ring}) => (
  <div style={{width: s, height: s, borderRadius: s * 0.3, background: C.indigo, color: '#fff', fontFamily: SERIF, fontWeight: 700, fontSize: s * 0.6, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 0 ${s * 0.07}px rgba(245,158,11,${ring}), 0 0 ${s * 0.45}px ${s * 0.12}px rgba(245,158,11,${0.45 * ring})`}}>C</div>
);
const End = () => {
  const f = useCurrentFrame();
  const t = ramp(f, CUTS.end + 10, G.bar(11, 3) - CUTS.end - 10, E.camera);
  const size = mix(900, 230, t);
  const top = mix(540 - 450, 130, t);
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: 960 - size / 2, top}}>
        <Mark s={size} ring={0.6 + 0.4 * Math.exp(-Math.max(0, f - G.bar(13, 1)) / 30) * (f >= G.bar(13, 1) ? 1 : 0.6)} />
      </div>
      <Slam text="ChemVibe" at={G.bar(11, 3)} size={0.2} color={C.ink} font={SERIF} weight={700} y={0.57} mode="rise" />
      <Slam text="Organische Chemie, Molekül für _Molekül._" accent={C.indigo} accentAt={G.bar(12, 3)} at={G.bar(12, 1)} size={0.052} color={C.ink2} weight={500} y={0.77} mode="rise" />
    </AbsoluteFill>
  );
};

const HITS: Array<[number, number]> = [[0, 0.5], [CUTS.title, 0.7], [G.bar(2, 1), 0.3], ...DRAG.map((d): [number, number] => [d, 0.35]), ...BONDS.map((d): [number, number] => [d, 0.3]), [CLICK, 0.5], [RIGHT, 1], [XP_AT, 0.35], [STREAK_AT, 0.45], [LEVEL_AT, 0.5], [WRONG, 0.5], [CORRECT, 0.5], ...DONE.map((d): [number, number] => [d, 0.3]), [CUTS.full, 0.7]];

export const ChemVibe: React.FC<{bpm: number}> = () => (
  <Stage bg={C.bg} ground="cream" grain={0}>
    <Lens ca={0.35} caHits={HITS} caKick={3} vignette={0.22} grain={0.035} flashes={[[RIGHT, 0.12]]}>
      <Shake hits={[[RIGHT, 1], [CUTS.title, 0.6], [LEVEL_AT, 0.4]]} amp={14}>
        <AbsoluteFill style={{background: `radial-gradient(120% 90% at 50% 0%, #fffdf8 0%, ${C.bg} 70%)`}} />
        <Shot from={0} to={CUTS.title}><Macro /></Shot>
        <Shot from={CUTS.title} to={CUTS.build}><Title /></Shot>
        <Shot from={CUTS.build} to={CUTS.bonds}><Build /></Shot>
        <Shot from={CUTS.bonds} to={CUTS.check}><Bonds /></Shot>
        <Shot from={CUTS.check} to={CUTS.result}><Check /></Shot>
        <Shot from={CUTS.result} to={CUTS.quiz}><Results /></Shot>
        <Shot from={CUTS.quiz} to={CUTS.tree}><QuizShot /></Shot>
        <Shot from={CUTS.tree} to={CUTS.full}><TreeShot /></Shot>
        <Shot from={CUTS.full} to={CUTS.end}><Full /></Shot>
        <Shot from={CUTS.end} to={CUTS.out}><End /></Shot>
      </Shake>
    </Lens>
    <Music src="song.wav" fadeOut={Math.round(1.2 * FPS)} />
  </Stage>
);
