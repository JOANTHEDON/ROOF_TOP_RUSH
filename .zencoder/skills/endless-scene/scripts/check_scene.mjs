// End-to-end offline check of a composed scene: every recipe runs against the fake DSL, then the one document runs
// against the fake runtime for more than a full speed-table period.
// usage: node scripts/check_scene.mjs [scene.json]   (default: scripts/example-scene.json)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { compose } from './compose.mjs';
import { fakeDSL, runDocument, scripts } from './fakes.mjs';
import { DEG, lookEuler, root, source } from './lib.mjs';

const file = process.argv[2] || path.join(root, 'scripts/example-scene.json');
const scene = JSON.parse(await readFile(file, 'utf8'));
const outputs = await compose(scene, { base: path.dirname(path.resolve(file)) });
const resolved = JSON.parse(scripts(outputs.at(-1)[1])[0].match(/^const CFG = (.*);$/m)[1]);

// 1. The recipes, in order, in a fresh scene.
const dsl = fakeDSL();
for (const [name, code] of outputs.filter(([n]) => n.endsWith('.js'))) {
  const { vertices } = dsl.run(name, code);
  assert(vertices < 150000, name + ': ' + vertices + ' vertices in one call (the run_code loop budget is about 1e6 steps)');
}
const names = dsl.objects.map((o) => o.name), byName = (n) => dsl.objects.find((o) => o.name === n);
assert.equal(new Set(names.filter((n) => !/^(PerspectiveCamera|Light|Empty)$/.test(n))).size, names.filter((n) => !/^(PerspectiveCamera|Light|Empty)$/.test(n)).length, 'object names must be unique');
assert(!outputs.some(([n, b]) => /localhost|127\.0\.0\.1|TEMP|fetch\(/.test(b)), 'lab instrumentation in an output');

// 2. Parenting: what scrolls with a piece is under it.
const R = resolved.ride;
if (R) {
  for (const s of ['L', 'R']) for (let k = 0; k < R.pieces; k++) {
    const piece = byName('Bank ' + s + ' ' + 'ABCDEFGH'[k]), tufts = byName('Tufts ' + s + ' ' + 'ABCDEFGH'[k]);
    assert(piece && tufts && tufts.parent && tufts.parent.name === piece.name, 'Tufts ' + s + ' must be parented to their bank piece');
  }
  // every face of the road and the banks points up
  for (const o of dsl.objects.filter((o) => /^(Ride Road|Bank [LR] [A-H])$/.test(o.name))) {
    const v = o.mesh.vertices, i = o.mesh.indices;
    for (let t = 0; t < i.length; t += 3) {
      const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3;
      const ux = v[b] - v[a], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wz = v[c + 2] - v[a + 2];
      assert(uz * wx - ux * wz > 0, o.name + ': a face points down (winding)');
    }
  }
}
for (const o of dsl.objects.filter((o) => /^Sprite /.test(o.name))) {
  const sheet = resolved.sprites.sheets.find((s) => o.name.startsWith('Sprite ' + s.name + ' '));
  if (sheet.parent) assert(o.parent && o.parent.name === sheet.parent, o.name + ' must be under ' + sheet.parent);
  if (/ [LR][A-H]\d+$/.test(o.name)) assert(o.parent && /^Bank [LR] [A-H]$/.test(o.parent.name), o.name + ' must be on a bank piece');
}
for (const o of dsl.objects.filter((o) => /^Tex /.test(o.name))) assert(o.parent && o.parent.name === 'Texture Slots', o.name + ' must be in Texture Slots');

// 3. Every material that moves vertices also writes positionPrevious (temporal AA ghosts it otherwise).
for (const rel of ['subskills/ride/scripts/ride.js', 'subskills/horizon/scripts/horizon.js', 'subskills/sprites/scripts/sprites.js', 'subskills/speed-fx/scripts/speed-fx.js']) {
  for (const line of source(rel).split('\n').filter((l) => /positionNode\s*=/.test(l))) assert(/placed\(|screenQuad\(/.test(line), rel + ': positionNode without placed(): ' + line.trim());
}

// 4. The camera formula: the document's (speed-fx) and the recipes' (lib) equal the road stage's verified one.
for (let n = 0; n < 50; n++) {
  const v = [Math.sin(n * 1.3) * 0.8, Math.sin(n * 0.7) * 0.4, -1 + Math.cos(n) * 0.3];
  const yaw = Math.atan2(-v[0], -v[2]), pitch = Math.asin(v[1] / Math.hypot(...v)), cy = Math.cos(yaw), sy = Math.sin(yaw), sp = Math.sin(pitch), ch = Math.cos(pitch);
  const road = { x: Math.atan2(sp, cy * ch) * DEG, y: Math.asin(sy * ch) * DEG, z: Math.atan2(-sy * sp, cy) * DEG }, ours = lookEuler([0, 0, 0], v);
  for (const k of ['x', 'y', 'z']) assert(Math.abs(road[k] - ours[k]) < 1e-9, 'lookEuler differs from the road stage formula on ' + k);
}

// 5. The document: boots, applies every material, runs 1.3 periods with every image slot filled.
const textures = Object.fromEntries(names.filter((n) => /^Tex /.test(n)).map((n) => [n, true]));
const script = scripts(outputs.at(-1)[1])[0], P = R ? R.piece : 0, LOOP = R ? R.piece * R.pieces : 0;
const cam = resolved.camera, frames = Math.ceil(resolved.clock.period * 1.3 * 60);
let low = Infinity, high = -Infinity;
const run = await runDocument(script, dsl.objects, {
  frames, textures,
  each(f, t, get) {
    if (R) { // the pieces cover [zFront, camera + rear] at every frame, and none jumps except by a whole loop
      const near = [];
      for (const s of ['L', 'R']) for (let k = 0; k < R.pieces; k++) near.push(get('Bank ' + s + ' ' + 'ABCDEFGH'[k]).position.z);
      const left = near.slice(0, R.pieces).sort((a, b) => a - b);
      for (let i = 1; i < left.length; i++) assert(Math.abs(left[i] - left[i - 1] - P) < 1e-6, 'bank pieces must touch end to end (frame ' + f + ')');
      assert(left[0] - P <= R.zFront + 1e-6 && left.at(-1) >= cam.eye[2] + R.rear - 1e-6, 'bank pieces must cover the visible stretch');
    }
    const c = get(cam.name);
    if (c) { low = Math.min(low, c.position.y); high = Math.max(high, c.position.y); }
  },
});
assert.equal(run.banners.length, 0, 'the document reported: ' + run.banners.join(' | '));
assert(!run.stopped, 'the frame loop stopped');
const meshes = dsl.objects.filter((o) => /^(Ride Road|Tufts |Horizon |Sprite |Speed Lines|Film Grain)/.test(o.name)).length;
assert.equal(run.materials.size, meshes, 'every scene mesh gets its material (' + run.materials.size + ' of ' + meshes + ')');
if (resolved.speedFx) assert(high - low > resolved.speedFx.camera.rushDrop * 0.6, 'the camera must drop at the rush');

// 6. Frozen time: the same instant gives the same frame.
const frozen = async () => JSON.stringify((await runDocument(script, dsl.objects, { frames: 30, freezeAt: 9, textures })).byName(cam.name));
assert.equal(await frozen(), await frozen(), 'a frozen clock must give the same camera');

// 7. Merged onto the road's own document (the default run only): both scripts share one global scope in a browser.
if (!process.argv[2]) {
  const { recipes: roadRecipes } = await import(new URL('../subskills/road/scripts/emit.mjs', import.meta.url));
  const road = JSON.parse(await readFile(path.join(root, 'subskills/road/road.json'), 'utf8'));
  const rideHtml = (await roadRecipes(road)).find(([n]) => n === 'ride.html')[1], u = road.unitsPerMetre;
  const roadScene = {
    clock: { unitSpeed: road.speedKmh / 3.6 * u, period: 20, cruise: 1, rush: 1.6, up: [2, 4], down: [16, 19] },
    camera: { name: 'Road Camera', eye: road.camera.eye.map((v) => v * u), aim: road.camera.aim.map((v) => v * u), fov: 40, aspect: 3 },
    fog: { color: '#abd2ed', near: road.fogNear * u, far: road.fogFar * u },
    horizon: { maxYaw: 14, cards: [{ name: 'Skyline', distance: road.fogFar * u * 1.5, top: 28, sink: 1, image: 'subskills/horizon/assets/skyline-example.png' }] },
    speedFx: { lines: { focus: [9000, 80, 0], clear: [0, 40, 0] }, grain: false, cuts: { auto: false, pivot: [0, 40, 0] } },
  };
  const merged = await compose(roadScene, { merge: rideHtml, base: root });
  const mdsl = fakeDSL(), roadObjects = ['Road Camera', 'Horizon Gardens', ...Array.from({ length: road.sections }, (_, i) => 'Road Section ' + i)].map((name) => ({ name }));
  for (const [n, code] of merged.filter(([n]) => n.endsWith('.js'))) mdsl.run(n, code);
  const both = scripts(merged.at(-1)[1]);
  assert.equal(both.length, 2, 'the merged document keeps the road script and adds one');
  const m = await runDocument(both.join('\n;\n'), [...roadObjects, ...mdsl.objects], { frames: 300, textures: { 'Tex Skyline': true } });
  assert.equal(m.banners.length, 0, 'merged document reported: ' + m.banners.join(' | '));
  assert(m.byName('Road Section 0') && m.byName('Road Camera'), 'both scripts run: the road moves its sections, speed-fx the camera');
}

console.log('ok: scene ' + path.basename(file) + ': ' + (outputs.length - 1) + ' recipes, ' + dsl.objects.length + ' objects, ' + run.materials.size + ' materials, ' + frames + ' frames');
