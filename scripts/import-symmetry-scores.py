"""Rebuild the series' public-domain Mutopia note data with Python 3 (stdlib only).

Run from any directory. With --cache DIR, reads existing upstream MIDI/ZIP files
there and saves any missing downloads. --check compares output without writing.
Source edition: J. S. Bach, Breitkopf & Härtel 1885, transcribed by Arnaud Gossart.
"""
import argparse
from collections import defaultdict, deque
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import struct
from urllib.request import urlopen
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
# Modern catalogue ID, edition numbering, Mutopia work ID, staves, published file hash.
SOURCES = [
    ("2", "II", 719, 4, "ed8dc93872801ecb5b11690871c559d2c285c84d281e74f0e31a1c6ccabc01fc"),
    ("3", "III", 720, 4, "d6c52e485b3be200a491fa99f52a5cb83b2be3bacb41eccdcd3c992a139d0200"),
    ("4", "IV", 721, 4, "225a8bfbefe1f93e977b55e5d583a4bf1834eb0c885975a6b2e8eaff1ede682e"),
    ("5", "V", 722, 4, "dbecb6bde4e2808cbbe550f4b3e05503ee806ad79393ccc15ffe74162a5b13e7"),
    ("6", "VI", 734, 4, "1379486ac7b2f711ccd939a82e5785326065383fab110e1ef75b1d27dd039f19"),
    ("7", "VII", 736, 4, "7725d7632e9b172d9f0bd12e95fa590aa0e6ad27ce63290778293883d4658c5d"),
    ("8", "VIII", 739, 3, "20e37482a8d4cace007764670774327dc1aaf276b6307ae76f236918ffe4c18e"),
    ("9", "IX", 740, 4, "e99e6229c7161aaac6819508afe4cd9a6bd27513842b25a501847021e54d9caa"),
    ("10", "X", 744, 4, "7bedd52c5167b59334ae498468be5d2b2ceab120374141e9bfcb5777e313de6a"),
    ("11", "XI", 745, 4, "44bc1c2f2b7618207d1a3e6ca1e527a4b08c1cc2c34f1d02c7944a8ceee05d1f"),
    ("12", "XVIII", 764, 4, "636179891a3d6312a8277037b433049f6c9acca6c9d1e8195deb2d0031636e1f"),
    ("13", "XVI", 751, 3, "2a6ec972004e7ae893a56ec40ef0a1cb79b1e725ceb48cad3f9877693b597d4d"),
    ("14", "XIX", 766, 4, "ea94877138a7e65b688c7cebceb55ef2de9f10319864dbd09344914816ebee0c"),
    ("c8", "XII", 746, 2, "ae0cca36fb3c4784de671f35d0168370e2930c3eb5771746c656a5b39a10e98c"),
    ("c10", "XIV", 749, 2, "e6e5ddeaa3360f5fc6e418bbc45490e4dc55fb7cbecb14aa3782cb6309e0f7e5"),
    ("c12", "XIII", 748, 2, "a879fe23e0b0622415b6b9be0c5476e6de826d1038ee9d1bc99f067ccc43f425"),
    ("ca", "XV", 750, 2, "6637c47d08ae5d2c0abfb54fbf9208abe790c7fff36017e63d45ab62875b0bc9"),
]
MIRRORS = {"12", "13"}
FIRST_ONSETS = {
    # Score-reading cross-checks, in top-to-bottom staff order. Units are quarters.
    "2": [48, 32, 16, 0], "3": [32, 16, 0, 56], "4": [0, 16, 40, 56],
    "5": [24, 0, 36, 12], "6": [4, 10, 24, 0], "7": [4, 8, 0, 16],
    "8": [42, 2, 22], "9": [29, 1, 85, 57], "10": [31, 1, 11, 25],
    "11": [17, 1, 49, 33], "12": [78, 54, 24, 0], "12b": [0, 24, 54, 78],
    "13": [32, 0, 16], "13b": [0, 16, 32], "14": [62, 42, 22, 2],
    "c8": [0, 9], "c10": [24, 0], "c12": [32, 0], "ca": [0, 16],
}


def vlq(stream):
    value = 0
    while True:
        byte = stream.read(1)[0]
        value = (value << 7) + (byte & 127)
        if byte < 128:
            return value


