// Offline check of the speed-fx settings: the refusals that each cost a round trip. The camera rig and the screen
// planes run end to end in ../../../scripts/check_scene.mjs (the camera drops at the rush, a frozen clock repeats).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { root } from '../../../scripts/lib.mjs';
import { resolve as resolveRide } from '../../ride/scripts/ride.mjs';
import { recipes, resolve, validate } from './speed-fx.mjs';

const raw = JSON.parse(readFileSync(path.join(root, 'scripts/example-scene.json'), 'utf8'));
const scene = { ...raw, ride: resolveRide(raw.ride, raw) }; // as compose.mjs passes it
const ok = resolve(scene.speedFx);
validate(ok, scene);
assert.deepEqual(recipes(ok, scene)[0][1].match(/"Speed Lines","Film Grain"/) ? true : false, true, 'both screen planes are built');
assert.equal(recipes(resolve({ ...scene.speedFx, lines: false, grain: false }), scene).length, 0, 'no planes when both are off');

const bad = (patch, re) => assert.throws(() => validate(resolve({ ...scene.speedFx, ...patch }), scene), re, JSON.stringify(patch) + ' should be refused');
bad({ grain: { cell: 1 } }, /temporal AA/);
bad({ cuts: { pivot: [0, 34, -171], punch: 8 } }, /swells/);
bad({ lines: { focus: [0, 60, -1100], clear: [0, 18, -171], skyTop: 0.95 } }, /skyTop/);
bad({ camera: { rushDrop: 80 } }, /under the road/);
bad({ camera: { rushCloser: 10 } }, /pull back/);
bad({ lines: { focus: [0, 60, 100], clear: [0, 18, -171] } }, /in front of the camera/);
bad({ cuts: { pivot: [0, 34, -171], hold: [0.2, 0.3] } }, /outlast the swing/);

console.log('ok: speed-fx');
