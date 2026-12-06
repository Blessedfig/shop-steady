# Cut a 3 x 2 emote sheet into square icons: python3 tools/emote-cut.py <who> <sheet.png> [size]
# Writes app/art/emotes/<who>-<mood>.webp in the mood order of app/art/emotes/emotes.json.
import json, sys, os
from PIL import Image, ImageDraw
root = os.path.join(os.path.dirname(__file__), '..')
moods = json.load(open(os.path.join(root, 'app/art/emotes/emotes.json')))['moods']
who, sheet = sys.argv[1], sys.argv[2]
size = int(sys.argv[3]) if len(sys.argv) > 3 else 192
im = Image.open(sheet).convert('RGB')
W, H = im.size; cw, ch = W / 3, H / 2; side = min(cw, ch)
for n, mood in enumerate(moods):
    cx, cy = cw * (n % 3) + cw / 2, ch * (n // 3) + ch / 2
    box = tuple(round(v) for v in (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2))
    out = os.path.join(root, 'app/art/emotes', who + '-' + mood + '.webp')
    tile = im.crop(box)
    # the app shows emotes in a circle; blank everything outside it so a neighbor's elbow never peeks in
    bg = im.getpixel((2, 2)); r = tile.size[0]
    mask = Image.new('L', tile.size, 0); ImageDraw.Draw(mask).ellipse((r * .02, r * .02, r * .98, r * .98), fill=255)
    tile = Image.composite(tile, Image.new('RGB', tile.size, bg), mask)
    tile.resize((size, size), Image.LANCZOS).save(out, quality=88)
    print(out)
