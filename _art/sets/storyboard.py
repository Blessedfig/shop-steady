#!/usr/bin/env python3
"""Storyboard frames for the comic stills (Christian, Dec 4 2026).

Each frame = the floor plan seen from above with who stands where, which way they face and what they hold,
plus the camera and its field of view; and a rough thumbnail: the empty set picture for that camera with
where each person stands. The frame image is attached to the ChatGPT prompt next to the cast lineup.

Run: python3 storyboard.py storyboards.json out_dir
"""
import json, math, sys, os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
F = lambda n, b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if b else ''), n)

# Each set: its plan picture, where the map's (0,0) sits in it, the crop to show, and the fixed cameras
# (position, looking-at point, field of view) in map units.
SETS = {
  'shop': {'plan': 'store-plan.png', 'origin': (160, 130), 'crop': (150, 95, 775, 960),
           'cams': {'A': ((155, 500), (230, 0), 64), 'B': ((470, 130), (150, 480), 60), 'C': ((120, 110), (480, 130), 62),
                    'D': ((310, 580), (310, 790), 80), 'E': ((300, -110), (300, 100), 70)},
           'crops': {'E': (150, 0, 775, 960)}},
  'den':  {'plan': 'den-plan.png', 'origin': (120, 130), 'crop': (100, 110, 780, 750),
           'cams': {'A': ((320, 560), (320, 0), 66), 'B': ((40, 330), (640, 200), 62), 'C': ((600, 320), (0, 330), 62)}},
  # Roscoe's office: plan cut from brief-roscoe.png (Dec 5); map (0,0) = inside top-left of the room.
  'roscoe': {'plan': 'roscoe-plan.png', 'origin': (25, 55), 'crop': (0, 0, 430, 500),
             'cams': {'A': ((195, 390), (195, 0), 66)}},
  # Margot's office: plan cut from brief-margot.png (Dec 5); map (0,0) = inside top-left of the room.
  'margot': {'plan': 'margot-plan.png', 'origin': (25, 55), 'crop': (0, 0, 430, 500),
             'cams': {'A': ((195, 390), (195, 0), 66)}},
}
COL = {'walt': '#b4553b', 'sam': '#3f7a4a', 'june': '#d1a21a', 'margot': '#2f5a43', 'augustus': '#22305a', 'roscoe': '#8a5a1a', 'carrier': '#5a6470', 'customer': '#6a4a7a'}

def unit(v):
    l = math.hypot(*v) or 1; return (v[0]/l, v[1]/l)

def project(cam, p, W, H):
    (cx, cy), (tx, ty), fov = cam
    d = unit((tx-cx, ty-cy)); r = (-d[1], d[0])
    v = (p[0]-cx, p[1]-cy); depth = v[0]*d[0] + v[1]*d[1]; lat = v[0]*r[0] + v[1]*r[1]
    if depth <= 5: return None
    f = (W/2) / math.tan(math.radians(fov/2))
    x = W/2 + lat/depth*f
    horizon = H*0.42; y = horizon + (H*0.62) * (120/depth)
    return x, min(y, H-8), depth

def frame(fr, out):
    S = SETS[fr['set']]; cam = S['cams'][fr['cam']]
    plan = Image.open(os.path.join(HERE, S['plan'])).convert('RGB'); d = ImageDraw.Draw(plan, 'RGBA')
    ox, oy = S['origin']; P = lambda x, y: (ox+x, oy+y)
    # camera and its view cone
    (cx, cy), (tx, ty), fov = cam; dv = unit((tx-cx, ty-cy)); a = math.atan2(dv[1], dv[0]); L = 900
    cone = [P(cx, cy), P(cx+L*math.cos(a-math.radians(fov/2)), cy+L*math.sin(a-math.radians(fov/2))), P(cx+L*math.cos(a+math.radians(fov/2)), cy+L*math.sin(a+math.radians(fov/2)))]
    d.polygon(cone, fill=(180, 85, 59, 40)); d.ellipse([P(cx-14, cy-14), P(cx+14, cy+14)], fill='#b4553b'); d.text(P(cx-6, cy-9), fr['cam'], fill='white', font=F(16, True))
    # people: dot, facing arrow, initial, what they do
    for w in fr['who']:
        x, y = w['at']; c = COL.get(w['name'], '#444444'); fa = math.radians(w.get('face', 0))
        d.line([P(x, y), P(x+34*math.cos(fa), y+34*math.sin(fa))], fill=c, width=5)
        d.ellipse([P(x-16, y-16), P(x+16, y+16)], fill=c, outline='white', width=2)
        d.text(P(x-6, y-10), w['name'][0].upper(), fill='white', font=F(17, True))
        d.text(P(x+20, y+12), w['name'].capitalize(), fill=c, font=F(13, True))
    for pr in fr.get('props', []):
        x, y = pr['at']; d.rectangle([P(x-8, y-8), P(x+8, y+8)], outline='#b4553b', width=3); d.text(P(x+12, y-8), pr['t'], fill='#b4553b', font=F(12, True))
    plan = plan.crop(S.get('crops', {}).get(fr['cam'], S['crop'])); plan = plan.resize((int(plan.width*720/plan.height), 720))
    # thumbnail on the empty set for this camera
    th = Image.open(os.path.join(HERE, 'set-%s-%s.webp' % (fr['set'], fr['cam']))).convert('RGB').resize((1080, 720)); t = ImageDraw.Draw(th, 'RGBA')
    for w in sorted(fr['who'], key=lambda w: w.get('screen', [0, 0])[1]):
        if 'screen' in w:   # the storyboard artist's own placement: [x, feet y, height] as fractions of the frame
            sx, sy, sh = w['screen']; x, y, hgt = sx*1080, sy*720, sh*720
        else:
            pr = project(cam, w['at'], 1080, 720)
            if not pr: continue
            x, y, dep = pr; hgt = min(560, 300*120/dep*1.9) * (0.62 if w.get('pose') == 'sit' else 1)
        wid = hgt*0.36; c = COL.get(w['name'], '#444444')
        t.rounded_rectangle([x-wid/2, y-hgt, x+wid/2, y], radius=int(wid/2), fill=c+'66', outline='white', width=4)
        t.text((x-wid/2+4, y-hgt+6), w['name'].capitalize(), fill='white', font=F(20, True))
    W = plan.width + 1080 + 30; out_im = Image.new('RGB', (W, 720+70+42*len(fr['who'])), '#f6efe2'); out_im.paste(plan, (0, 0)); out_im.paste(th, (plan.width+30, 0))
    o = ImageDraw.Draw(out_im)
    o.text((10, 732), '%s  ·  camera %s  ·  %s%s' % (fr['id'], fr['cam'], fr.get('title', ''), ('  ·  ' + fr['when']) if fr.get('when') else ''), fill='#2f3a30', font=F(24, True))
    y = 772
    for w in fr['who']:
        o.text((10, y), '%s: %s' % (w['name'].capitalize(), w['does']), fill=COL.get(w['name'], '#333'), font=F(17, True)); y += 22
        if w.get('feel'): o.text((30, y), 'feel: ' + w['feel'], fill=COL.get(w['name'], '#333'), font=F(15)); y += 20
    out_im.save(os.path.join(out, fr['id'] + '.png'))
    return out_im

if __name__ == '__main__':
    data = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    for fr in data['frames']: frame(fr, out); print('drew', fr['id'])
