# Cut a 5 x 3 painted icon sheet into square icons: python3 tools/icon-cut.py a|b <sheet.png> [size]
# Finds each drawing by the gaps of plain background between them (not a fixed grid, since the generator
# never spaces them evenly), pads it square on the sheet's own cream, and writes app/art/icons/<id>.webp
# in the order of app/art/icons/icons.json, with the background made see-through. Check every icon by eye afterwards.
import json, sys, os
from PIL import Image, ImageChops, ImageFilter, ImageDraw
import numpy as np
from collections import deque
root = os.path.join(os.path.dirname(__file__), '..')
conf = json.load(open(os.path.join(root, 'app/art/icons/icons.json'))); sheets = conf['sheets']; erase = conf.get('erase_left', {})
which, sheet = sys.argv[1], sys.argv[2]
size = int(sys.argv[3]) if len(sys.argv) > 3 else 128
im = Image.open(sheet).convert('RGB')
a = np.asarray(im).astype(int)
H, W, _ = a.shape
m = 0.06  # skip the sheet's outer margin and any viewer border
bg = np.median(a[int(H*.02):int(H*.04), int(W*.3):int(W*.7)].reshape(-1, 3), axis=0)
ink = (np.abs(a - bg).sum(axis=2) > 60)
ink[:int(H*.015)] = False; ink[-int(H*.015):] = False; ink[:, :int(W*.015)] = False; ink[:, -int(W*.015):] = False

def bands(profile, n, length):
    """Split 0..length into n bands at the n-1 emptiest cuts near the even split points."""
    cuts = []
    for k in range(1, n):
        c = int(length * k / n); w = int(length / n * .35)
        lo, hi = c - w, c + w
        cuts.append(lo + int(np.argmin(profile[lo:hi])))
    edges = [0] + cuts + [length]
    return list(zip(edges[:-1], edges[1:]))

rows = bands(ink.sum(axis=1), 3, H)
keys = [k for k, _ in sheets[which]]
n = 0
for (y0, y1) in rows:
    cols = bands(ink[y0:y1].sum(axis=0), 5, W)
    for (x0, x1) in cols:
        sub = ink[y0:y1, x0:x1]
        ys, xs = np.nonzero(sub)
        if len(xs) == 0: print('empty cell', keys[n]); n += 1; continue
        bx0, bx1, by0, by1 = x0 + xs.min(), x0 + xs.max(), y0 + ys.min(), y0 + ys.max()
        side = int(max(bx1 - bx0, by1 - by0) * 1.12)
        cx, cy = (bx0 + bx1) // 2, (by0 + by1) // 2
        tile = Image.new('RGB', (side, side), tuple(int(v) for v in bg))
        crop = im.crop((bx0, by0, bx1 + 1, by1 + 1))
        tile.paste(crop, ((side - crop.width) // 2, (side - crop.height) // 2))
        out = os.path.join(root, 'app/art/icons', keys[n] + '.webp')
        # see-through background: only the cream reached from the edges (paper inside a drawing stays)
        t = np.asarray(tile).astype(int)
        near = np.abs(t - bg).sum(axis=2) < 70
        outside = np.zeros(near.shape, bool); Sz = near.shape[0]
        todo = deque((y, x) for q in range(Sz) for (y, x) in ((q, 0), (q, Sz - 1), (0, q), (Sz - 1, q)) if near[y, x])
        while todo:
            y, x = todo.popleft()
            if outside[y, x] or not near[y, x]: continue
            outside[y, x] = True
            for yy, xx in ((y+1, x), (y-1, x), (y, x+1), (y, x-1)):
                if 0 <= yy < Sz and 0 <= xx < Sz and not outside[yy, xx] and near[yy, xx]: todo.append((yy, xx))
        # drop small islands at the edge (a corner of the next drawing that slipped into the box); rays and sparks stay
        solid = ~outside; seen = np.zeros(solid.shape, bool); parts = []
        for y0_, x0_ in zip(*np.nonzero(solid)):
            if seen[y0_, x0_]: continue
            comp = []; q = deque([(y0_, x0_)]); seen[y0_, x0_] = True
            while q:
                y, x = q.popleft(); comp.append((y, x))
                for yy, xx in ((y+1, x), (y-1, x), (y, x+1), (y, x-1)):
                    if 0 <= yy < Sz and 0 <= xx < Sz and solid[yy, xx] and not seen[yy, xx]: seen[yy, xx] = True; q.append((yy, xx))
            parts.append(comp)
        total = sum(len(c) for c in parts)
        for c in parts:
            edge = any(y in (0, Sz - 1) or x in (0, Sz - 1) or y < 3 or x < 3 or y > Sz - 4 or x > Sz - 4 for y, x in c)
            if edge and len(c) < total * .1:
                ys_, xs_ = zip(*c); outside[list(ys_), list(xs_)] = True
        if keys[n] in erase: outside[:, :int(Sz * erase[keys[n]])] = True
        alpha = Image.fromarray(np.where(outside, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2))
        tile = tile.convert('RGBA'); tile.putalpha(alpha)
        tile.resize((size, size), Image.LANCZOS).save(out, quality=88)
        print(out); n += 1
