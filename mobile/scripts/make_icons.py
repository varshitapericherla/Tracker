"""Draws the Daywise owl icon into every size the app and web app need.

Run from the mobile folder:  python scripts/make_icons.py
The owl is drawn in a 160-unit design (same as the logo sketch) and scaled.
"""
from PIL import Image, ImageDraw

LIME = (215, 245, 107, 255)
DARK = (14, 16, 20, 255)
WHITE = (255, 255, 255, 255)
SS = 4  # draw 4x bigger, then shrink, for smooth edges


def owl(size, content, bg=None, fg=LIME, radius=0):
    """content = how much of the canvas the owl (about 104 units wide) fills, 0..1."""
    S = size * SS
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if bg:
        if radius:
            d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(radius * S), fill=bg)
        else:
            d.rectangle([0, 0, S, S], fill=bg)
    u = S * content / 104.0          # pixels per design unit
    cx, cy = S / 2, S / 2 + 2 * u    # owl centre, nudged so it looks centred

    def p(x, y):
        return (cx + x * u, cy + y * u)

    def ring(x, y, r, w):
        (px, py) = p(x, y)
        d.ellipse([px - r * u, py - r * u, px + r * u, py + r * u], outline=fg, width=max(1, int(w * u)))

    def dot(x, y, r):
        (px, py) = p(x, y)
        d.ellipse([px - r * u, py - r * u, px + r * u, py + r * u], fill=fg)

    def line(a, b, w):
        # a smooth capsule: many overlapping dots from a to b
        steps = 60
        for i in range(steps + 1):
            t = i / steps
            dot(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, w / 2)

    ring(-25, -6, 26 + 5, 10)   # outer edge of a 10-wide stroke centred on r=26
    ring(25, -6, 26 + 5, 10)
    dot(-25, -6, 8)
    dot(25, -6, 8)
    d.polygon([p(-10, 30), p(0, 44), p(10, 30)], fill=fg)
    line((-48, -36), (-32, -48), 9)
    line((48, -36), (32, -48), 9)
    return img.resize((size, size), Image.LANCZOS)


def save(img, path):
    img.save(path)
    print('wrote', path, img.size)


save(owl(1024, 0.62, bg=DARK), 'assets/icon.png')
save(owl(1024, 0.46), 'assets/android-icon-foreground.png')
save(Image.new('RGBA', (1024, 1024), DARK), 'assets/android-icon-background.png')
save(owl(1024, 0.46, fg=WHITE), 'assets/android-icon-monochrome.png')
save(owl(1024, 0.5), 'assets/splash-icon.png')
save(owl(48, 0.8, bg=DARK, radius=0.22), 'assets/favicon.png')
save(owl(180, 0.62, bg=DARK), 'public/apple-touch-icon.png')
save(owl(192, 0.6, bg=DARK), 'public/icon-192.png')
save(owl(512, 0.55, bg=DARK), 'public/icon-512.png')
