#!/usr/bin/env python3
"""A stand-in song: kick on every beat, a hat on every offbeat, a clap on 2 and 4, a crash on each phrase.

Use it to build and check a film's timing before the real song is cleared, and as the example film's music.
Standard library only.

    python3 tools/clicktrack.py --bpm 120 --bars 9 --out public/click-120.wav
    python3 tools/clicktrack.py --bpm 124 --intro 4 --bars 17 --out drop.wav   (4 quiet bars, then the drop)
"""
import argparse
import math
import random
import struct
import wave

ap = argparse.ArgumentParser()
ap.add_argument("--bpm", type=float, default=120)
ap.add_argument("--bars", type=int, default=9)
ap.add_argument("--phrase", type=int, default=4, help="bars per phrase; a crash marks each one")
ap.add_argument("--intro", type=int, default=0, help="quiet bars (hats and a riser) before the full beat, so a film can start on a drop")
ap.add_argument("--rate", type=int, default=44100)
ap.add_argument("--out", default="public/click.wav")
a = ap.parse_args()

sr = a.rate
beat = 60.0 / a.bpm
n = int(sr * ((a.intro + a.bars) * 4 * beat + 1.5))
buf = [0.0] * n
rnd = random.Random(7)


def add(start, length, fn):
    i0 = int(start * sr)
    for k in range(int(length * sr)):
        if i0 + k >= n:
            break
        buf[i0 + k] += fn(k / sr)


def kick(t):
    f = 45 + 95 * math.exp(-t * 28)
    return 0.9 * math.sin(2 * math.pi * f * t) * math.exp(-t * 9)


last = [0.0]


def hat(t):
    x = rnd.uniform(-1, 1)
    y = x - last[0]  # crude high-pass
    last[0] = x
    return 0.16 * y * math.exp(-t * 60)


def clap(t):
    return 0.35 * rnd.uniform(-1, 1) * math.exp(-t * 22)


def crash(t):
    return 0.22 * rnd.uniform(-1, 1) * math.exp(-t * 2.2)


def riser(t):
    return 0.12 * rnd.uniform(-1, 1) * (t / (4 * beat)) ** 2


for b in range(a.intro * 4):
    add(b * beat + beat / 2, 0.06, lambda t: 0.6 * hat(t))
if a.intro:
    add((a.intro - 1) * 4 * beat, 4 * beat, riser)

for b in range(a.bars * 4):
    t = (a.intro * 4 + b) * beat
    add(t, 0.45, kick)
    add(t + beat / 2, 0.08, hat)
    if b % 4 in (1, 3):
        add(t, 0.25, clap)
    if b % (4 * a.phrase) == 0:
        add(t, 1.6, crash)

peak = max(abs(x) for x in buf) or 1
with wave.open(a.out, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(sr)
    w.writeframes(b"".join(struct.pack("<h", int(32000 * x / peak)) for x in buf))
drop = f", the drop at {a.intro * 4 * beat:.3f} s" if a.intro else ""
print(f"{a.out}: {a.intro} + {a.bars} bars at {a.bpm:g} BPM, {n / sr:.2f} s, beat {beat * 1000:.1f} ms{drop}")
