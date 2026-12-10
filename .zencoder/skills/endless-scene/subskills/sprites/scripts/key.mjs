// Key a chroma-screen sheet to alpha and write its layout table (never measure a sheet by eye).
// usage: node key.mjs sheet.png keyed.png layout.json [options]
//   --key 00ff00     screen colour (default green; ff00ff magenta when the subject wears green)
//   --soft 0.08,0.22 dominance of that channel over the others where alpha goes from 1 to 0
//   --join 3         pixels: parts closer than this are one part (a hat and its pompom)
//   --min 400        pixels: smaller blobs are specks, cleared from the output
//   --names a,b,c    names in reading order (rows top to bottom, left to right); default part1, part2...
//   --grid 4x3       frames instead of parts: a regular grid, one row per name, each frame cropped on its content
//                    and aligned on its foot, so a loop does not jitter
//   --pad 4          pixels of margin around each rect (mip levels bleed neighbours otherwise)
// Layout: UV rects [u0, v0, du, dv] with v up from the bottom of the image, the foot (the mean x of the lowest
// opaque row, and that row) inside the first rect, and the pixel size.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePNG, encodePNG } from './png.mjs';

// The screen's strong channels (one for green or blue, two for magenta) against its weak ones: a pixel's dominance
// is min(strong) - max(weak). Pick a screen colour the subject does not wear (magenta for a green coat).
export function screenChannels(keyHex) {
  const k = [0, 2, 4].map((i) => parseInt(keyHex.replace('#', '').slice(i, i + 2), 16));
  const strong = [0, 1, 2].filter((c) => k[c] > 127), weak = [0, 1, 2].filter((c) => k[c] <= 127);
  if (!strong.length || !weak.length) throw new Error('key colour ' + keyHex + ': use a saturated screen colour (00ff00, 0000ff, ff00ff)');
  return { strong, weak };
}

export function key(img, { keyHex = '00ff00', soft = [0.08, 0.22] } = {}) {
  const { strong, weak } = screenChannels(keyHex), { width, height, data } = img, out = Buffer.from(data);
  for (let p = 0; p < width * height * 4; p += 4) {
    const hi = Math.min(...strong.map((c) => data[p + c])), lo = Math.max(...weak.map((c) => data[p + c])), dom = (hi - lo) / 255;
    const u = Math.min(1, Math.max(0, (dom - soft[0]) / (soft[1] - soft[0]))), a = 1 - u * u * (3 - 2 * u);
    out[p + 3] = Math.round(a * data[p + 3]);
    if (a < 1) for (const c of strong) out[p + c] = Math.min(data[p + c], Math.round(lo + Math.max(0, dom) * 255 * a)); // despill
  }
  return { width, height, data: out };
}

// Connected opaque regions (alpha > 127); regions closer than `join` px are one; blobs under `min` px are cleared.
export function components(img, { join = 3, min = 400 } = {}) {
  const { width: W, height: H, data } = img, solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) solid[i] = data[i * 4 + 3] > 127 ? 1 : 0;
  let grown = solid;
  if (join > 0) { // separable max filter: rows then columns
    const tmp = new Uint8Array(W * H); grown = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let d = -join; d <= join && !v; d++) { const xx = x + d; if (xx >= 0 && xx < W) v = solid[y * W + xx]; } tmp[y * W + x] = v; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let d = -join; d <= join && !v; d++) { const yy = y + d; if (yy >= 0 && yy < H) v = tmp[yy * W + x]; } grown[y * W + x] = v; }
  }
  const label = new Int32Array(W * H).fill(-1), queue = new Int32Array(W * H), found = [];
  for (let s = 0; s < W * H; s++) {
    if (!grown[s] || label[s] >= 0) continue;
    const id = found.length, box = { x0: W, y0: H, x1: -1, y1: -1, count: 0 };
    let head = 0, tail = 0; queue[tail++] = s; label[s] = id;
    while (head < tail) {
      const q = queue[head++], x = q % W, y = (q - x) / W;
      if (solid[q]) { box.count++; if (x < box.x0) box.x0 = x; if (x > box.x1) box.x1 = x; if (y < box.y0) box.y0 = y; if (y > box.y1) box.y1 = y; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy, n = yy * W + xx;
        if (xx >= 0 && xx < W && yy >= 0 && yy < H && grown[n] && label[n] < 0) { label[n] = id; queue[tail++] = n; }
      }
    }
    found.push(box);
  }
  for (let i = 0; i < W * H; i++) if (label[i] >= 0 && found[label[i]].count < min) data[i * 4 + 3] = 0; // specks
  const parts = found.filter((b) => b.count >= min);
  // reading order: a part joins the current row while its centre is above the row's lowest edge
  parts.sort((a, b) => a.y0 - b.y0);
  const rows = [];
  for (const p of parts) { const r = rows.at(-1); if (r && (p.y0 + p.y1) / 2 < r.bottom) { r.items.push(p); r.bottom = Math.max(r.bottom, p.y1); } else rows.push({ bottom: p.y1, items: [p] }); }
  return rows.flatMap((r) => r.items.sort((a, b) => a.x0 - b.x0));
}

