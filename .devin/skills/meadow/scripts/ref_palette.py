# The colours of a reference image, measured (not guessed): the dominant colours (k-means) of the whole image or of a
# box, optionally without a plain background (an asset sheet's). Use it on each region that matters: the meadow near
# and far, the path, the sky near the horizon, each plant of a sheet (its petals, its centre, its leaves).
# usage: python3 ref_palette.py image.png [x0 y0 x1 y1] [--k 5] [--bg #e8e2e1]
import sys
import numpy as np
from PIL import Image
a = sys.argv[1:]; k = 5; bg = None
if '--k' in a: i = a.index('--k'); k = int(a[i + 1]); del a[i:i + 2]
if '--bg' in a: i = a.index('--bg'); h = a[i + 1].lstrip('#'); bg = np.array([int(h[j:j + 2], 16) for j in (0, 2, 4)]); del a[i:i + 2]
img = np.asarray(Image.open(a[0]).convert('RGB')).astype(float)
if len(a) >= 5: x0, y0, x1, y1 = map(int, a[1:5]); img = img[y0:y1, x0:x1]
px = img.reshape(-1, 3)
if bg is not None: px = px[np.abs(px - bg).sum(1) > 60]
px = px[:: max(1, len(px) // 40000)]
rng = np.random.default_rng(1); c = px[rng.choice(len(px), k, replace=False)]
for _ in range(15):
    l = ((px[:, None] - c[None]) ** 2).sum(2).argmin(1)
    c = np.array([px[l == i].mean(0) if (l == i).any() else c[i] for i in range(k)])
share = np.bincount(l, minlength=k) / len(px)
med = np.median(px, 0)
print('median #%02x%02x%02x' % tuple(int(v) for v in med), f'({len(px)} px)')
for i in np.argsort(-share): print('  #%02x%02x%02x  %4.0f %%' % (*(int(v) for v in c[i]), 100 * share[i]))
