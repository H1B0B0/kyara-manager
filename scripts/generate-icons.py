#!/usr/bin/env python3
"""Generate the launcher icons and Android vectors from the Kyara mark."""

import math
import os
import struct
import zlib
from pathlib import Path

TILE = "#201D22"
CORAL = "#FF4D2E"
CREAM = "#FFE8C9"
STEM = [(28, 27), (47, 27), (47, 101), (28, 101)]
ARMS = [(49, 53), (73, 27), (100, 27), (52, 74), (72, 74), (100, 101), (73, 101), (49, 76)]
DIAMOND = [(91, 45), (99, 54), (91, 63), (83, 54)]
MARK = [(CORAL, STEM), (CORAL, ARMS), (CREAM, DIAMOND)]


def rgb(color):
    return tuple(bytes.fromhex(color[1:]))


def contains(shape, x, y):
    inside = False
    for (ax, ay), (bx, by) in zip(shape, shape[1:] + shape[:1]):
        if (ay > y) != (by > y) and x < ax + (bx - ax) * (y - ay) / (by - ay):
            inside = not inside
    return inside


def render_icon(size, padding):
    samples = 4 if size <= 128 else 2
    tile_width = 128 - 2 * padding
    colors = [(rgb(color), shape) for color, shape in MARK]
    tile = rgb(TILE)
    rows = []
    for row in range(size):
        pixels = []
        for column in range(size):
            coverage = 0
            totals = [0, 0, 0]
            for sy in range(samples):
                y = ((row + (sy + 0.5) / samples) / size) * 128
                for sx in range(samples):
                    x = ((column + (sx + 0.5) / samples) / size) * 128
                    dx = max(abs(x - 64) - (tile_width / 2 - 25), 0)
                    dy = max(abs(y - 64) - (tile_width / 2 - 25), 0)
                    if math.hypot(dx, dy) > 25:
                        continue
                    mark_x = (x - 64) / (tile_width / 128) + 64
                    mark_y = (y - 64) / (tile_width / 128) + 64
                    color = next((fill for fill, shape in colors if contains(shape, mark_x, mark_y)), tile)
                    coverage += 1
                    for channel, component in enumerate(color):
                        totals[channel] += component
            if coverage:
                pixels.append((*[round(component / coverage) for component in totals],
                               round(255 * coverage / (samples * samples))))
            else:
                pixels.append((0, 0, 0, 0))
        rows.append(pixels)
    return rows


def path_data(points):
    return "M" + "L".join(f"{x},{y}" for x, y in points) + "Z"


def android_vector(size, scale, monochrome=False):
    paths = "\n".join(
        f'        <path android:fillColor="{"#FFFFFF" if monochrome else color}" '
        f'android:pathData="{path_data(shape)}" />'
        for color, shape in MARK
    )
    return f'''<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="{size}dp"
    android:height="{size}dp"
    android:viewportWidth="128"
    android:viewportHeight="128">
    <group android:pivotX="64" android:pivotY="64"
        android:scaleX="{scale}" android:scaleY="{scale}">
{paths}
    </group>
</vector>
'''


def write_png(filepath, width, height, pixels):
    raw = bytearray()
    for row in pixels:
        raw.append(0)  # filter type 0 (None)
        for r, g, b, a in row:
            raw.extend((r, g, b, a))

    def chunk(tag, data):
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")

    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "wb") as f:
        f.write(png)


def main():
    root = Path(__file__).resolve().parents[1]
    for size in (16, 32, 48, 128):
        padding = 16 if size == 128 else 2
        write_png(root / "icons" / f"icon-{size}.png", size, size, render_icon(size, padding))

    write_png(root / "desktop" / "resources" / "icon.png", 512, 512, render_icon(512, 8))
    drawable_dir = root / "mobile" / "app" / "src" / "main" / "res" / "drawable"
    for name, size, scale, monochrome in (
        ("ic_launcher_foreground", 108, 0.82, False),
        ("ic_stat_kyara", 24, 1, True),
        ("kyara_splash_mark", 288, 0.82, False),
    ):
        (drawable_dir / f"{name}.xml").write_text(android_vector(size, scale, monochrome), encoding="utf-8")


if __name__ == "__main__":
    main()