// The foot: the lowest opaque row inside a box, and the mean x of its opaque pixels.
function foot(img, b) {
  const { width: W, data } = img;
  for (let y = b.y1; y >= b.y0; y--) {
    let sum = 0, n = 0;
    for (let x = b.x0; x <= b.x1; x++) if (data[(y * W + x) * 4 + 3] > 127) { sum += x; n++; }
    if (n) return [sum / n, y];
  }
  return [(b.x0 + b.x1) / 2, b.y1];
}
function contentBox(img, x0, y0, x1, y1) {
  const { width: W, data } = img, b = { x0: x1, y0: y1, x1: x0 - 1, y1: y0 - 1 };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (data[(y * W + x) * 4 + 3] > 127) {
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
  }
  return b.x1 < b.x0 ? null : b;
}
const uvRect = (img, x, y, w, h) => [x / img.width, 1 - (y + h) / img.height, w / img.width, h / img.height].map((v) => +v.toFixed(6));

export function layout(img, { names = [], grid = null, pad = 4, join = 3, min = 400 } = {}) {
  const parts = {};
  if (!grid) {
    components(img, { join, min }).forEach((b, i) => {
      const x = Math.max(0, b.x0 - pad), y = Math.max(0, b.y0 - pad), w = Math.min(img.width, b.x1 + 1 + pad) - x, h = Math.min(img.height, b.y1 + 1 + pad) - y;
      const [fx, fy] = foot(img, b);
      parts[names[i] || 'part' + (i + 1)] = { rects: [uvRect(img, x, y, w, h)], size: [w, h], foot: [+((fx + 0.5 - x) / w).toFixed(4), +((y + h - fy - 1) / h).toFixed(4)] };
    });
    return { image: [img.width, img.height], parts };
  }
  const [cols, rows] = grid, cw = Math.floor(img.width / cols), ch = Math.floor(img.height / rows);
  for (let r = 0; r < rows; r++) {
    const cells = [];
    for (let c = 0; c < cols; c++) { const b = contentBox(img, c * cw, r * ch, (c + 1) * cw - 1, (r + 1) * ch - 1); if (b) cells.push([c, b, foot(img, b)]); }
    if (!cells.length) continue;
    // one size for every frame of the row, placed so each frame's foot lands on the same point of its rect
    const left = Math.max(...cells.map(([, b, f]) => f[0] - b.x0)) + pad, right = Math.max(...cells.map(([, b, f]) => b.x1 - f[0])) + pad;
    const up = Math.max(...cells.map(([, b, f]) => f[1] - b.y0)) + pad, down = pad;
    const w = Math.ceil(left + right + 1), h = Math.ceil(up + down + 1);
    const rects = cells.map(([c, , f]) => {
      const x = Math.max(c * cw, Math.min((c + 1) * cw - w, Math.round(f[0] - left))), y = Math.max(r * ch, Math.min((r + 1) * ch - h, Math.round(f[1] - up)));
      return uvRect(img, x, y, w, h);
    });
    parts[names[r] || 'row' + (r + 1)] = { rects, size: [w, h], foot: [+((left + 0.5) / w).toFixed(4), +((down + 0.5) / h).toFixed(4)] };
  }
  return { image: [img.width, img.height], parts };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const keyHex = opt('key', '00ff00'), soft = opt('soft', '0.08,0.22').split(',').map(Number), join = +opt('join', 3), min = +opt('min', 400);
  const names = opt('names', '').split(',').filter(Boolean), g = opt('grid', null), pad = +opt('pad', 4);
  const [src, dst, json] = args;
  if (!src || !dst || !json) throw new Error('usage: node key.mjs sheet.png keyed.png layout.json [--key 00ff00] [--names a,b] [--grid 4x3]');
  const img = key(decodePNG(readFileSync(src)), { keyHex, soft });
  const table = layout(img, { names, grid: g ? g.split('x').map(Number) : null, pad, join, min });
  writeFileSync(dst, encodePNG(img));
  writeFileSync(json, JSON.stringify(table, null, 1) + '\n');
  console.log(Object.entries(table.parts).map(([n, p]) => n + ': ' + p.rects.length + ' rect(s), ' + p.size.join('x') + ' px').join('\n'));
}
