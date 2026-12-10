// Offline check of the sprite tools: the PNG codec (every row filter), keying, parts in reading order, specks
// cleared, rects and feet, frame rows aligned on the foot. A synthetic sheet, no files needed.
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { decodePNG, encodePNG } from './png.mjs';
import { components, key, layout } from './key.mjs';

const W = 320, H = 200, img = { width: W, height: H, data: Buffer.alloc(W * H * 4) };
const fill = (x0, y0, w, h, rgb) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) img.data.set([...rgb, 255], (y * W + x) * 4); };
fill(0, 0, W, H, [40, 200, 60]);                       // a shaded green screen, not pure green
fill(20, 30, 50, 80, [200, 60, 50]);                     // part 1 (top row, left)
fill(120, 40, 60, 60, [230, 220, 200]);                  // part 2 (top row, right)
fill(40, 140, 90, 40, [70, 50, 160]);                    // part 3 (second row)
fill(250, 170, 3, 3, [255, 255, 255]);                   // a speck

// 1. Codec: encode, then decode the same pixels; and a file using all five row filters decodes too.
const noisy = { width: W, height: H, data: Buffer.alloc(W * H * 4) };
let seed = 7; const rnd = () => ((seed = (1664525 * seed + 1013904223) >>> 0) >>> 24);
for (let i = 0; i < W * H; i++) noisy.data.set([rnd(), rnd(), rnd(), 255], i * 4);
const back = decodePNG(encodePNG(img, 3));
assert(back.width === W && back.height === H && back.data.equals(img.data), 'PNG round trip');
{
  const bpp = 3, stride = W * bpp, raw = [];
  const px = (x, y, c) => (x < 0 || y < 0 ? 0 : noisy.data[(y * W + x) * 4 + c]);
  for (let y = 0; y < H; y++) {
    const f = y % 5; raw.push(f);
    for (let x = 0; x < W; x++) for (let c = 0; c < bpp; c++) {
      const v = px(x, y, c), a = px(x - 1, y, c), b = px(x, y - 1, c), d = px(x - 1, y - 1, c);
      const q = a + b - d, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - d);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : d][f];
      raw.push((v - pred) & 255);
    }
  }
  const good = encodePNG(noisy, 3), ihdrEnd = 8 + 25;
  const idat = deflateSync(Buffer.from(raw)), len = Buffer.alloc(4); len.writeUInt32BE(idat.length);
  const crcOf = (b) => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; } const o = Buffer.alloc(4); o.writeUInt32BE((c ^ -1) >>> 0); return o; };
  const body = Buffer.concat([Buffer.from('IDAT'), idat]);
  const file = Buffer.concat([good.subarray(0, ihdrEnd), len, body, crcOf(body), good.subarray(good.length - 12)]);
  assert(decodePNG(file).data.equals(noisy.data), 'PNG filters 0 to 4');
}

// 2. Keying: the screen goes to alpha 0, the parts stay opaque, the green spill is pulled down.
const keyed = key(img);
const alpha = (x, y) => keyed.data[(y * W + x) * 4 + 3];
assert(alpha(5, 5) === 0 && alpha(300, 10) === 0, 'the green screen is keyed out');
assert(alpha(40, 60) === 255 && alpha(150, 70) === 255 && alpha(80, 160) === 255, 'parts stay opaque');

// magenta screen: a green coat stays, the magenta goes
{
  const m = { width: 40, height: 20, data: Buffer.alloc(40 * 20 * 4) };
  for (let i = 0; i < 40 * 20; i++) m.data.set(i % 40 < 20 ? [235, 30, 225, 255] : [40, 170, 60, 255], i * 4);
  const k = key(m, { keyHex: 'ff00ff' });
  assert(k.data[3] === 0 && k.data[30 * 4 + 3] === 255, 'magenta keyed out, green kept');
  assert.throws(() => key(m, { keyHex: '808080' }), /saturated/, 'a grey key is refused');
}

// 3. Parts in reading order, the speck cleared, rects in UV with v up, the foot at the bottom centre.
const lay = layout(keyed, { names: ['Red', 'Cream', 'Blue'], pad: 2, min: 50 });
assert.deepEqual(Object.keys(lay.parts), ['Red', 'Cream', 'Blue'], 'reading order: rows top to bottom, then left to right');
assert(Math.abs(lay.parts.Cream.rects[0][0] - 118 / W) < 1e-6 && Math.abs(lay.parts.Blue.rects[0][0] - 38 / W) < 1e-6, 'each name on its own part');
assert(alpha(251, 171) === 0, 'specks under --min are cleared from the output');
const red = lay.parts.Red;
assert.deepEqual(red.size, [54, 84], 'rect = part + 2 px padding');
assert(Math.abs(red.rects[0][0] - 18 / W) < 1e-6 && Math.abs(red.rects[0][1] - (1 - (28 + 84) / H)) < 1e-6, 'UV rect, v up from the bottom');
assert(Math.abs(red.foot[0] - 0.5) < 0.02 && red.foot[1] < 0.05, 'the foot sits at the bottom centre');
assert.equal(components(key(img), { min: 50, join: 0 }).length, 3, 'three parts without joining');
// two parts 2 px apart: one part with --join 3, two with --join 0
{
  const pair = { width: 100, height: 40, data: Buffer.alloc(100 * 40 * 4) };
  for (let i = 0; i < 100 * 40; i++) pair.data.set([40, 200, 60, 255], i * 4);
  for (let y = 10; y < 30; y++) for (const x0 of [20, 42]) for (let x = x0; x < x0 + 20; x++) pair.data.set([200, 60, 50, 255], (y * 100 + x) * 4);
  assert.equal(components(key(pair), { min: 50, join: 3 }).length, 1, 'a 2 px gap with join 3 is one part');
  assert.equal(components(key(pair), { min: 50, join: 0 }).length, 2, 'join 0 keeps them apart');
}

// 4. Frame rows: four frames whose subject moves inside its cell come out the same size, aligned on the foot.
const G = { width: 400, height: 100, data: Buffer.alloc(400 * 100 * 4) };
for (let i = 0; i < 400 * 100; i++) G.data.set([40, 200, 60, 255], i * 4);
for (let c = 0; c < 4; c++) for (let y = 20; y < 90; y++) for (let x = c * 100 + 20 + c * 8; x < c * 100 + 40 + c * 8; x++) G.data.set([200, 60, 50, 255], (y * 400 + x) * 4);
const row = layout(key(G), { grid: [4, 1], names: ['Walk'], pad: 2 }).parts.Walk;
assert.equal(row.rects.length, 4, 'four frames');
const footU = row.rects.map((r) => (r[0] + row.foot[0] * r[2]) * 400);
footU.forEach((u, c) => assert(Math.abs(u - (c * 100 + 30 + c * 8)) < 1.01, 'frame ' + c + ': the foot lands on the same point of its rect'));

console.log('ok: sprites (codec, keying, parts, frames)');
