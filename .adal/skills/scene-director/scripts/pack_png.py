"""Size and compress a texture PNG for the scene: resolution from how big it is seen, then the smallest encoding
that still looks the same.
Usage: python3 pack_png.py in.png out.png --world M --near D [--fov 50] [--screen 1920] [--repeat N] [--max-err 2.5]
  --world  metres the whole image spans in the scene (a tile: metres per tile; an atlas: metres of the largest
           cell x cells across, e.g. 4 cells of 3 m -> 12)
  --near   closest distance the camera sees it at, in metres (the chase camera to the nearest trunk, not 0)
  --fov    horizontal field of view in degrees; --screen  delivery width in pixels
  --repeat cells or tiles across the image (only for the report)
Size: pixels the image covers on screen at --near (x 1.25 for filtering), to the nearest power of two, never above
the source. Encoding: tries the truecolour PNG and 256-colour palettes (median cut for opaque images, octree with
alpha), dithered; keeps the smallest whose error stays under --max-err levels (mean, after a 3x3 blur, opaque pixels
only: dithering noise is not counted) and under 4x that at the 99th percentile."""
import io, math, sys
import numpy as np
from PIL import Image, ImageFilter

a = sys.argv[1:]
def opt(k, d):
    return float(a[a.index(k) + 1]) if k in a else d
src, dst = a[0], a[1]
world, near = opt('--world', 0), opt('--near', 0)
fov, screen, max_err = opt('--fov', 50), opt('--screen', 1920), opt('--max-err', 2.5)
assert world > 0 and near > 0, '--world and --near are required (metres)'

im = Image.open(src); im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
alpha = im.mode == 'RGBA' and np.asarray(im)[..., 3].min() < 255
if not alpha: im = im.convert('RGB')
W, H = im.size
on_screen = world / (2 * near * math.tan(math.radians(fov) / 2)) * screen * 1.25
target = min(W, 2 ** round(math.log2(max(on_screen, 64))))  # nearest power of two: the 1.25 already pads
if target < W: im = im.resize((target, round(H * target / W)), Image.LANCZOS)

def enc(img):
    b = io.BytesIO(); img.save(b, 'PNG', optimize=True); return b.getvalue()
def err(img):
    x = np.asarray(img.convert(im.mode).filter(ImageFilter.BoxBlur(1))).astype(np.float32)
    y = np.asarray(im.filter(ImageFilter.BoxBlur(1))).astype(np.float32)
    m = (np.asarray(im)[..., 3] > 127) if alpha else np.ones(x.shape[:2], bool)
    d = np.abs(x[..., :3] - y[..., :3]).mean(-1)[m]
    if alpha: d = np.maximum(d, np.abs(x[..., 3] - y[..., 3])[m])
    return float(d.mean()), float(np.percentile(d, 99))

cands = [('truecolour', im)]
for n in (256, 128):
    meth = Image.Quantize.FASTOCTREE if alpha else Image.Quantize.MEDIANCUT
    cands.append(('palette %d' % n, im.quantize(n, method=meth, dither=Image.Dither.FLOYDSTEINBERG)))
rows = []
for name, img in cands:
    data = enc(img); e = (0.0, 0.0) if name == 'truecolour' else err(img)
    rows.append((len(data), name, e, data))
ok = [r for r in rows if r[2][0] <= max_err and r[2][1] <= 4 * max_err]
size, name, e, data = min(ok)
open(dst, 'wb').write(data)
for r in sorted(rows):
    print('  %-11s %5d KB  err mean %.2f p99 %.1f%s' % (r[1], r[0] // 1024, r[2][0], r[2][1], '  <- kept' if r[1] == name else ''))
rep = opt('--repeat', 1)
print('%s: %dx%d -> %dx%d (%.0f px on screen at %g m%s), %s, %d KB (source %d KB)' % (
    dst.split('/')[-1], W, H, im.size[0], im.size[1], on_screen, near,
    ', %.0f px per cell' % (im.size[0] / rep) if rep > 1 else '', name, size // 1024,
    len(open(src, 'rb').read()) // 1024))
