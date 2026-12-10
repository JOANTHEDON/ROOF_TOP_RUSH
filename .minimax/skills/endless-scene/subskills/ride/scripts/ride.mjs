// Ride part for scripts/compose.mjs: a treadmill world (fixed road strip, recycled bank pieces, parented tufts).
import assert from 'node:assert/strict';
import { hex, lookEuler, num, rngSource, source } from '../../../scripts/lib.mjs';

const DEFAULTS = {
  piece: 650, pieces: 3, rear: 120, roadWidth: 60, roadY: 0, bankWidth: 900, bankRise: 60, bumps: 12, dash: 40,
  heroZ: -170, heroY: 0, lean: 0.6, seed: 7,
  wander: { a1: 6, f1: 0.21, a2: 2.5, f2: 0.57, p2: 1.3 },
  dressing: { perPiece: 160, height: [5, 11], verge: 4, spread: 260, sway: 1.2 },
  palette: { road: '#e2cda4', mark: '#f4a493', bank: '#38584c', tuft: '#4f7a68' },
};

export function resolve(cfg, scene) {
  const r = { ...DEFAULTS, ...cfg, wander: { ...DEFAULTS.wander, ...cfg.wander }, dressing: { ...DEFAULTS.dressing, ...cfg.dressing }, palette: { ...DEFAULTS.palette, ...cfg.palette } };
  // Pieces' near edges sweep one loop; the nearest stays `rear` behind the camera, the farthest always-covered
  // point is zFront. Beyond it a piece appears at each recycle: the fog must have hidden that distance.
  r.zFront = scene.camera.eye[2] + r.rear - (r.pieces - 1) * r.piece;
  r.visibleFront = scene.camera.eye[2] - r.zFront;
  return r;
}

export function validate(r, scene) {
  const cam = scene.camera;
  assert(Number.isInteger(r.pieces) && r.pieces >= 3 && r.pieces <= 8, 'ride.pieces: 3 to 8 per side (with 2 the far edge swings by a whole piece)');
  num(r.piece, 10, 1e5, 'ride.piece'); num(r.rear, r.piece * 0.05, r.piece * 0.9, 'ride.rear (clearance behind the camera)');
  num(r.roadWidth, 1, r.piece, 'ride.roadWidth'); num(r.bankWidth, r.roadWidth, 1e5, 'ride.bankWidth');
  num(r.dash, 1, r.piece, 'ride.dash');
  assert(scene.fog.far <= r.visibleFront, 'fog.far ' + scene.fog.far + ' must be <= the pool\'s visible front ' + r.visibleFront.toFixed(0) + ' (more pieces, longer pieces, or nearer fog), or the recycle pops');
  assert(cam.aim[2] < cam.eye[2], 'camera: the ride travels toward -z, the camera must look that way');
  assert(cam.eye[2] > r.heroZ, 'camera: behind the hero (eye z > ride.heroZ)');
  assert(r.heroZ > r.zFront && r.heroZ < cam.eye[2] + r.rear, 'ride.heroZ inside the covered stretch');
  assert(cam.eye[1] > r.roadY, 'camera above the road');
  const W = r.wander;
  assert(Math.abs(W.a1) + Math.abs(W.a2) < r.roadWidth / 2, 'ride.wander: the hero must stay on the road (a1 + a2 < roadWidth / 2)');
  assert(r.dressing.height[1] <= 0.5 * (cam.eye[1] - r.roadY), 'ride.dressing.height: keep near dressing low (under half the camera height): tall masses read as static scenery');
  assert(r.dressing.perPiece * 12 * r.pieces * 2 < 150000, 'ride.dressing.perPiece: too many vertices for one call');
  for (const [k, v] of Object.entries(r.palette)) hex(v, 'ride.palette.' + k);
}

export function recipes(r, scene) {
  const head = 'const R = ' + JSON.stringify(r) + ';\nconst CAM = ' + JSON.stringify(scene.camera) + ';\nconst FOG = ' + JSON.stringify(scene.fog) + ';\n'
    + 'const lookEuler = ' + lookEuler.toString().replace(/^function lookEuler/, 'function') + ';\nconst DEG = 180 / Math.PI;\n' + rngSource + '\n';
  const body = source('subskills/ride/scripts/build.js');
  return ['stage', 'road', 'banks', 'dressing'].map((step) => [step, head + "const STEP = '" + step + "';\n" + body]);
}

export const part = () => source('subskills/ride/scripts/ride.js');
