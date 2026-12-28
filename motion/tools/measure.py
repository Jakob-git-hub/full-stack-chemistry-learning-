"""Measures what the critique scores as numbers, on stills from tools/stills.mjs (PNG files, or folders of them).

  uv run --no-project --with numpy --with pillow python tools/measure.py out/stills/Ferry --accent '#FFB224'
  uv run --no-project --with ocrmac --with matplotlib python tools/measure.py out/stills/Ferry --text   (macOS OCR)

--accent prints the share of each frame within a small colour distance of the accent. Over 10% fails look.md's rule,
except in the one full-bleed moment. --text lists each line of text with the type's size as a share of the frame's
height: under 3.5% is unreadable on a phone, so it must be texture nobody needs to read. Apple's Vision OCR boxes a
line from its tallest letter to its lowest: about 1.04 times the type's size when the line has a descender (g, p, y,
a comma) and 0.82 times when it has none, measured on SF Pro from 40 to 120 px; the sizes printed divide by those and
are good to about 10%. Render the stills at --scale 0.5 or more for --text; the phone tiles are too small for the
OCR. (ocrmac imports matplotlib: without it in the uv line, Python may find an incompatible copy and crash.)

  uv run --no-project --with numpy python tools/measure.py out/Ferry.mp4 --still --bpm 120 --bars 8

--still reads a rendered film and lists its quiet spans: stretches longer than two beats in which nothing arrives,
changes or cuts, only drifts. It splits each frame into a 16 x 9 grid and counts a frame as an event when some cell
changes by more than --event (6 levels on average, over red, green and blue) in a tenth of a second: a word landing, the interface
answering, a cut. A slow push or a blinking caret is not an event. A judge watching the film calls these spans dead
air: an opener that has been read and sits there, a desktop waiting for a notification, an end card finished two
seconds early. A quiet span is fine only while there is something new to read in it (a dense proof that has just
landed) or under the ring-out after the last bar.
"""
import argparse
import glob
import os
import re
import sys

ap = argparse.ArgumentParser()
ap.add_argument("paths", nargs="+", help="PNG files or folders of them")
ap.add_argument("--accent", help="the accent as #rrggbb")
ap.add_argument("--near", type=float, default=60, help="colour distance (0 to 441) that still counts as the accent")
ap.add_argument("--text", action="store_true", help="list text lines with their heights")
ap.add_argument("--still", action="store_true", help="list the quiet spans of a rendered film (the paths are videos)")
ap.add_argument("--bpm", type=float, help="the song's tempo, for --still: spans in beats and bar.beat")
ap.add_argument("--start", type=float, default=0.0, help="for --still: the film time of bar 1 beat 1, in seconds")
ap.add_argument("--quiet", type=float, default=2.0, help="for --still: the longest quiet span allowed, in beats")
ap.add_argument("--event", type=float, default=6.0, help="for --still: grey levels a grid cell must change by")
ap.add_argument("--bars", type=int, help="for --still: the film's length in bars; only the time after them is ring-out")
a = ap.parse_args()
if not a.accent and not a.text and not a.still:
    sys.exit("pass --accent '#rrggbb', --text or --still")

