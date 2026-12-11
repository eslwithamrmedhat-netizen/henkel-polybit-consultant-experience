"""Shrinks launch images: 256 colours with dithering keeps the soft glow smooth at a fraction of the size.
Run after make-splash.mjs: python3 scripts/shrink-png.py public/splash ios/App/App/Assets.xcassets/Splash.imageset"""
import sys
from pathlib import Path
from PIL import Image

for d in sys.argv[1:]:
    for p in sorted(Path(d).glob('*.png')):
        before = p.stat().st_size
        im = Image.open(p).convert('RGB')
        im.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(p, optimize=True)
        print(f'{p.name}: {before // 1024} KB -> {p.stat().st_size // 1024} KB')
