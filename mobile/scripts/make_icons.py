"""Draws the Daywise clover icon into every size the app and web app need.

Run from the mobile folder:  python scripts/make_icons.py
The clover is drawn in design units (same as the logo sketch) and scaled.
"""
from PIL import Image, ImageDraw

LIME = (215, 245, 107, 255)
DARK = (14, 16, 20, 255)
WHITE = (255, 255, 255, 255)
SS = 4  # draw 4x bigger, then shrink, for smooth edges


LEAF = [  # one heart-shaped leaf pointing up, as cubic curves (design units, centre 0,0)
    ((0, -2), (-26, -18), (-28, -46), (-12, -48)),
    ((-12, -48), (-5, -49), (0, -43), (0, -37)),
    ((0, -37), (0, -43), (5, -49), (12, -48)),
    ((12, -48), (28, -46), (26, -18), (0, -2)),
]
STEM = ((6, 6), (14, 24), (22, 34), (34, 42))


def bezier(seg, n=40):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = seg
    pts = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3
        pts.append((a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3))
    return pts


def clover(size, content, bg=None, fg=LIME, radius=0):
    """The four-leaf clover logo. content = how much of the canvas it fills (about 100 units), 0..1."""
    S = size * SS
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if bg:
        if radius:
            d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(radius * S), fill=bg)
        else:
            d.rectangle([0, 0, S, S], fill=bg)
    u = S * content / 100.0
    cx, cy = S / 2, S / 2

    def p(x, y):
        return (cx + x * u, cy + y * u)

    leaf = [pt for seg in LEAF for pt in bezier(seg)]
    for k in range(4):  # rotate the leaf 0, 90, 180, 270 degrees
        pts = [[(x, y), (-y, x), (-x, -y), (y, -x)][k] for (x, y) in leaf]
        d.polygon([p(x, y) for (x, y) in pts], fill=fg)
    r = 15 * u  # fill the small gap where the four leaf tips meet
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fg)
    w = 7 * u
    for (x, y) in bezier(STEM, 80):  # the stem: a smooth capsule along a curve
        px, py = p(x, y)
        d.ellipse([px - w / 2, py - w / 2, px + w / 2, py + w / 2], fill=fg)
    return img.resize((size, size), Image.LANCZOS)


def save(img, path):
    img.save(path)
    print('wrote', path, img.size)


save(clover(1024, 0.62, bg=DARK), 'assets/icon.png')
save(clover(1024, 0.46), 'assets/android-icon-foreground.png')
save(Image.new('RGBA', (1024, 1024), DARK), 'assets/android-icon-background.png')
save(clover(1024, 0.46, fg=WHITE), 'assets/android-icon-monochrome.png')
save(clover(1024, 0.5), 'assets/splash-icon.png')
save(clover(48, 0.8, bg=DARK, radius=0.22), 'assets/favicon.png')
save(clover(180, 0.62, bg=DARK), 'public/apple-touch-icon.png')
save(clover(192, 0.6, bg=DARK), 'public/icon-192.png')
save(clover(512, 0.55, bg=DARK), 'public/icon-512.png')
