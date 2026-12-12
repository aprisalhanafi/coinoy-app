"""Builds public/og-image.png, the 1200x630 link preview shown in chats and social posts.

Run with: python scripts/og-image.py   (needs Pillow and the Windows Georgia / Segoe UI fonts)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, S = 1200, 630, 2  # draw at 2x, then downsample for smooth edges
root = Path(__file__).resolve().parent.parent
fonts = Path('C:/Windows/Fonts')
serif = lambda size: ImageFont.truetype(str(fonts / 'georgiab.ttf'), size * S)
sans = lambda size, weight='segoeui.ttf': ImageFont.truetype(str(fonts / weight), size * S)

DEEP, BLUE, PAPER, DIM, MINT = (28, 46, 135), (38, 61, 181), (252, 250, 255), (200, 210, 255), (201, 245, 217)

img = Image.new('RGB', (W * S, H * S), DEEP)
# Diagonal gradient from deep to brand blue.
corners = Image.new('L', (2, 2))
corners.putdata([0, 110, 150, 255])
grad = corners.resize((W * S, H * S), Image.BILINEAR)
img = Image.composite(Image.new('RGB', img.size, BLUE), img, grad)
# Soft glow top-right.
glow = Image.new('L', img.size, 0)
ImageDraw.Draw(glow).ellipse((W * S * .55, -H * S * .5, W * S * 1.35, H * S * .7), fill=120)
img = Image.composite(Image.new('RGB', img.size, (129, 150, 244)), img, glow.filter(ImageFilter.GaussianBlur(120 * S)))
d = ImageDraw.Draw(img)
p = lambda *xy: tuple(v * S for v in xy)

# Brand mark + wordmark.
d.rounded_rectangle(p(72, 64, 128, 120), radius=14 * S, fill=PAPER)
d.ellipse(p(86, 78, 108, 100), outline=BLUE, width=3 * S)
d.arc(p(94, 86, 118, 110), start=300, end=200, fill=BLUE, width=3 * S)
d.text(p(146, 70), 'Coinoy', font=sans(38, 'segoeuib.ttf'), fill=PAPER)

# Headline and supporting line.
d.text(p(72, 190), 'Tahu uangmu cukup', font=serif(56), fill=PAPER)
d.text(p(72, 258), 'sampai gajian.', font=serif(56), fill=PAPER)
d.multiline_text(p(72, 356), 'Anggaran, tujuan tabungan, dan cek\nsebelum belanja. Sendiri atau berdua.',
                 font=sans(28), fill=DIM, spacing=10 * S)

# Answer card, echoing the home screen.
card = (740, 168, 1128, 470)
shadow = Image.new('L', img.size, 0)
ImageDraw.Draw(shadow).rounded_rectangle(p(card[0], card[1] + 18, card[2], card[3] + 18), radius=28 * S, fill=110)
img = Image.composite(Image.new('RGB', img.size, (14, 22, 70)), img, shadow.filter(ImageFilter.GaussianBlur(28 * S)))
d = ImageDraw.Draw(img)
d.rounded_rectangle(p(*card), radius=28 * S, fill=PAPER)
x, y = card[0] + 32, card[1] + 30
d.text(p(x, y), 'Cukup sampai gajian?', font=sans(20, 'seguisb.ttf'), fill=(81, 89, 106))
d.rounded_rectangle(p(card[2] - 112, y - 2, card[2] - 30, y + 30), radius=16 * S, fill=(220, 245, 230))
d.text(p(card[2] - 98, y + 1), 'Aman', font=sans(18, 'segoeuib.ttf'), fill=(34, 120, 72))
d.text(p(x, y + 52), 'Rp 200.000', font=serif(52), fill=(23, 30, 48))
d.text(p(x + 2, y + 124), 'aman dipakai per hari', font=sans(20), fill=(81, 89, 106))
bar_y = y + 176
d.rounded_rectangle(p(x, bar_y, card[2] - 32, bar_y + 12), radius=6 * S, fill=(233, 237, 255))
d.rounded_rectangle(p(x, bar_y, x + 120, bar_y + 12), radius=6 * S, fill=DIM)
d.rounded_rectangle(p(x + 126, bar_y, card[2] - 32, bar_y + 12), radius=6 * S, fill=(76, 195, 161))
d.text(p(x, bar_y + 28), '12 hari lagi gajian', font=sans(18, 'seguisb.ttf'), fill=BLUE)

d.text(p(72, 540), 'coinoy.id', font=sans(24, 'seguisb.ttf'), fill=DIM)
img.resize((W, H), Image.LANCZOS).save(root / 'public' / 'og-image.png', optimize=True)
print('public/og-image.png')
