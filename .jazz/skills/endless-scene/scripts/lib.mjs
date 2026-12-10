// Node helpers shared by the emitters (no packages).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const source = (rel) => readFileSync(path.join(root, rel), 'utf8');

export const DEG = 180 / Math.PI;
export const hex = (v, what) => assert(/^#[0-9a-f]{6}$/i.test(v), what + ': a #rrggbb colour');
export const num = (v, min, max, what) => assert(Number.isFinite(v) && v >= min && v <= max, what + ': a number in [' + min + ', ' + max + '], got ' + v);
export const vec3 = (v, what) => assert(Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), what + ': [x, y, z]');

// XYZ Euler (degrees) of a camera at `eye` looking at `aim`, no roll (the camera looks down its -z).
// The same formula runs in the document (kit.js has none: speed-fx.js carries its copy, checked equal).
export function lookEuler(eye, aim) {
  const z = eye.map((v, i) => v - aim[i]), zl = Math.hypot(...z); z.forEach((v, i) => (z[i] = v / zl));
  const x = [z[2], 0, -z[0]], xl = Math.hypot(...x); x.forEach((v, i) => (x[i] = v / xl));
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return { x: Math.atan2(-z[1], z[2]) * DEG, y: Math.asin(Math.max(-1, Math.min(1, z[0]))) * DEG, z: Math.atan2(-y[0], x[0]) * DEG };
}

// Horizontal field of view from the vertical one (Spline cameras give the vertical fov).
export const hfovDeg = (vfovDeg, aspect) => 2 * Math.atan(Math.tan(vfovDeg / 2 / DEG) * aspect) * DEG;

// Seeded random numbers, the same sequence in Node and in a run_code recipe (paste `rngSource`).
export const rngSource = 'function rng(seed){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};}';

// Width and height of a PNG from its header.
export function pngSize(file) {
  const b = readFileSync(file);
  assert(b.readUInt32BE(0) === 0x89504e47 && b.toString('ascii', 12, 16) === 'IHDR', file + ': not a PNG');
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}
