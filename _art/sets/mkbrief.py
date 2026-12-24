#!/usr/bin/env python3
"""Two attachments for a redraw: brief-<id>-a.png (cast lineup + empty set for the camera) and brief-<id>-b.png (storyboard).
Run: python3 mkbrief.py storyboards.json id [id...]"""
import json, sys, os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(sys.argv[1])); want = set(sys.argv[2:])
lineup = Image.open(os.path.join(HERE, '..', '..', 'app', 'art', 'guides', 'ref-lineup.png')).convert('RGB')
for fr in data['frames']:
    if fr['id'] not in want: continue
    st = Image.open(os.path.join(HERE, 'set-%s-%s.webp' % (fr['set'], fr['cam']))).convert('RGB').resize((1020, 680))
    a = Image.new('RGB', (2064, 680), 'white'); a.paste(lineup.resize((1024, 680)), (0, 0)); a.paste(st, (1044, 0))
    a.save(os.path.join(HERE, 'brief-%s-a.png' % fr['id']))
    Image.open(os.path.join(HERE, 'storyboards', fr['id'] + '.webp')).save(os.path.join(HERE, 'brief-%s-b.png' % fr['id']))
    print('brief', fr['id'])
