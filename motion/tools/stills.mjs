#!/usr/bin/env node
// Renders chosen frames of a film to PNGs and lays them out on labelled contact sheets, so a film can be looked at
// without being watched: every claim screen, every landing, every cut.
//
//   node tools/stills.mjs Ferry                      3 frames a shot (just after the cut, the middle, the last
//                                                     held frame), from the film's storyboard.json
//   node tools/stills.mjs Ferry --beats 2.3,2.4+     bars and beats ("+" is the "and", half a beat later; "7.1-" is
//                                                     the frame before 7.1, "7.1-3f" three frames before, "7.1+2f" two after)
//   node tools/stills.mjs Ferry --every 0.25         one frame every 0.25 s: watch the motion as a strip
//   node tools/stills.mjs Ferry --every 0.1 --range 2.3-3.1   a strip through one move, bar.beat to bar.beat
//   node tools/stills.mjs Ferry --frames 0,180,270
//   node tools/stills.mjs Ferry --hits               every cut and every storyboard hit, one row each: 8 and 3 frames
//                                                     before, on the beat, 3 after (a move that lands early or late
//                                                     shows only here)
//
// Options: --scale 0.5 (render size), --phone (tiles 390 px wide, the size the film is seen at in a feed),
// --cols 4 --rows 3 (sheet grid), --out (default out/stills/<Film>, or <Film>-hits and <Film>-phone, so one kind of
// sheet never replaces another), --no-labels (pictures meant to be shown, not studied)
// Labels read "f270 · 4.50s · 3.2": frame, film seconds, bar.beat (from the composition's bpm prop).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';

const args = process.argv.slice(2);
const id = args[0];
if (!id || id.startsWith('--')) {
  console.error('usage: node tools/stills.mjs <CompositionId> [--beats 1.1,2.3 | --every 0.25 | --frames 0,30] [--scale 0.5]');
  process.exit(1);
}
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hitsMode = args.includes('--hits');
const cols = Number(opt('cols', '4'));
const rows = Number(opt('rows', hitsMode ? '6' : '3'));
const kind = hitsMode ? '-hits' : args.includes('--phone') ? '-phone' : '';
const outDir = path.resolve(opt('out', path.join(root, 'out', 'stills', id + kind)));
fs.mkdirSync(outDir, {recursive: true});

// The bundle is kept in out/.bundle, keyed on the name, size and time of every file in src/ and public/, so a run with
// nothing changed skips the 20 to 30 s bundle.
const walk = (d) =>
  fs.existsSync(d) ? fs.readdirSync(d, {withFileTypes: true}).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : [];
const key = crypto
  .createHash('sha1')
  .update([...walk(path.join(root, 'src')), ...walk(path.join(root, 'public'))].map((f) => `${f}:${fs.statSync(f).size}:${fs.statSync(f).mtimeMs}`).join('\n'))
  .digest('hex')
  .slice(0, 12);
const cache = path.join(root, 'out', '.bundle');
let serveUrl = path.join(cache, key);
if (fs.existsSync(path.join(serveUrl, 'index.html'))) console.log('nothing changed since the last bundle; reusing it');
else {
  console.log('bundling…');
  fs.rmSync(cache, {recursive: true, force: true});
  serveUrl = await bundle({entryPoint: path.join(root, 'src', 'index.ts'), outDir: serveUrl});
}
const browser = await openBrowser('chrome', {browserExecutable: process.env.REMOTION_BROWSER ?? null});
const comp = await selectComposition({serveUrl, id, puppeteerInstance: browser, browserExecutable: process.env.REMOTION_BROWSER ?? null});
const {fps, durationInFrames} = comp;
const scale = args.includes('--phone') ? 390 / comp.width : Number(opt('scale', '0.5'));
const beatSec = comp.props?.bpm ? 60 / comp.props.bpm : null;

