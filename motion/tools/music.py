"""Eigener Soundtrack für den ChemVibe-Film: 120 BPM, 12 Takte + Ausklang, synthetisiert (keine Fremdrechte)."""
import wave
import numpy as np

SR = 48000
BEAT = 0.5
LEN = 12 * 4 * BEAT + 3.0
rng = np.random.default_rng(7)
mix = np.zeros((int(LEN * SR), 2))


def add(t, sig, gain=1.0, pan=0.0):
    i = int(t * SR)
    n = min(len(sig), len(mix) - i)
    mix[i:i + n, 0] += sig[:n] * gain * (1 - max(0, pan))
    mix[i:i + n, 1] += sig[:n] * gain * (1 + min(0, pan))


def tt(d):
    return np.arange(int(d * SR)) / SR


def kick(d=0.35):
    t = tt(d)
    f = 46 + 110 * np.exp(-t / 0.028)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.13)


def clap():
    t = tt(0.25)
    n = rng.standard_normal(len(t))
    n = np.diff(n, prepend=0)
    env = sum(np.exp(-np.maximum(t - o, 0) / 0.012) * (t >= o) for o in (0, 0.011, 0.022)) * 0.5 + np.exp(-t / 0.07) * 0.5
    return n * env


def hat(d=0.06):
    t = tt(d)
    n = np.diff(np.diff(rng.standard_normal(len(t)), prepend=0), prepend=0)
    return n * np.exp(-t / (d / 4)) * 0.5


def freq(m):
    return 440 * 2 ** ((m - 69) / 12)


def pluck(m, d=0.6):
    t = tt(d)
    f = freq(m)
    s = np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t / 0.08) * np.sin(4 * np.pi * f * t))
    return s * np.exp(-t / 0.16) * np.minimum(1, t / 0.003)


def bass(m, d):
    t = tt(d)
    f = freq(m)
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    return s * np.minimum(1, t / 0.008) * np.minimum(1, (d - t) / 0.03)


def pad(ms, d):
    t = tt(d)
    s = sum(np.sin(2 * np.pi * freq(m) * (1 + det) * t + k) for k, m in enumerate(ms) for det in (-0.003, 0.003))
    return s / len(ms) * np.minimum(1, t / 0.15) * np.minimum(1, (d - t) / 0.2)


def crash(d=1.6):
    t = tt(d)
    n = np.diff(rng.standard_normal(len(t)), prepend=0)
    return n * np.exp(-t / 0.45)


def boom(d=1.2):
    t = tt(d)
    f = 34 + 60 * np.exp(-t / 0.06)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.45)


# Fmaj7 – G – Em7 – Am (hell und warm)
CHORDS = [(41, [65, 69, 72, 76]), (43, [67, 71, 74, 79]), (40, [64, 67, 71, 74]), (45, [69, 72, 76, 81])]
for bar in range(12):
    root, ch = CHORDS[bar % 4]
    t0 = bar * 4 * BEAT
    add(t0, pad([c - 12 for c in ch], 4 * BEAT), 0.07)
    build = bar == 4  # Takt 5: Spannung vor dem "Richtig!"
    for b in range(4):
        t = t0 + b * BEAT
        if not (build and b >= 2):
            add(t, kick(), 0.62)
            if b in (1, 3):
                add(t, clap(), 0.16)
        add(t + BEAT / 2, hat(), 0.14, 0.3)
        add(t + BEAT / 4, hat(0.03), 0.05, -0.3)
        add(t + 3 * BEAT / 4, hat(0.03), 0.05, -0.3)
        add(t + BEAT / 2, bass(root, 0.22), 0.26)
    for i, n in enumerate([0, 2, 1, 3, 2, 0, 3, 1]):
        add(t0 + i * BEAT / 2, pluck(ch[n] + (12 if i % 4 == 3 else 0)), 0.11, 0.35 if i % 2 else -0.35)
    if build:
        for i in range(16):
            add(t0 + 2 * BEAT + i * BEAT / 8, clap(), 0.03 + 0.008 * i)


def beat_time(bar, beat=1):
    return ((bar - 1) * 4 + beat - 1) * BEAT


# Die großen Treffer: "Richtig!" (6.1) am stärksten, dann der Name (1.2), dann die Vollfläche (10.1)
for (bar, beat), g in {(6, 1): 1.0, (1, 2): 0.7, (10, 1): 0.6, (1, 1): 0.35, (11, 1): 0.35, (13, 1): 0.55}.items():
    add(beat_time(bar, beat), crash(), 0.2 * g)
    add(beat_time(bar, beat), boom(), 0.6 * g)
add(beat_time(13), pad([53, 57, 60, 64], 2.6), 0.2)
add(beat_time(13), pluck(77, 2.0), 0.2)

# Nach dem letzten Takt klingt nur noch aus
peak = np.abs(mix).max()
mix = np.tanh(mix / peak * 1.5) / np.tanh(1.5) * 0.89
with wave.open('public/song.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
