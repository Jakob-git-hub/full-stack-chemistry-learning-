"""Beat grid, bars, sections and accents for a launch film's music.

Run:  uv run --no-project --with librosa --with matplotlib python beats.py SONG [--start S] [--length S] [--fps 60]
                 [--bpm 126] [--out beats.json] [--plot sections.png] [--cut public/song-cut.wav]

Most produced music sits on one fixed tempo, so this fits ONE grid (period and phase) to the song's onsets instead of
trusting a beat tracker, whose picks wobble by a hop (about 23 ms, more than a frame at 60 fps). It prints the fit's
error so you can see when a song drifts (live drums, tempo changes): then pass --fit-from/--fit-to to fit only the stretch
you use.

--start sets film time zero (seconds into the song, snapped to the nearest downbeat unless --no-snap); every beat in
the window is printed in film seconds and frames, with how hard the music hits there (kick, snare, cymbal), so the
cuts and the landings can go where the music already moves. For the film's start, trust the downbeat --start snaps
to (and the drops list), not the section boundaries, which can fall a bar late after a riser.

--cut writes the song from that downbeat, to the sample, as stereo WAV (a mono song is copied to both channels at
full level): play it in the film with startSec 0, since Remotion's own trim rounds to a whole frame. Most released
songs are mastered to 0 dB, and AAC adds about 1 dB to the peaks, so the cut goes through a look-ahead limiter to
--ceiling (-1 dB; the delay is compensated, so it stays on the sample). With Music's -1 dB the film peaks about
-1.2 dB after AAC: under the -1 dB critique.md asks for.
"""
import argparse, json, os, subprocess, sys
import numpy as np
import librosa

ap = argparse.ArgumentParser()
ap.add_argument("song")
ap.add_argument("--start", type=float, help="film time zero, seconds into the song")
ap.add_argument("--length", type=float, default=30.0, help="seconds of film to list")
ap.add_argument("--fps", type=float, default=60.0)
ap.add_argument("--bpm", type=float, help="tempo hint if the estimate is off by double or half")
ap.add_argument("--fit-from", type=float, default=None, help="fit the grid only from here (seconds)")
ap.add_argument("--fit-to", type=float, default=None)
ap.add_argument("--no-snap", action="store_true", help="keep --start exactly, even off the downbeat")
ap.add_argument("--out", default="beats.json")
ap.add_argument("--plot", default=None, help="write a picture of energy per bar with the section starts")
ap.add_argument("--cut", default=None, help="write the song from film time zero as stereo WAV (needs --start)")
ap.add_argument("--tail", type=float, default=4.0, help="seconds past --length to keep in the cut, for the ring-out")
ap.add_argument("--ceiling", type=float, default=-1.0, help="peak limit of the cut in dB; 0 leaves the song as it is")
ap.add_argument("--force", action="store_true", help="replace an --out file written for another song")
a = ap.parse_args()
for path in (a.out, a.plot, a.cut):
    if path and os.path.dirname(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
# the project's beats.json is the song's analysis that the storyboard and check.mjs read: never overwrite it with an
# analysis of something else (a render's sound, for the sync check)
if os.path.exists(a.out) and not a.force:
    try:
        prev = json.load(open(a.out)).get("song")
    except Exception:
        prev = None
    if prev and os.path.abspath(prev) != os.path.abspath(a.song):
        sys.exit(f"{a.out} holds the analysis of {prev}; pass another --out (or --force to replace it)")

sr = 22050
y, _ = librosa.load(a.song, sr=sr, mono=True)
dur = len(y) / sr
hop = 128
S = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop))
freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
db = librosa.amplitude_to_db(S, ref=np.max)
def band(lo, hi):
    return librosa.onset.onset_strength(S=db[(freqs >= lo) & (freqs < hi)], sr=sr, hop_length=hop)
on_all = librosa.onset.onset_strength(S=db, sr=sr, hop_length=hop)
on_kick, on_snare, on_hat = band(30, 150), band(150, 2500), band(6000, 11000)
tt = librosa.times_like(on_all, sr=sr, hop_length=hop)
rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=hop)[0]

# 1. Tempo: estimate, then refine period and phase by maximising onset strength on a comb.
lo_t = a.fit_from if a.fit_from is not None else 0.0
hi_t = a.fit_to if a.fit_to is not None else dur
m = (tt >= lo_t) & (tt <= hi_t)
env = on_all + 1.5 * on_kick
if a.bpm:
    bpm0 = a.bpm
else:
    bpm0 = float(np.atleast_1d(librosa.feature.tempo(onset_envelope=env[m], sr=sr, hop_length=hop, start_bpm=120))[0])
def comb_score(period, phase):
    ts = np.arange(lo_t + phase, hi_t, period)
    return float(np.interp(ts, tt, env).sum() / max(len(ts), 1))
best = (-1, None, None)
for bpm in np.arange(bpm0 * 0.985, bpm0 * 1.015, 0.01):
    p = 60.0 / bpm
    for ph in np.arange(0, p, 0.004):
        s = comb_score(p, ph)
        if s > best[0]:
            best = (s, p, ph)