def read_midi(data):
    stream = BytesIO(data)
    assert stream.read(4) == b"MThd"
    header_size = int.from_bytes(stream.read(4), "big")
    midi_format, track_count, resolution = struct.unpack(">HHH", stream.read(header_size))
    assert midi_format == 1 and resolution < 32768
    tracks, tempi, meters = [], [], []
    for _ in range(track_count):
        assert stream.read(4) == b"MTrk"
        length = int.from_bytes(stream.read(4), "big")
        events = BytesIO(stream.read(length))
        playing = defaultdict(deque)
        notes = []
        time = 0
        channel_status = None
        name = ""
        while events.tell() < length:
            time += vlq(events)
            tag = events.read(1)[0]
            if tag < 128:
                assert channel_status is not None
                events.seek(-1, 1)
                tag = channel_status
            if tag == 255:
                kind = events.read(1)[0]
                value = events.read(vlq(events))
                if kind == 3:
                    name = value.decode("utf-8", errors="replace")
                elif kind == 0x51:
                    tempi.append((time, int.from_bytes(value, "big")))
                elif kind == 0x58:
                    meters.append((time, value[0], 2 ** value[1]))
                continue
            if tag in (240, 247):
                events.read(vlq(events))
                continue
            assert 128 <= tag < 240
            channel_status = tag
            kind, channel = tag >> 4, tag & 15
            values = events.read(1 if kind in (12, 13) else 2)
            pitch = values[0]
            if kind == 9 and values[1] > 0:
                playing[channel, pitch].append(time)
            elif kind in (8, 9):
                start = playing[channel, pitch].popleft()
                assert time > start
                notes.append((start, time - start, pitch))
        assert not any(playing.values()), f"Unclosed note on {name}"
        if notes:
            tracks.append((name, sorted(notes)))
    return resolution, tracks, sorted(set(tempi)), sorted(set(meters))


def quarter(ticks, resolution):
    value, remainder = divmod(ticks, resolution)
    return value if remainder == 0 else round(ticks / resolution, 8)


def convert(data, key, work_id, printed, expected_staves, asset_url, digest, member):
    resolution, tracks, tempi, meters = read_midi(data)
    assert len(tracks) == expected_staves, (key, len(tracks))
    assert len(tempi) == len(meters) == 1 and tempi[0][0] == meters[0][0] == 0, key
    _, top, bottom = meters[0]
    voices = [[[quarter(t, resolution), quarter(d, resolution), p] for t, d, p in notes]
              for _, notes in tracks]
    assert [v[0][0] for v in voices] == FIRST_ONSETS[key], key
    for voice in voices:
        assert all(0 <= p <= 127 and d > 0 and t >= 0 for t, d, p in voice), key
    duration = quarter(max(t + d for _, notes in tracks for t, d, _ in notes), resolution)
    return {
        "id": key, "duration": duration, "quarterSeconds": tempi[0][1] / 1e6,
        "bar": 4 * top / bottom, "meter": [top, bottom],
        "pickupQuarters": 1 if key in ("13", "13b") else 0,
        "source": f"https://www.mutopiaproject.org/cgibin/piece-info.cgi?id={work_id}",
        "sourceAsset": asset_url, "sourceMember": member, "sha256": digest,
        "edition": "Breitkopf & Härtel, 1885", "editionNumber": printed,
        "transcriber": "Arnaud Gossart", "license": "Public Domain",
        "voices": voices,
    }


def rebuild(cache, check):
    target = ROOT / "dist" / "series" / "scores"
    if not check:
        target.mkdir(parents=True, exist_ok=True)
    if cache is not None:
        cache.mkdir(parents=True, exist_ok=True)
    for key, printed, work_id, staves, expected_hash in SOURCES:
        stem = "contrapunctus" + printed
        filename = stem + ("-mids.zip" if key in MIRRORS else ".mid")
        url = f"https://www.mutopiaproject.org/ftp/BachJS/BWV1080/{stem}/{filename}"
        cached = cache / filename if cache is not None else None
        if cached is not None and cached.exists():
            source = cached.read_bytes()
        else:
            with urlopen(url, timeout=60) as response:
                source = response.read()
        if sha256(source).hexdigest() != expected_hash:
            raise ValueError(f"{filename} differs from the verified source")
        if cached is not None and not cached.exists():
            cached.write_bytes(source)
        members = [(key, None, source)]
        if key in MIRRORS:
            with ZipFile(BytesIO(source)) as archive:
                members = [(key, "rectus.mid", archive.read("rectus.mid")),
                           (key + "b", "inversus.mid", archive.read("inversus.mid"))]
        for piece_id, member, midi in members:
            score = convert(midi, piece_id, work_id, printed, staves, url, expected_hash, member)
            out = json.dumps(score, ensure_ascii=False, separators=(",", ":")) + "\n"
            path = target / (piece_id + ".json")
            if check:
                if path.read_text(encoding="utf-8") != out:
                    raise ValueError(f"Stale generated file: {path}")
            else:
                path.write_text(out, encoding="utf-8")
            print(f"{piece_id:>3}   {score['duration']:8g} quarters   {sum(map(len, score['voices'])):4} notes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="directory for the upstream MIDI and ZIP files")
    parser.add_argument("--check", action="store_true", help="verify the committed scores")
    args = parser.parse_args()
    rebuild(args.cache, args.check)
