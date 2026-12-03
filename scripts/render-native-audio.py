"""Render the same score and synth settings for the native browser player."""
import json
from pathlib import Path
import re
import subprocess

import numpy as np


def render_voices(source, rate):
    score = json.loads(re.search(r"const VOICE_NOTES = (\[.*\]);", source)[1])
    settings = re.findall(r"pan:(-?[0-9.]+), tone:([0-9.]+)", source)
    bpm = int(re.search(r"const SECONDS = 60 / \((\d+) \* 4\)", source)[1])
    seconds_per_tick = 60 / (bpm * 4)
    end = max(start + duration for notes in score for start, duration, _ in notes)
    size = round(end * seconds_per_tick * rate)
    assert len(settings) == len(score) == 4
    for voice, (notes, (pan, tone)) in enumerate(zip(score, settings)):
        signal = np.zeros(size, dtype=np.float32)
        harmonics = np.array([1, float(tone), .17, .075, .036])
        harmonics /= harmonics.sum()
        level = (.17 if voice == 3 else .135) * .68
        for start, duration, pitch in notes:
            begin = round(start * seconds_per_tick * rate)
            sustain_end = round((start + duration) * seconds_per_tick * rate)
            stop = min(size, sustain_end + round(.085 * rate))
            if stop <= begin:
                continue
            t = np.arange(stop - begin) / rate
            length = (sustain_end - begin) / rate
            attack = min(.035, length * .35)
            envelope = np.interp(t, [0, attack, length, length + .085], [0, 1, .65, 0])
            fundamental = 440 * 2 ** ((pitch - 69) / 12)
            phase = t * (2 * np.pi * fundamental)
            wave = sum(weight * np.cos(phase * harmonic)
                       for harmonic, weight in enumerate(harmonics, start=1))
            signal[begin:stop] += wave * envelope * level
        signal[-round(.035 * rate):] *= np.linspace(1, 0, round(.035 * rate))
        angle = (float(pan) + 1) * np.pi / 4
        yield (signal[:, None] * np.array([np.cos(angle), np.sin(angle)], dtype=np.float32))


def main():
    root = Path(__file__).resolve().parents[1]
    rate = 32000
    parts = list(render_voices((root / "dist/index.html").read_text(), rate))
    destination = root / "dist/audio"
    destination.mkdir(exist_ok=True)
    for mask in range(1 << len(parts)):
        mix = np.zeros_like(parts[0])
        for i, part in enumerate(parts):
            if mask & (1 << i):
                mix += part
        pcm = (np.clip(mix, -1, 1) * 32767).astype("<i2")
        audio_input = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "s16le",
                       "-ar", str(rate), "-ac", "2", "-i", "pipe:0"]
        subprocess.run(
            [*audio_input, "-c:a", "libmp3lame", "-q:a", "8",
             str(destination / f"mix-{mask}.mp3")],
            input=pcm.tobytes(), check=True,
        )
        stream = destination / f"mix-{mask}"
        stream.mkdir(exist_ok=True)
        # Separate segments let Safari play and seek without HTTP Range support.
        subprocess.run(
            [*audio_input, "-c:a", "aac", "-b:a", "40k", "-f", "hls", "-hls_time", "8",
             "-hls_segment_type", "fmp4", "-hls_playlist_type", "vod",
             "-hls_fmp4_init_filename", "init.mp4",
             "-hls_segment_filename", str(stream / "part-%02d.m4s"),
             str(stream / "index.m3u8")],
            input=pcm.tobytes(), check=True,
        )


if __name__ == "__main__":
    main()