if a.still:
    import json
    import subprocess

    import numpy as np

    W, H, C = 192, 108, 12  # a 16 x 9 grid of 12 px cells
    beat = 60.0 / a.bpm if a.bpm else None
    limit = a.quiet * beat if beat else 1.0

    def bb(t):
        if not beat:
            return ""
        hundredths = int(round((t - a.start) / beat * 100))  # beats from bar 1, in hundredths
        bar, rest = divmod(hundredths, 400)
        whole, frac = divmod(rest, 100)
        return f" ({bar + 1}.{whole + 1}{'' if frac == 0 else '.' + str(frac)})"

    for f in a.paths:
        probe = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                           "stream=r_frame_rate", "-of", "json", f], capture_output=True, text=True).stdout)
        num, den = probe["streams"][0]["r_frame_rate"].split("/")
        fps = float(num) / float(den)
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-vf", f"scale={W}:{H}:flags=area,format=rgb24",
                              "-f", "rawvideo", "-"], capture_output=True).stdout
        fr = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).astype(np.float32)
        # each frame against the one a tenth of a second before: a word fading in over 16 frames registers, a slow
        # drift does not. In colour, so a grey word turning amber counts though its brightness barely changes.
        k = max(1, round(fps / 10))
        cells = np.abs(fr[k:] - fr[:-k]).mean(axis=3).reshape(-1, H // C, C, W // C, C).mean(axis=(2, 4))
        events = np.where(cells.reshape(cells.shape[0], -1).max(axis=1) > a.event)[0] + k
        end = len(fr) / fps
        marks = [0.0] + [e / fps for e in events] + [end]
        # the ring-out after the last bar may be still; a quiet span reaching into it counts only up to the last bar
        ring = a.start + a.bars * 4 * beat if beat and a.bars else end
        spans = [(t0, min(t1, ring)) for t0, t1 in zip(marks, marks[1:]) if min(t1, ring) - t0 > limit]
        unit = f"{a.quiet:g} beats" if beat else "1 s (pass --bpm to count beats)"
        print(f"{os.path.basename(f)}: {end:.2f} s, quiet spans over {unit}")
        for t0, t1 in spans:
            n = f"{(t1 - t0) / beat:.1f} beats" if beat else f"{t1 - t0:.2f} s"
            if t1 >= end - 1e-6:
                tail = "  runs to the end: fine only after the last bar (pass --bars to check)"
            elif t1 >= ring - 1e-6:
                tail = "  then the ring-out: the end card sits finished before the last bar is over"
            else:
                tail = ""
            print(f"  {t0:6.2f}{bb(t0)} to {t1:6.2f}{bb(t1)}  {n}{tail}")
        print(f"{len(spans)} quiet span{'s' if len(spans) != 1 else ''}")
    sys.exit(0)

files = []
for p in a.paths:
    if os.path.isdir(p):
        files += sorted(f for f in glob.glob(os.path.join(p, "*.png")) if re.match(r"f\d+\.png$", os.path.basename(f)))
    else:
        files.append(p)
if not files:
    sys.exit("no frames found (stills.mjs names them f00360.png)")

if a.accent:
    import numpy as np
    from PIL import Image

    target = np.array([int(a.accent[i : i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)
    over = []
    print(f"accent {a.accent}: share of each frame")
    for f in files:
        im = Image.open(f).convert("RGB")
        im.thumbnail((480, 480))
        px = np.asarray(im, dtype=np.float32).reshape(-1, 3)
        share = float((np.linalg.norm(px - target, axis=1) <= a.near).mean())
        flag = "  over 10%: the full-bleed moment, or too much accent" if share > 0.10 else ""
        if share > 0.10:
            over.append(os.path.basename(f))
        print(f"  {os.path.basename(f)}  {share * 100:5.1f}%{flag}")
    print(f"{len(over)} of {len(files)} frames over 10%")

if a.text:
    from ocrmac import ocrmac

    # letters and marks that reach below the baseline, making the OCR's box taller than the cap height plus a margin
    DESCENDER = re.compile(r"[gjpqy,;()\[\]{}|@]")

    small = 0
    total = 0
    distinct, distinct_small = set(), set()
    print("text lines, height as a share of the frame's height (under 3.5% is unreadable on a phone)")
    for f in files:
        lines = [
            (t.strip(), b[3] / (1.04 if DESCENDER.search(t) else 0.82))
            for t, c, b in ocrmac.OCR(f, recognition_level="accurate").recognize()
            # skip the stills label: its text, or anything in its corner (Vision's boxes start at the bottom left)
            if c >= 0.5 and len(t.strip()) > 1 and not re.match(r"f\d+\b", t.strip()) and not (b[0] < 0.3 and b[1] < 0.07)
        ]
        if not lines:
            continue
        print(f"  {os.path.basename(f)}")
        for t, h in sorted(lines, key=lambda x: -x[1]):
            total += 1
            flag = "  small" if h < 0.035 else ""
            small += h < 0.035
            distinct.add(t)
            if h < 0.035:
                distinct_small.add(t)
            print(f"    {h * 100:4.1f}%  {t[:70]}{flag}")
    print(f"{small} of {total} lines under 3.5%")
    if distinct:
        share = len(distinct_small) / len(distinct)
        verdict = "" if share <= 0.15 else ": over 15%, so too much is held too small; move the camera closer, or leave out the labels the shot doesn't need (axis ticks, the clock, dates, a window's sidebar)"
        print(f"{len(distinct_small)} of {len(distinct)} distinct lines under 3.5% ({share * 100:.0f}%){verdict}")
