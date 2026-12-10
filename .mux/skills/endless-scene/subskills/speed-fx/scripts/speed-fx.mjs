// Speed-fx part for scripts/compose.mjs: two screen planes (speed lines, film grain) and the camera rig.
import assert from 'node:assert/strict';
import { hex, num, source, vec3 } from '../../../scripts/lib.mjs';

const DEFAULTS = {
  lines: { strands: 110, fps: 12, focus: [0, 60, -1100], clear: [0, 18, -171], clearRadius: 0.4, skyTop: 0.4, base: 0.06, color: '#fff3df', edge: '#5f8f92' },
  grain: { cell: 2, fps: 12, amount: 1, vignette: 0.22, light: '#f3e2c0', dark: '#0a2226' },
  camera: { push: [0, 14], rushDrop: 4, rushCloser: -15, rushPitch: 1.5, bank: 0.15, rushBank: 0.35, shake: 0.35 },
  cuts: { auto: true, pivot: [0, 34, -171], side: 0.26, dur: 0.45, slowDur: 1.4, fastRush: 0.6, punch: 2.5, gap: [5, 9], hold: [1.5, 2.5] },
};

export function resolve(cfg) {
  const f = {};
  for (const k of Object.keys(DEFAULTS)) f[k] = cfg[k] === false ? null : { ...DEFAULTS[k], ...cfg[k] };
  return f;
}

export function validate(f, scene) {
  const cam = scene.camera;
  if (f.lines) {
    const L = f.lines;
    num(L.strands, 20, 300, 'speedFx.lines.strands'); num(L.fps, 4, 30, 'speedFx.lines.fps (a low rate reads as drawn)');
    vec3(L.focus, 'speedFx.lines.focus (the vanishing point, world)'); vec3(L.clear, 'speedFx.lines.clear (the hero, world)');
    num(L.skyTop, 0.2, 0.8, 'speedFx.lines.skyTop (fraction of the frame kept free at the top)'); num(L.clearRadius, 0, 1.5, 'speedFx.lines.clearRadius');
    num(L.base, 0, 0.3, 'speedFx.lines.base (strands at cruise)'); hex(L.color, 'speedFx.lines.color'); hex(L.edge, 'speedFx.lines.edge');
    const ahead = (q) => q.reduce((a, v, i) => a + (v - cam.eye[i]) * (cam.aim[i] - cam.eye[i]), 0) > 0;
    assert(ahead(L.focus) && ahead(L.clear), 'speedFx.lines: focus and clear points in front of the camera');
  }
  if (f.grain) {
    const G = f.grain;
    num(G.cell, 2, 8, 'speedFx.grain.cell (>= 2 px: temporal AA averages finer grain away)'); num(G.fps, 4, 30, 'speedFx.grain.fps');
    num(G.amount, 0, 3, 'speedFx.grain.amount'); num(G.vignette, 0, 0.6, 'speedFx.grain.vignette'); hex(G.light, 'speedFx.grain.light'); hex(G.dark, 'speedFx.grain.dark');
  }
  const C = f.camera, X = f.cuts;
  assert(C && X, 'speedFx.camera and speedFx.cuts drive the camera: keep them (set cuts.auto false for no cuts)');
  assert(Array.isArray(C.push) && C.push.length === 2 && C.push[1] > 0, 'speedFx.camera.push: [amount, period s]');
  num(C.rushPitch, 0, 6, 'speedFx.camera.rushPitch (degrees; more and the landmark leaves the frame)');
  for (const k of ['rushDrop', 'bank', 'rushBank', 'shake']) num(C[k], 0, 1e4, 'speedFx.camera.' + k);
  num(C.rushCloser, -1e4, 0, 'speedFx.camera.rushCloser (<= 0: a chase camera that closes in at speed lets the hero cover the frame; pull back)');
  assert(C.rushDrop < cam.eye[1] - (scene.ride ? scene.ride.roadY : 0), 'speedFx.camera.rushDrop would put the camera under the road');
  vec3(X.pivot, 'speedFx.cuts.pivot'); num(X.side, 0, 1.2, 'speedFx.cuts.side (radians)'); num(X.dur, 0.15, 2, 'speedFx.cuts.dur');
  num(X.slowDur, X.dur, 5, 'speedFx.cuts.slowDur'); num(X.fastRush, 0, 1, 'speedFx.cuts.fastRush');
  const reach = Math.hypot(...X.pivot.map((v, i) => v - cam.eye[i]));
  assert(X.punch <= 0.03 * reach, 'speedFx.cuts.punch ' + X.punch + ' over 3 % of the camera-pivot distance: the hero swells during a cut');
  for (const k of ['gap', 'hold']) assert(Array.isArray(X[k]) && X[k][0] > 0 && X[k][1] >= X[k][0], 'speedFx.cuts.' + k + ': [min, max] seconds');
  assert(X.hold[0] > X.dur, 'speedFx.cuts.hold must outlast the swing');
}

export function recipes(f, scene) {
  const size = 4 * scene.fog.far, names = [f.lines && 'Speed Lines', f.grain && 'Film Grain'].filter(Boolean);
  if (!names.length) return [];
  // Huge quads at the origin: their bounds always hold the camera, so they are never culled; the vertex stage puts
  // them on the screen.
  return [['screens', 'const NAMES = ' + JSON.stringify(names) + ', S = ' + size + ';\n'
    + "if (select((o) => NAMES.includes(o.name)).length) throw new Error('Speed-fx planes already present.');\n"
    + 'for (const n of NAMES) {\n'
    + '  customMesh({ vertices: [-S, -S, 0, S, -S, 0, S, S, 0, -S, S, 0], uvs: [0, 0, 1, 0, 1, 1, 0, 1], indices: [0, 1, 2, 0, 2, 3] });\n'
    + '  rename(n);\n  shadows({ cast: false, receive: false });\n}\n'
    + 'report({ screens: NAMES });\n']];
}

export const part = () => source('subskills/speed-fx/scripts/speed-fx.js');
