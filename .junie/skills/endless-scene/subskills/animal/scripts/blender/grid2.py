# Labelled 5 cm grid on legviews renders (white labels). python3 grid2.py outdir side
import json, sys, os
from PIL import Image, ImageDraw
out, side = sys.argv[1], sys.argv[2]
M = json.load(open(os.path.join(out, f'{side}_meta.json')))
for k, m in M.items():
    f = os.path.join(out, f'{side}_{k}.png')
    im = Image.open(f).convert('RGB'); d = ImageDraw.Draw(im)
    R, S, x0, z1, mir = m['res'], m['size'], m['x0'], m['z1'], m['mirrored']
    px = lambda x: ((x0 + S - x) if mir else (x - x0)) / S * R
    py = lambda z: (z1 - z) / S * R
    for i in range(int(S / 0.05) + 2):
        x = round(x0 + i * 0.05, 3); z = round(z1 - i * 0.05, 3)
        major = i % 2 == 0
        col = (255, 60, 60) if major else (90, 90, 90)
        X = px(x); d.line([(X, 0), (X, R)], fill=col, width=1)
        Y = py(z); d.line([(0, Y), (R, Y)], fill=col, width=1)
        if major:
            d.text((X + 2, 2), f'{x:.1f}', fill=(255, 255, 255)); d.text((2, Y + 2), f'{z:.1f}', fill=(255, 255, 255))
    im.save(f.replace('.png', '_g.png'))
print('ok')
