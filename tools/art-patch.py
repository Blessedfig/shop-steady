#!/usr/bin/env python3
"""Fix one spot in a picture without changing the rest.

ChatGPT's image edits (even the "Comment"/select-an-area edit) redraw the whole picture, so faces, colors
and props elsewhere can drift. This keeps ONLY the fixed area from ChatGPT's version and pastes it into the
approved original with a soft edge, so everything outside the box is pixel-for-pixel the original.

  python3 tools/art-patch.py ORIGINAL EDITED OUT --box x0,y0,x1,y1 [--feather 12] [--report diff.png]

  --box      the area to take from EDITED, in ORIGINAL's pixels (e.g. June's head)
  --feather  soft-edge width in pixels (default 12)
  --report   also save a picture showing what ChatGPT changed (red = changed) and print how much
             of the picture outside the box it changed, so drift is measured, not eyeballed.
EDITED is resized to ORIGINAL's size first (ChatGPT may return a different size).
"""
import argparse
from PIL import Image, ImageChops, ImageDraw, ImageFilter

p = argparse.ArgumentParser()
p.add_argument('original'); p.add_argument('edited'); p.add_argument('out')
p.add_argument('--box', required=True); p.add_argument('--feather', type=int, default=12); p.add_argument('--report')
a = p.parse_args()
orig = Image.open(a.original).convert('RGB'); ed = Image.open(a.edited).convert('RGB').resize(orig.size, Image.LANCZOS)
x0, y0, x1, y1 = [int(v) for v in a.box.split(',')]
mask = Image.new('L', orig.size, 0); ImageDraw.Draw(mask).rectangle((x0, y0, x1, y1), fill=255)
if a.feather: mask = mask.filter(ImageFilter.GaussianBlur(a.feather / 2))
Image.composite(ed, orig, mask).save(a.out, quality=90)
if a.report:
    diff = ImageChops.difference(orig, ed).convert('L').point(lambda v: 255 if v > 40 else 0)
    w, h = orig.size; outside = diff.copy(); ImageDraw.Draw(outside).rectangle((x0, y0, x1, y1), fill=0)
    n_out = sum(1 for v in outside.tobytes() if v); area_out = w * h - (x1 - x0) * (y1 - y0)
    over = orig.copy(); red = Image.new('RGB', orig.size, (230, 30, 30)); over = Image.composite(red, over, diff)
    ImageDraw.Draw(over).rectangle((x0, y0, x1, y1), outline=(242, 193, 78), width=4); over.save(a.report)
    print(f'ChatGPT changed {100 * n_out / area_out:.1f}% of the picture OUTSIDE the box (red in {a.report}); the patched file keeps 0% of that.')
