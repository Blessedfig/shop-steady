"""Label the top-down town render (cam-PLAN.png) into app/art/sets/town-plan.png.
Matches tools/town3d/scene.js: ortho camera centered at z=27, x -67.5..67.5, z -18..72, Main Street at the TOP
(the same way up as store-plan.png), so our store's LEFT neighbor (seen from the street) sits on the RIGHT here."""
import json, math, os, re
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(__file__)
src = os.path.join(here, '../../app/art/sets/town/cam-PLAN.png')
out = os.path.join(here, '../../app/art/sets/town-plan.png')
im = Image.open(src).convert('RGB'); d = ImageDraw.Draw(im)
def P(x, z): return ((67.5 - x) * 1536 / 135, (72 - z) * 1024 / 90)
try:
    F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22); f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 17)
except OSError:
    F = f = ImageFont.load_default()
def label(x, z, t, font=None, fill='#fbf3e4'):
    font = font or f; px, py = P(x, z); w = d.textlength(t, font=font)
    d.rectangle([px - w / 2 - 6, py - 13, px + w / 2 + 6, py + 13], fill='#1b4332'); d.text((px - w / 2, py - 11), t, font=font, fill=fill)
label(0, -9, 'OUR STORE (2-story red brick)', F)
label(0, 7, 'green awning, flat wooden sign above it', f)
label(-37, -9, 'left neighbor (red awning)')
label(37, -9, 'right neighbor (cream, green trim)')
label(-20, 26, 'MAIN STREET', F)
label(0, 66, 'storefront directly across (tenants change)', f)
label(-30, 66, 'red awning'); label(30, 66, 'green awning')
src_js = open(os.path.join(here, 'scene.js')).read()
for name, ex, ez, lx, lz in re.findall(r"(\w+):\s*\{ title: '[^']*', eye: \[([-\d.]+), [-\d.]+, ([-\d.]+)\], look: \[([-\d.]+), [-\d.]+, ([-\d.]+)\]", src_js):
    ex, ez, lx, lz = map(float, (ex, ez, lx, lz))
    a, b = P(ex, ez), P(lx, lz); ang = math.atan2(b[1] - a[1], b[0] - a[0])
    tip = (a[0] + 70 * math.cos(ang), a[1] + 70 * math.sin(ang))
    d.line([a, tip], fill='#a8461a', width=5)
    d.polygon([tip, (tip[0] - 16 * math.cos(ang - .45), tip[1] - 16 * math.sin(ang - .45)), (tip[0] - 16 * math.cos(ang + .45), tip[1] - 16 * math.sin(ang + .45))], fill='#a8461a')
    d.ellipse([a[0] - 18, a[1] - 18, a[0] + 18, a[1] + 18], fill='#a8461a'); w = d.textlength(name, font=f); d.text((a[0] - w / 2, a[1] - 10), name, font=f, fill='white')
d.rectangle([0, 990, 1536, 1024], fill='#fbf3e4'); d.text((14, 996), 'Town plan (locked, Dec 20 2026). Cameras: E storefront from the curb, E2 at an angle from the street, F from our door across the street, G our block from across.', font=f, fill='#1b4332')
im.save(out); print('wrote', out)
