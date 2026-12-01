"""Regenerate opaque PNG PWA icons from the simple public/icon.svg geometry.

Requires Pillow: python -m pip install Pillow
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "public"
POLYGON = [(42, 55), (81, 147), (108, 147), (148, 55), (123, 55), (95, 123), (67, 55)]

for size in (192, 512):
    scale = size / 192 * 4
    canvas = Image.new("RGB", (size * 4, size * 4), "#765fd7")
    draw = ImageDraw.Draw(canvas)
    draw.polygon([(round(x * scale), round(y * scale)) for x, y in POLYGON], fill="#ffffff")
    canvas.resize((size, size), Image.Resampling.LANCZOS).save(OUT / f"icon-{size}.png")
