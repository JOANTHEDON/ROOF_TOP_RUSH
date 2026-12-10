// Offline check of the horizon cards: coverage at the largest yaw, the built geometry against the plan, tiling,
// the image's aspect from its file, and the refusals (a flat card turned too far, a card inside the ride pool).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fakeDSL } from '../../../scripts/fakes.mjs';
import { DEG, hfovDeg, root } from '../../../scripts/lib.mjs';
import { resolve as resolveRide } from '../../ride/scripts/ride.mjs';
import { recipes, resolve, validate } from './horizon.mjs';

const scene = JSON.parse(readFileSync(path.join(root, 'scripts/example-scene.json'), 'utf8'));
const base = path.join(root, 'scripts');
const throws = (fn, re, what) => assert.throws(fn, re, what);

// 1. The example plan: coverage, geometry, tiling.
const withRide = { ...scene, ride: resolveRide(scene.ride, scene) }; // as compose.mjs passes it
const h = resolve(scene.horizon, withRide, base);
validate(h, withRide);
const sky = h.cards.find((c) => c.name === 'Skyline');
assert(Math.abs(sky.aspect - 1.5) < 1e-9, 'the aspect comes from the example image (1536 x 1024)');
const dsl = fakeDSL();
dsl.run('cards', recipes(h, scene)[0][1]);
const E = scene.camera.eye, half = hfovDeg(scene.camera.fov, scene.camera.aspect) / 2;
for (const c of h.cards) {
  const o = dsl.objects.find((x) => x.name === 'Horizon ' + c.name), v = o.mesh.vertices, uv = o.mesh.uvs;
  assert(o.position.x === E[0] && o.position.z === E[2], c.name + ': centred on the eye, so a yaw turns it about the eye');
  const angles = [];
  for (let i = 0; i < v.length; i += 3) {
    assert(Math.abs(Math.hypot(v[i], v[i + 2]) - c.distance) < 1e-6, c.name + ': on the arc');
    assert(Math.abs(v[i + 1] - (E[1] + c.low)) < 1e-6 || Math.abs(v[i + 1] - (E[1] + c.high)) < 1e-6, c.name + ': bottom and top as planned');
    angles.push(Math.atan2(-v[i], -v[i + 2]) * DEG);
  }
  const lo = Math.min(...angles) - c.yaw, hi = Math.max(...angles) - c.yaw;
  assert(-lo >= h.maxYaw + half - 1e-6 && hi >= h.maxYaw + half - 1e-6, c.name + ': covers the frame at the largest yaw both ways');
  assert(Math.abs(Math.max(...uv.filter((_, i) => i % 2 === 0)) - c.tiles) < 1e-9, c.name + ': u runs over the tiles');
  // seen from the camera, u grows left to right (x grows with u at the view centre)
  const mid = 2 * Math.floor(c.segments / 2);
  assert(v[(mid + 2) * 3] > v[mid * 3], c.name + ': image not mirrored');
}

// 2. A flat card at a small yaw covers the frame; turned too far it is refused (use an arc).
const flat = (yaw) => resolve({ maxYaw: yaw, cards: [{ name: 'Flat', arc: false, distance: 3000, top: 15, sink: 1 }] }, scene, base);
const f = flat(5).cards[0];
assert(Math.atan(f.length / 2 / f.distance) * DEG >= 5 + half, 'a flat card covers the frame at its yaw');
throws(() => validate(flat(40), {}), /use "arc": true/, 'a flat card turned 40 deg is refused');

// 3. Refusals: a card inside the ride pool, a skyline repeated into a pattern.
throws(() => validate(resolve({ cards: [{ name: 'Near', distance: 900, top: 15 }] }, scene, base), withRide), /inside the ride pool/, 'a card inside the pool');
throws(() => validate(resolve({ cards: [{ name: 'Low', distance: 3000, top: 3, image: 'subskills/horizon/assets/skyline-example.png' }] }, scene, base), {}), /reads as a pattern/, 'a low skyline repeats');

console.log('ok: horizon (' + h.cards.map((c) => c.name + ' ' + c.tiles + ' tiles').join(', ') + ')');