_, period, phase = best
for ph in np.arange(phase - 0.006, phase + 0.006, 0.0005):   # fine phase
    s = comb_score(period, ph)
    if s > best[0]:
        best = (s, period, ph)
_, period, phase = best

# Onset strength peaks a hop or two after an attack really starts (10 to 25 ms late, more than a frame at 60 fps).
# Find where the waveform's envelope actually rises on the strongest beats; every time this tool reports is moved by
# the median difference, so the picture lands on the sound. The grid itself stays in onset time for the analysis.
nw = max(1, int(sr * 0.002))
envw = np.convolve(np.abs(y), np.ones(nw) / nw, mode="same")
g0 = np.arange((lo_t + phase) % period, dur, period)
strong = [g for g in g0 if lo_t <= g <= hi_t and np.interp(g, tt, env) > np.percentile(env, 85)]
shifts = []
for g in strong[:400]:
    i0, i1 = int((g - 0.045) * sr), int((g + 0.03) * sr)
    if i0 < 1 or i1 >= len(envw):
        continue
    seg = envw[i0:i1]
    base = np.median(seg[: int(0.015 * sr)])
    peak = seg.max()
    if peak <= base * 1.5:
        continue
    j = int(np.argmax(seg >= base + 0.5 * (peak - base)))  # where the attack reaches half its height
    shifts.append((i0 + j) / sr - g)
attack = float(np.median(shifts)) if len(shifts) >= 8 else 0.0
grid = np.arange((lo_t + phase) % period, dur, period)   # phase was measured from lo_t
# error: distance from each grid beat to the strongest kick/onset peak within a quarter beat
err = []
for g in grid[(grid >= lo_t) & (grid <= hi_t)]:
    w = (tt > g - period / 4) & (tt < g + period / 4)
    if w.any() and env[w].max() > np.percentile(env, 75):
        err.append(tt[w][np.argmax(env[w])] - g)
err = np.array(err) * 1000
err = err - np.median(err)  # the attack correction above is a constant shift; this measures the scatter
print(f"tempo {60/period:.3f} BPM, beat {period*1000:.2f} ms, bar {4*period:.4f} s; grid error median {np.median(np.abs(err)):.1f} ms, "
      f"90th pct {np.percentile(np.abs(err), 90):.1f} ms over {len(err)} strong beats; attack correction {attack*1000:+.1f} ms")
if np.percentile(np.abs(err), 90) > 30:
    print("  warning: the song may drift; fit a shorter stretch with --fit-from/--fit-to around the part you use")

# 2. Downbeats: the beat phase (of 4) with the most kick and low energy.
kick_at = np.interp(grid, tt, on_kick) + np.interp(grid, tt, librosa.util.normalize(rms))
dphase = int(np.argmax([kick_at[i::4].mean() for i in range(4)]))
bars = grid[dphase::4]

# 3. Sections: energy per bar and novelty boundaries, snapped to bars.
bar_rms = np.array([rms[(tt >= b) & (tt < b + 4 * period)].mean() if ((tt >= b) & (tt < b + 4 * period)).any() else 0 for b in bars])
feat = np.vstack([librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13, hop_length=512), librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=512)])
bf = librosa.util.sync(feat, librosa.time_to_frames(bars, sr=sr, hop_length=512))
k = max(4, min(14, int(dur / 20)))
bounds = sorted(set(librosa.segment.agglomerative(bf, k)))
sections = []
for i, b in enumerate(bounds):
    e = bounds[i + 1] if i + 1 < len(bounds) else len(bars)
    if b >= len(bars):
        continue
    lvl = float(np.mean(bar_rms[b:e])) / (bar_rms.max() + 1e-9)
    sections.append({"start": round(float(bars[b] + attack), 3), "bar": int(b), "bars": int(e - b), "energy": round(lvl, 2)})
print("\nsections (start s, bar, length in bars, energy 0-1):")
for s in sections:
    print(f"  {s['start']:8.3f}  bar {s['bar']:3d}  {s['bars']:3d} bars  {'#' * int(s['energy'] * 30):30s} {s['energy']:.2f}")
# big energy jumps between neighbouring bars: drops and breakdowns
jumps = [(float(bars[i] + attack), float(bar_rms[i] / (bar_rms[i - 1] + 1e-9))) for i in range(1, len(bars))]
drops = [(t, r) for t, r in jumps if r > 1.6]
falls = [(t, r) for t, r in jumps if r < 0.62]
print("energy jumps up (drops):", ", ".join(f"{t:.2f}s x{r:.1f}" for t, r in drops) or "none")
print("energy falls (breakdowns):", ", ".join(f"{t:.2f}s x{r:.2f}" for t, r in falls) or "none")

