"""Build the site icons from logo.png.

Crops tightly around the centred ATW monogram, keeps ~12% of black
background on every side so the mark reads at small search sizes, and
writes favicon.ico (16/32/48), favicon-96x96.png, favicon-192x192.png
apple-touch-icon.png (180) and og-logo.png (512) into dist/, the public web root.

Run: python3 scripts/make_icons.py [path/to/logo.png]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PADDING = .12  # share of the icon's side left empty on each edge


def square_crop(logo: Image.Image) -> Image.Image:
    pixels = np.asarray(logo).astype(int)
    ys, xs = np.where(pixels.max(axis=2) > 70)  # the gold and silver strokes
    left, top, right, bottom = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    side = round(max(right - left, bottom - top) / (1 - 2 * PADDING))
    cx, cy = (left + right) / 2, (top + bottom) / 2
    background = tuple(int(v) for v in np.median(pixels[:64, :64].reshape(-1, 3), axis=0))
    canvas = Image.new('RGB', (side, side), background)
    box = (round(cx - side / 2), round(cy - side / 2))
    canvas.paste(logo, (-box[0], -box[1]))
    return canvas


def icon(square: Image.Image, size: int) -> Image.Image:
    small = square.resize((size, size), Image.Resampling.LANCZOS)
    # A touch of sharpening keeps the thin serifs from blurring at tiny sizes.
    return small.filter(ImageFilter.UnsharpMask(radius=.6, percent=70 if size <= 48 else 35, threshold=1))


def main() -> None:
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'logo.png'
    square = square_crop(Image.open(source).convert('RGB'))
    out = ROOT / 'dist'
    icon(square, 48).save(out / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)],
                          append_images=[icon(square, 16), icon(square, 32)])
    for name, size in [('favicon-96x96.png', 96), ('favicon-192x192.png', 192), ('apple-touch-icon.png', 180), ('og-logo.png', 512)]:
        icon(square, size).save(out / name, optimize=True)
    print('square crop', square.size, '->', ', '.join(p.name for p in sorted(out.glob('favicon*'))), 'apple-touch-icon.png og-logo.png')


if __name__ == '__main__':
    main()
