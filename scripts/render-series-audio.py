"""Generate the series MP3 files from the exact quarter-note events used for drawing.

Run with Python, NumPy and FFmpeg. Optional arguments select individual score IDs.
"""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np


ROOT = Path(__file__).resolve().parents[1] / "dist" / "series"
RATE = 32000


def render(path):
    score = json.loads(path.read_text())
    seconds = float(score["quarterSeconds"])
    samples = round(float(score["duration"]) * seconds * RATE)
    mix = np.zeros((samples, 2), dtype=np.float32)
    voices = score["voices"]
    for index, notes in enumerate(voices):
        # Registrations differ slightly by part; the fundamental remains dominant.
        position = index / max(1, len(voices) - 1)
        color = (1, 0.37 - 0.13 * position, 0.13 + 0.06 * position, 0.055, 0.022)
        table_phase = np.arange(4096, dtype=np.float64) * (2 * np.pi / 4096)
        table = sum(weight * np.sin(k * table_phase + 0.17 * (k - 1))
                    for k, weight in enumerate(color, 1))
        table = np.append(table, table[0]).astype(np.float32)
        pan = (0.32 + 0.36 * position) * np.pi / 2
        gains = np.array([np.cos(pan), np.sin(pan)], dtype=np.float32)
        for start, duration, key in notes:
            begin = round(start * seconds * RATE)
            length = round((start + duration) * seconds * RATE) - begin
            stop = min(samples, begin + length + round(0.06 * RATE))
            if length <= 0 or stop <= begin:
                continue
            t = np.arange(stop - begin, dtype=np.float64) / RATE
            freq = 440 * 2 ** ((key - 69) / 12)
            phase = np.remainder(t * (4096 * freq), 4096)
            first = phase.astype(np.int32)
            wave = table[first] + (phase - first) * (table[first + 1] - table[first])
            sustain = length / RATE
            attack = min(0.022, sustain * 0.30)
            envelope = np.interp(t, [0, attack, min(attack + 0.22, sustain),
                                      sustain, sustain + 0.06],
                                 [0, 1, 0.78, 0.73, 0])
            sample = (wave * envelope * (0.23 + 0.015 * position)).astype(np.float32)
            mix[begin:stop] += sample[:, None] * gains
    fade = min(round(0.025 * RATE), samples)
    mix[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)[:, None]
    peak = float(np.max(np.abs(mix)))
    if not 0.02 < peak < 4:
        raise ValueError(f"{path.name} has an unexpected peak level {peak}")
    mix *= min(1.70, 0.88 / peak)
    destination = ROOT / "audio" / (path.stem + ".mp3")
    destination.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE),
                    "-ac", "2", "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "libmp3lame",
                    "-b:a", "40k", "-joint_stereo", "1", "-write_xing", "1", str(destination)],
                   input=(mix * 32767).astype("<i2").tobytes(), check=True)
    print(f"{path.stem:>4} {samples / RATE:7.2f}s {destination.stat().st_size:>9,} B", flush=True)


if __name__ == "__main__":
    scores = ROOT / "scores"
    selected = [scores / (name + ".json") for name in sys.argv[1:]]
    paths = selected or sorted(scores.glob("*.json"))
    if not paths:
        sys.exit("No score JSON files were found.")
    for path in paths:
        render(path)