const bbToFrame = (s) => {
  // bar.beat, "+" for the and; then an optional nudge in frames: "7.1-" (one before), "7.1-3f", "7.1+2f"
  const m = /^(\d+)\.(\d+)(\+?)(?:([+-])(\d*)f?)?$/.exec(s.trim());
  if (!m || !beatSec) throw new Error(`can't read "${s}" as bar.beat (and the film needs a bpm prop)`);
  const nudge = m[4] ? (m[4] === '-' ? -1 : 1) * (m[5] ? Number(m[5]) : 1) : 0;
  return Math.round(((Number(m[1]) - 1) * 4 + (Number(m[2]) - 1) + (m[3] ? 0.5 : 0)) * beatSec * fps) + nudge;
};
const loadBoard = () => {
  const board = fs
    .readdirSync(path.join(root, 'src', 'films'))
    .map((d) => path.join(root, 'src', 'films', d, 'storyboard.json'))
    .filter((p) => fs.existsSync(p))
    .map((p) => JSON.parse(fs.readFileSync(p, 'utf8')))
    .find((b) => b.film === id);
  if (!board) throw new Error(`no storyboard.json with "film": "${id}"; pass --beats, --every or --frames`);
  return board;
};
let frames = [];
if (hitsMode) {
  // one row per cut or hit, in time order: 8 and 3 frames before, the beat, 3 frames after
  const board = loadBoard();
  const marks = [...board.shots.map((s) => s.at), ...(board.hits ?? []).map((h) => h.at)].map(bbToFrame);
  for (const n of [...new Set(marks)].sort((a, b) => a - b)) frames.push(n - 8, n - 3, n, n + 3);
  // a frame outside the film (before a hit on frame 0) is an empty tile, so each row still reads before, on, after
  frames = frames.map((f) => (f < 0 || f >= durationInFrames ? null : f));
} else if (opt('frames')) frames = opt('frames').split(',').map(Number);
else if (opt('beats')) frames = opt('beats').split(',').map(bbToFrame);
else if (opt('every')) {
  // --range 2.3-3.1 limits the strip to those bars and beats
  const [lo, hi] = opt('range') ? opt('range').split('-').map(bbToFrame) : [0, durationInFrames - 1];
  const step = Math.max(1, Math.round(Number(opt('every')) * fps));
  for (let f = lo; f <= hi; f += step) frames.push(f);
} else {
  // three frames a shot from the storyboard: just after the cut, the middle, the last held frame
  const board = loadBoard();
  const starts = board.shots.map((s) => bbToFrame(s.at));
  starts.push(durationInFrames);
  for (let i = 0; i < board.shots.length; i++) {
    const a = starts[i];
    const b = starts[i + 1];
    frames.push(a + 2, Math.round((a + b) / 2), b - 2);
  }
}
if (!hitsMode) frames = [...new Set(frames.filter((f) => f >= 0 && f < durationInFrames))].sort((a, b) => a - b);

// --no-labels leaves out the frame label (for pictures meant to be shown, not studied)
const inputProps = args.includes('--no-labels') ? {...comp.props} : {...comp.props, __stills: {bpm: comp.props?.bpm}};
const frameFiles = [];
const done = new Map();
const blank = path.join(outDir, '.blank.png');
for (const [i, frame] of frames.entries()) {
  if (frame === null) {
    frameFiles.push(blank);
    continue;
  }
  const out = path.join(outDir, `f${String(frame).padStart(5, '0')}.png`);
  if (done.has(frame)) {
    frameFiles.push(out);
    continue;
  }
  done.set(frame, out);
  await renderStill({composition: {...comp, props: inputProps}, serveUrl, frame, output: out, scale, imageFormat: 'png', inputProps, puppeteerInstance: browser, browserExecutable: process.env.REMOTION_BROWSER ?? null, overwrite: true});
  frameFiles.push(out);
  process.stdout.write(`\r${i + 1}/${frames.length} f${frame}      `);
}
await browser.close({silent: true});
console.log('');
if (frameFiles.includes(blank)) {
  // the empty tile takes the size of a rendered frame, so ffmpeg's tile filter gets one size throughout
  const real = frameFiles.find((f) => f !== blank);
  const size = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', real]).toString().trim();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=0x202020:s=${size}`, '-frames:v', '1', blank]);
}

for (const f of fs.readdirSync(outDir).filter((f) => f.startsWith('sheet-'))) fs.unlinkSync(path.join(outDir, f));
// a numbered copy of this run's frames for ffmpeg's tile filter
frameFiles.forEach((f, i) => fs.copyFileSync(f, path.join(outDir, `.seq-${String(i).padStart(4, '0')}.png`)));
execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(outDir, '.seq-%04d.png'),
  '-vf', `tile=${cols}x${rows}:padding=10:margin=10:color=0x202020`, path.join(outDir, 'sheet-%02d.png'),
]);
for (const f of fs.readdirSync(outDir).filter((f) => f.startsWith('.seq-') || f === '.blank.png')) fs.unlinkSync(path.join(outDir, f));
const sheets = fs.readdirSync(outDir).filter((f) => f.startsWith('sheet-'));
console.log(`${frames.length} stills and ${sheets.length} sheet(s) in ${outDir}`);
