"""Offline preview of a prop: front, side, top and three-quarter views of <out>/meshes.json, z-buffered and shaded,
at S px per metre. With a reference image, one view is drawn at the reference's own mapping and blended over it, so
the parts are fitted before anything is sent to Spline. Look at the top and three-quarter views too: elevations miss
plan-view faults (a roof whose corners leave the walls uncovered, a shelf that does not reach the back).
python3 scripts/preview.py <out> [--scale PX_PER_M] [--ref ref.png --view front|side --origin X,Y --ref-scale PX_PER_M]
                                 [--crop x0,y0,x1,y1 --zoom 3]
  front: seen from +z (x to the right); side: seen from +x (-z to the right). --origin: the pixel of the prop's
  origin (on the ground, under its middle) in the reference; --ref-scale: the reference's pixels per metre, measured
  on a known size (a door 2.0 m, a seat 0.45 m, a step 0.17 m).
Writes <out>/preview.png and, with --ref, <out>/overlay.png (blend | reference) and the crops."""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw


def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def draw(meshes, img, origin, right, up, depth, S):
    H, W = img.shape[:2]
    zbuf = np.full((H, W), -1e9, np.float32)
    r, u, d = (np.array(v, float) for v in (right, up, depth))
    light = 0.35 * r + 0.8 * u + 0.5 * d
    light /= np.linalg.norm(light)
    for m in meshes:
        V = np.array(m['verts'], np.float32).reshape(-1, 3); I = np.array(m['idx'], np.int32).reshape(-1, 3)
        col = np.array([int((m.get('color') or '#ff00ff')[k:k + 2], 16) for k in (1, 3, 5)], float)
        sx, sy, sz = origin[0] + V @ r * S, origin[1] - V @ u * S, V @ d
        P = V[I]; nrm = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1), 1e-12)[:, None]
        shade = 0.35 + 0.65 * np.abs(nrm @ light)
        for t, (a, b, c) in enumerate(I):
            xs, ys = (sx[a], sx[b], sx[c]), (sy[a], sy[b], sy[c])
            x0, x1, y0, y1 = max(0, int(min(xs))), min(W - 1, int(max(xs)) + 1), max(0, int(min(ys))), min(H - 1, int(max(ys)) + 1)
            den = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
            if x0 > x1 or y0 > y1:
                continue
            if abs(den) < 1e-9:  # a sliver seen edge on (a wire, a thin plate): plot its vertices
                for q in (a, b, c):
                    xi, yi = int(sx[q]), int(sy[q])
                    if 0 <= xi < W and 0 <= yi < H and sz[q] > zbuf[yi, xi]:
                        zbuf[yi, xi] = sz[q]; img[yi, xi] = np.clip(col * shade[t], 0, 255)
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            w0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / den
            w1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / den
            w2 = 1 - w0 - w1
            z = w0 * sz[a] + w1 * sz[b] + w2 * sz[c]
            zb = zbuf[y0:y1 + 1, x0:x1 + 1]
            hit = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4) & (z > zb)
            zb[hit] = z[hit]
            img[y0:y1 + 1, x0:x1 + 1][hit] = np.clip(col * shade[t], 0, 255)


VIEWS = {  # right, up, depth (toward the viewer)
    'front': ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
    'side': ((0, 0, -1), (0, 1, 0), (1, 0, 0)),
    'top': ((1, 0, 0), (0, 0, -1), (0, 1, 0)),
}


def three_quarter(yaw=35, pitch=20):
    a, b = math.radians(yaw), math.radians(pitch)
    d = np.array([math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b)])
    r = np.array([math.cos(a), 0, -math.sin(a)]); u = np.cross(d, r)
    return tuple(r), tuple(u), tuple(d)


def extent(meshes, right, up):
    P = np.vstack([np.array(m['verts']).reshape(-1, 3) for m in meshes])
    x, y = P @ np.array(right, float), P @ np.array(up, float)
    return x.min(), x.max(), y.min(), y.max()


def main():
    if len(sys.argv) < 2 or sys.argv[1].startswith('--'):
        sys.exit(__doc__)
    out = sys.argv[1]
    meshes = json.load(open(os.path.join(out, 'meshes.json')))
    S = float(arg('--scale', 160)); pad = int(0.15 * S) + 10
    tiles = []
    for name, (r, u, d) in list(VIEWS.items()) + [('three-quarter', three_quarter())]:
        x0, x1, y0, y1 = extent(meshes, r, u)
        img = np.full((int((y1 - y0) * S) + 2 * pad, int((x1 - x0) * S) + 2 * pad, 3), 206, np.uint8)
        draw(meshes, img, (pad - x0 * S, pad + y1 * S), r, u, d, S)
        tile = Image.fromarray(img); ImageDraw.Draw(tile).text((6, 4), name, fill=(60, 60, 60)); tiles.append(tile)
    w, h = sum(t.width for t in tiles), max(t.height for t in tiles)
    sheet = Image.new('RGB', (w, h), (206, 206, 206)); x = 0
    for t in tiles:
        sheet.paste(t, (x, h - t.height)); x += t.width
    sheet.save(os.path.join(out, 'preview.png'))
    print('wrote', os.path.join(out, 'preview.png'), sheet.size)
    ref = arg('--ref')
    if ref:
        R = Image.open(ref).convert('RGB'); ox, oy = [float(v) for v in arg('--origin').split(',')]
        r, u, d = VIEWS[arg('--view', 'front')]
        model = np.full((R.height, R.width, 3), 206, np.uint8)
        draw(meshes, model, (ox, oy), r, u, d, float(arg('--ref-scale', S)))
        blend = Image.blend(R, Image.fromarray(model), 0.5)
        pair = Image.new('RGB', (R.width * 2, R.height)); pair.paste(blend, (0, 0)); pair.paste(R, (R.width, 0))
        pair.save(os.path.join(out, 'overlay.png')); print('wrote', os.path.join(out, 'overlay.png'))
        if arg('--crop'):
            x0, y0, x1, y1 = [int(v) for v in arg('--crop').split(',')]; k = int(arg('--zoom', 3))
            for nm, im in (('crop-blend', blend), ('crop-ref', R)):
                im.crop((x0, y0, x1, y1)).resize(((x1 - x0) * k, (y1 - y0) * k), Image.LANCZOS).save(os.path.join(out, nm + '.png'))


main()
