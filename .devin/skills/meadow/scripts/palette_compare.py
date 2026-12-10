# Compare a capture with a reference by measured colour: land (below the horizon row) and sky (above), each as median
# HLS and a few dominant colours (k-means). usage: palette_compare.py ref.png ref_horizon_frac capture.jpg cap_horizon_frac
import sys, colorsys
import numpy as np
from PIL import Image
def load(p, hf):
    a = np.asarray(Image.open(p).convert('RGB').resize((480, 270))).astype(float) / 255
    h = int(a.shape[0] * hf); return a[:h].reshape(-1, 3), a[h:].reshape(-1, 3)
def stats(px):
    hls = np.array([colorsys.rgb_to_hls(*p) for p in px[::7]])
    return np.median(hls, 0)
def kmeans(px, k=5, it=12):
    rng = np.random.default_rng(1); c = px[rng.choice(len(px), k, replace=False)]
    for _ in range(it):
        d = ((px[:, None] - c[None]) ** 2).sum(2); l = d.argmin(1)
        c = np.array([px[l == i].mean(0) if (l == i).any() else c[i] for i in range(k)])
    share = np.bincount(l, minlength=k) / len(px); o = np.argsort(-share)
    return [('#%02x%02x%02x' % tuple(int(v * 255) for v in c[i]), round(float(share[i]), 2)) for i in o]
for p, hf in ((sys.argv[1], float(sys.argv[2])), (sys.argv[3], float(sys.argv[4]))):
    sky, land = load(p, hf)
    for nm, px in (('sky', sky), ('land', land)):
        h, l, s = stats(px)
        print(f"{p.split('/')[-1][:24]:24s} {nm:4s} hue {h*360:5.0f}  light {l:.2f}  sat {s:.2f}  ", ' '.join(f'{c}:{w}' for c, w in kmeans(px)))
