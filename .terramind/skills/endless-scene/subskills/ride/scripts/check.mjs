// Offline check of the ride world: pieces join (their height is periodic over one piece), the bank meets the road,
// and the refusals that each cost a round trip (2 pieces, fog past the pool's front, a hero off the road, tall near
// dressing). The end-to-end run (recycling, parenting, winding) is in ../../../scripts/check_scene.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { root, source } from '../../../scripts/lib.mjs';
import { resolve, validate } from './ride.mjs';

const scene = JSON.parse(readFileSync(path.join(root, 'scripts/example-scene.json'), 'utf8'));
const R = resolve(scene.ride, scene);
validate(R, scene);

// 1. Bank height from the recipe itself.
const ctx = { R, STEP: 'none', Math, select: () => [] };
vm.runInNewContext(source('subskills/ride/scripts/build.js') + '\nthis.bankHeight = bankHeight;', ctx);
const P = R.piece, edge = R.roadWidth / 2 + R.dressing.verge;
for (let ax = edge; ax < edge + R.bankWidth; ax += 7.3) {
  assert(Math.abs(ctx.bankHeight(ax, 0) - ctx.bankHeight(ax, -P)) < 1e-9, 'pieces must join: the height at z = 0 and z = -piece differ at x ' + ax);
}
assert(Math.abs(ctx.bankHeight(edge, -P / 3)) < 1e-9, 'the bank meets the road level at the verge');
assert(ctx.bankHeight(edge + R.bankWidth, -P / 3) > R.bankRise * 0.5, 'the bank rises away from the road');

// 2. The pool's numbers.
assert.equal(R.visibleFront, (R.pieces - 1) * R.piece - R.rear, 'visible front = (pieces - 1) x piece - rear');

// 3. Refusals.
const bad = (patch, sceneFog, re) => {
  const s = { ...scene, fog: { ...scene.fog, ...sceneFog } };
  assert.throws(() => validate(resolve({ ...scene.ride, ...patch }, s), s), re, JSON.stringify(patch) + ' should be refused');
};
bad({ pieces: 2 }, {}, /3 to 8 per side/);
bad({}, { far: R.visibleFront + 10 }, /recycle pops/);
bad({ wander: { a1: 25, a2: 10 } }, {}, /stay on the road/);
bad({ dressing: { height: [5, 40] } }, {}, /keep near dressing low/);
bad({ heroZ: 10 }, {}, /behind the hero/);

console.log('ok: ride (visible front ' + R.visibleFront + ', fog far ' + scene.fog.far + ')');