out = {"song": os.path.abspath(a.song), "duration": dur, "bpm": 60 / period, "beat": period, "bar": 4 * period, "phase": float(grid[0] + attack), "attack_ms": round(attack * 1000, 1),
       "downbeat_phase": dphase, "grid_error_ms_p90": float(np.percentile(np.abs(err), 90)), "sections": sections,
       "drops": [round(t, 3) for t, _ in drops], "breakdowns": [round(t, 3) for t, _ in falls]}

# 4. The film window: beats in film time, frames, and how hard each one hits.
if a.start is not None:
    start = a.start
    if not a.no_snap:
        start = float(bars[np.argmin(np.abs(bars + attack - a.start))])
        if abs(start + attack - a.start) > 0.001:
            print(f"\n--start {a.start:.3f} snapped to the downbeat at {start + attack:.3f}")
    else:
        start = a.start - attack  # into onset time, where the grid lives
    end = start + a.length
    norm = lambda v: v / (np.percentile(v, 99) + 1e-9)
    nk, ns, nh = norm(on_kick), norm(on_snare), norm(on_hat)
    rows = []
    print(f"\nfilm time 0 = {start + attack:.3f} s in the song. bar.beat, film s, frame @{a.fps:g}, kick/snare/cymbal (0-1+), loudness")
    for i, g in enumerate(grid):
        if g < start - 1e-6 or g > end:
            continue
        n = int(round((g - start) / period))
        bar_no, beat_no = n // 4 + 1, n % 4 + 1
        w = (tt > g - 0.03) & (tt < g + 0.03)
        kk, sn, hh = float(nk[w].max()), float(ns[w].max()), float(nh[w].max())
        loud = float(np.interp(g + 0.05, tt, rms) / (rms.max() + 1e-9))
        ft = g - start
        rows.append({"bar": bar_no, "beat": beat_no, "song": round(float(g + attack), 4), "t": round(float(ft), 4),
                     "frame": int(round(ft * a.fps)), "kick": round(kk, 2), "snare": round(sn, 2), "cymbal": round(hh, 2), "loud": round(loud, 2)})
        mark = " <- bar" if beat_no == 1 else ""
        print(f"  {bar_no:2d}.{beat_no}  {ft:7.3f}  f{int(round(ft * a.fps)):5d}   k{kk:4.2f} s{sn:4.2f} c{hh:4.2f}  {'|' * int(loud * 20):20s}{mark}")
    # off-grid hits worth a landing: strong onsets between beats (fills, stabs)
    offs = []
    w = (tt >= start) & (tt <= end)
    peaks = librosa.util.peak_pick(on_all, pre_max=8, post_max=8, pre_avg=40, post_avg=40, delta=np.percentile(on_all[w], 90) * 0.25, wait=20)
    for p in peaks:
        t = tt[p]
        if start <= t <= end:
            d = (t - grid[0]) / period
            if abs(d - round(d)) > 0.2 and on_all[p] > np.percentile(on_all[w], 93):
                offs.append(round(float(t - start), 3))
    print("strong hits between beats (film s):", ", ".join(f"{x:.3f}" for x in offs[:40]) or "none")
    out.update({"film_start": round(start + attack, 4), "fps": a.fps, "window": rows, "offbeat_hits": offs})

if a.cut and a.start is not None:
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels", "-of", "csv=p=0", a.song],
                           capture_output=True, text=True).stdout.strip()
    mono = probe.split(",")[0] == "1"
    af = f"atrim=start={out['film_start']:.6f},asetpts=PTS-STARTPTS" + (",pan=stereo|c0=c0|c1=c0" if mono else "")
    if a.ceiling < 0:
        af += f",alimiter=limit={10 ** (a.ceiling / 20):.4f}:attack=1:release=60:level=disabled:latency=1"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.song, "-af", af, "-t", f"{a.length + a.tail:.3f}", "-c:a", "pcm_s16le", a.cut], check=True)
    out["cut"] = a.cut
    print(f"\nwrote {a.cut}: the song from {out['film_start']:.4f} s{' (mono, copied to both channels)' if mono else ''}"
          f"{f', peaks limited to {a.ceiling:g} dB' if a.ceiling < 0 else ''}; "
          f"play it with <Music src=\"{os.path.basename(a.cut)}\" /> (startSec 0)")

json.dump(out, open(a.out, "w"), indent=1)
print(f"\nwrote {a.out}")

if a.plot:
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(22, 4))
    ax.bar(bars + attack, bar_rms / bar_rms.max(), width=4 * period * 0.9, align="edge", color="#888")
    for s in sections:
        ax.axvline(s["start"], color="#d33", lw=1.2); ax.text(s["start"], 1.02, f"{s['start']:.1f}", fontsize=8, color="#d33")
    if a.start is not None:
        ax.axvspan(out["film_start"], out["film_start"] + a.length, color="#3a7", alpha=0.18)
    ax.set_xlim(0, dur); ax.set_ylim(0, 1.1); ax.set_xticks(np.arange(0, dur, 10)); ax.set_title("loudness per bar; red: section starts; green: the film")
    plt.tight_layout(); plt.savefig(a.plot, dpi=70)
    print(f"wrote {a.plot}")
