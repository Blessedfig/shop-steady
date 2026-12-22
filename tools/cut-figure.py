"""Cut a character off its flat background and save it as a see-through webp for app/art/cast.
   python3 tools/cut-figure.py picture.png app/art/cast/margot-ask.webp
The picture must have one flat background color ("cutout" setting in app/art/guides/prompts.json). Everything of that color
that touches the edge is cleared, plus closed gaps of it (inside a curl, between arm and body). Needs Pillow, numpy, scipy."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, out = sys.argv[1:3]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
bg = np.median(np.concatenate([im[:12].reshape(-1, 3), im[:200, :12].reshape(-1, 3), im[:200, -12:].reshape(-1, 3)]), axis=0)
dist = np.sqrt(((im - bg) ** 2).sum(2))
near = dist < 58
lab, n = nd.label(near)
size = nd.sum(near, lab, range(1, n + 1))
edge = set(np.unique(np.concatenate([lab[0], lab[:, 0], lab[:, -1], lab[-1]]))) - {0}
back = np.isin(lab, [i + 1 for i in range(n) if (i + 1) in edge or size[i] > 5])
# soft edge: within 2 px of the background, how far the color has moved from it is how solid the pixel is
rim = nd.binary_dilation(back, iterations=2) & ~back
alpha = np.where(back, 0, 1).astype(np.float32)
alpha[rim] = np.clip(dist[rim] / 150, 0, 1)
a = np.maximum(alpha, .02)[..., None]
rgb = np.where(rim[..., None], np.clip((im - bg * (1 - a)) / a, 0, 255), im)   # take the background color back out of the rim
res = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')
l, t, r, b = res.getbbox()
res = res.crop((l, t, r, res.height)); res.thumbnail((900, 900), Image.LANCZOS)
res.save(out, quality=86, method=6)
print(out, res.size)
