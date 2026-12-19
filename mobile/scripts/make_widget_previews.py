"""Pictures shown in Android's widget picker. Run from the mobile folder: python scripts/make_widget_previews.py"""
from PIL import Image, ImageDraw, ImageFont

BG, CARD, TEXT, MUTED, LIME = (14, 16, 20), (38, 42, 49), (242, 244, 247), (154, 161, 173), (215, 245, 107)
S = 3  # scale


def font(name, size):
    return ImageFont.truetype(f'assets/fonts/{name}.ttf', size * S)


def card(w, h):
    img = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, w * S - 1, h * S - 1], radius=24 * S, fill=BG)
    return img, d


def spent():
    img, d = card(250, 140)
    d.text((16 * S, 14 * S), 'Spent in December', font=font('JakartaSemiBold', 13), fill=MUTED)
    d.text((16 * S, 38 * S), '₹12,450', font=font('JakartaExtraBold', 30), fill=TEXT)
    d.rounded_rectangle([16 * S, 92 * S, 234 * S, 100 * S], radius=4 * S, fill=CARD)
    d.rounded_rectangle([16 * S, 92 * S, 150 * S, 100 * S], radius=4 * S, fill=LIME)
    d.text((16 * S, 108 * S), '₹7,550 left of ₹20,000', font=font('JakartaSemiBold', 13), fill=MUTED)
    return img


def add():
    img, d = card(250, 70)
    cx, cy, r = 52 * S, 35 * S, 9 * S
    for dx, dy in [(-1, -1), (1, -1), (-1, 1), (1, 1)]:
        d.ellipse([cx + dx * r - r, cy + dy * r - r, cx + dx * r + r, cy + dy * r + r], fill=LIME)
    d.text((78 * S, 16 * S), 'Add expense', font=font('JakartaExtraBold', 16), fill=TEXT)
    d.text((78 * S, 39 * S), 'Tap to open the keypad', font=font('JakartaSemiBold', 11), fill=MUTED)
    return img


def habits():
    img, d = card(250, 140)
    box = [14 * S, 28 * S, 98 * S, 112 * S]
    d.arc(box, 0, 360, fill=CARD, width=10 * S)
    d.arc(box, -90, -90 + 216, fill=LIME, width=10 * S)
    d.text((112 * S, 34 * S), '3/5 today', font=font('JakartaExtraBold', 22), fill=TEXT)
    d.text((112 * S, 66 * S), '2 to go', font=font('JakartaSemiBold', 13), fill=MUTED)
    d.text((112 * S, 88 * S), 'Streak 6 · Read', font=font('JakartaSemiBold', 12), fill=LIME)
    return img


for name, fn in [('spent', spent), ('add', add), ('habits', habits)]:
    im = fn()
    im = im.resize((im.width // S * 2, im.height // S * 2), Image.LANCZOS)
    im.save(f'assets/widget-preview/{name}.png')
    print('wrote', name, im.size)
