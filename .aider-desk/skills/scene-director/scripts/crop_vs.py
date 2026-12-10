"""crop_vs.py <capture> <target> <out.png>

Centre-crops an editor capture to the target image's aspect (the editor panel is rarely the reference's shape),
resizes it to the target's size, saves <out.png>, and writes <out>_vs.png: target left, capture right, for the
dream-loop judge. Needs Pillow."""
import sys
from PIL import Image

cap_path, target_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
t = Image.open(target_path).convert('RGB')
tw, th = t.size
im = Image.open(cap_path).convert('RGB')
w, h = im.size
if w / h > tw / th:  # capture wider than the target: crop the sides
    cw = round(h * tw / th)
    box = ((w - cw) // 2, 0, (w - cw) // 2 + cw, h)
else:  # capture taller: crop top and bottom
    ch = round(w * th / tw)
    box = (0, (h - ch) // 2, w, (h - ch) // 2 + ch)
c = im.crop(box).resize((tw, th), Image.LANCZOS)
c.save(out)
gap = 20
s = Image.new('RGB', (2 * tw + gap, th), (30, 30, 30))
s.paste(t, (0, 0))
s.paste(c, (tw + gap, 0))
vs = out[:-4] + '_vs.png' if out.lower().endswith('.png') else out + '_vs.png'
s.save(vs)
print(out, vs, c.size, 'crop', box)
