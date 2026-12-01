"""Generate lightweight app icons with only Pillow; no build service needed."""
from PIL import Image, ImageDraw
from pathlib import Path

for size, name, inset in [(192, 'icon-192.png', 0), (512, 'icon-512.png', 0), (512, 'maskable-512.png', 0.1)]:
    im = Image.new('RGB', (size, size), '#245b45')
    d = ImageDraw.Draw(im)
    def pts(arr):
        return [(int((x * (1 - inset * 2) + inset) * size), int((y * (1 - inset * 2) + inset) * size)) for x, y in arr]
    d.ellipse(pts([(0.23, 0.23), (0.77, 0.77)]), fill='#dbe8ca')
    d.polygon(pts([(0.38, 0.6), (0.70, 0.20), (0.80, 0.30), (0.65, 0.62)]), fill='#dbe8ca')
    d.line(pts([(0.30, 0.76), (0.66, 0.34)]), fill='#87a57b', width=max(2, size // 30))
    im.save(Path('static/icons') / name, optimize=True)
